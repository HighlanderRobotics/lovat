import { describe, expect, it, vi } from 'vitest';
import { ProblemError, TransportError } from '#lib/contracts/http.ts';
import {
	encodeQuery,
	MemorySnapshotStore,
	V2Client,
	type V2Credentials,
} from './client.ts';
import {
	MemoryOutboxStore,
	Outbox,
	OutboxRejection,
	type OutboxOperation,
} from './outbox.ts';

const meta = { schemaVersion: 2, generatedAt: '2027-01-02T18:20:00.000Z' };

function json(
	status: number,
	body: unknown,
	headers: Record<string, string> = {},
) {
	return new Response(body == null ? null : JSON.stringify(body), {
		status,
		headers,
	});
}

function problem(
	status: number,
	code: string,
	headers: Record<string, string> = {},
) {
	return json(
		status,
		{ type: 'about:blank', title: code, status, code },
		headers,
	);
}

function credentials(overrides: Partial<V2Credentials> = {}): V2Credentials {
	return {
		accessToken: async () => 'jwt',
		sessionBinding: async () => 'binding',
		refresh: async () => true,
		onSessionRevoked: () => {},
		...overrides,
	};
}

function client(
	fetch: typeof globalThis.fetch,
	extra: Partial<ConstructorParameters<typeof V2Client>[0]> = {},
) {
	return new V2Client({
		baseUrl: 'https://api.test/v2/app',
		fetch,
		credentials: credentials(),
		sleep: async () => {},
		random: () => 0,
		newKey: () => 'key-1',
		partition: () => 'user1/ws1',
		...extra,
	});
}

describe('encodeQuery', () => {
	it('uses repeated keys, sorted and deduplicated, and rejects empty arrays', () => {
		expect(
			encodeQuery({ eventIds: ['b', 'a', 'b'], season: 2027, q: undefined }),
		).toBe('?eventIds=a&eventIds=b&season=2027');
		expect(() => encodeQuery({ eventIds: [] })).toThrow(RangeError);
	});
});

describe('V2Client', () => {
	it('sends both credentials and parses the envelope', async () => {
		const fetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
			const headers = init?.headers as Record<string, string>;
			expect(headers.Authorization).toBe('Bearer jwt');
			expect(headers['X-Lovat-Session']).toBe('binding');
			return json(
				200,
				{ data: { name: 'Lovat' }, meta },
				{ ETag: '"a"', 'X-Request-Id': 'r1' },
			);
		});
		const result = await client(fetch).read<{ name: string }>('team.overview', {
			teamId: 't1',
		});
		expect(fetch.mock.calls[0][0]).toBe(
			'https://api.test/v2/app/team/t1/overview',
		);
		expect(result).toMatchObject({
			data: { name: 'Lovat' },
			etag: '"a"',
			notModified: false,
			requestId: 'r1',
		});
	});

	it('revalidates with If-None-Match and reuses the snapshot on 304', async () => {
		const snapshots = new MemorySnapshotStore();
		const responses = [
			json(200, { data: 1, meta }, { ETag: '"v1"' }),
			new Response(null, { status: 304, headers: { ETag: '"v1"' } }),
		];
		const fetch = vi.fn(async () => responses.shift()!);
		const api = client(fetch, { snapshots });
		await api.read('events.home', { eventId: 'e1' });
		const second = await api.read<number>('events.home', { eventId: 'e1' });
		const headers = (fetch.mock.calls[1] as unknown as [string, RequestInit])[1]
			.headers as Record<string, string>;
		expect(headers['If-None-Match']).toBe('"v1"');
		expect(second).toMatchObject({ data: 1, notModified: true });
	});

	it('isolates snapshots per partition', async () => {
		let partition = 'user1/ws1';
		const snapshots = new MemorySnapshotStore();
		const fetch = vi.fn(async () =>
			json(200, { data: 1, meta }, { ETag: '"v1"' }),
		);
		const api = client(fetch, { snapshots, partition: () => partition });
		await api.read('events.home', { eventId: 'e1' });
		partition = 'user2/ws9';
		await api.read('events.home', { eventId: 'e1' });
		const headers = (fetch.mock.calls[1] as unknown as [string, RequestInit])[1]
			.headers as Record<string, string>;
		expect(headers['If-None-Match']).toBeUndefined();
	});

	it('deduplicates identical inflight reads', async () => {
		let resolve!: (r: Response) => void;
		const fetch = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
		const api = client(fetch);
		const a = api.read('events.teams', { eventId: 'e1' });
		const b = api.read('events.teams', { eventId: 'e1' });
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		resolve(json(200, { data: [], meta }));
		expect(await a).toEqual(await b);
	});

	it('limits concurrent reads to six', async () => {
		let active = 0;
		let peak = 0;
		const fetch = vi.fn(async () => {
			active++;
			peak = Math.max(peak, active);
			await new Promise((r) => setTimeout(r, 5));
			active--;
			return json(200, { data: null, meta });
		});
		const api = client(fetch);
		await Promise.all(
			Array.from({ length: 10 }, (_, i) =>
				api.read('team.overview', { teamId: `t${i}` }),
			),
		);
		expect(peak).toBe(6);
	});

	it('retries transient read failures but not 4xx', async () => {
		const flaky = [
			problem(503, 'authorization_state_unavailable'),
			json(200, { data: 2, meta }),
		];
		const api = client(vi.fn(async () => flaky.shift()!));
		expect(
			(await api.read<number>('events.home', { eventId: 'e1' })).data,
		).toBe(2);

		const fetch = vi.fn(async () => problem(404, 'resource_not_found'));
		await expect(
			client(fetch).read('events.home', { eventId: 'e1' }),
		).rejects.toMatchObject({
			code: 'resource_not_found',
		});
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('refreshes once on 401 and serializes concurrent refreshes', async () => {
		const refresh = vi.fn(async () => true);
		let calls = 0;
		const fetch = vi.fn(async () =>
			++calls <= 2
				? problem(401, 'token_expired')
				: json(200, { data: 1, meta }),
		);
		const api = client(fetch, { credentials: credentials({ refresh }) });
		await Promise.all([
			api.read('team.overview', { teamId: 'a' }),
			api.read('team.overview', { teamId: 'b' }),
		]);
		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it('signs out on session_revoked without refreshing', async () => {
		const refresh = vi.fn(async () => true);
		const onSessionRevoked = vi.fn();
		const fetch = vi.fn(async () => problem(401, 'session_revoked'));
		const api = client(fetch, {
			credentials: credentials({ refresh, onSessionRevoked }),
		});
		await expect(api.read('auth.getBootstrap', {})).rejects.toBeInstanceOf(
			ProblemError,
		);
		expect(onSessionRevoked).toHaveBeenCalledTimes(1);
		expect(refresh).not.toHaveBeenCalled();
	});

	it('sends idempotency and precondition headers on mutations and never retries them', async () => {
		const fetch = vi.fn(async () =>
			problem(503, 'authorization_state_unavailable'),
		);
		const api = client(fetch);
		await expect(
			api.mutate(
				'picklists.update',
				{ picklistId: 'p1' },
				{ body: { name: 'x' }, ifMatch: '"r1"', idempotencyKey: 'op-1' },
			),
		).rejects.toMatchObject({ status: 503 });
		expect(fetch).toHaveBeenCalledTimes(1);
		const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
		const headers = init.headers as Record<string, string>;
		expect(init.method).toBe('PATCH');
		expect(headers['Idempotency-Key']).toBe('op-1');
		expect(headers['If-Match']).toBe('"r1"');
		expect(init.body).toBe('{"name":"x"}');
	});

	it('omits idempotency keys for side-effect-free previews', async () => {
		const fetch = vi.fn(async () => json(200, { data: {}, meta }));
		await client(fetch).mutate('picklists.preview', {}, { body: {} });
		const headers = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1]
			.headers as Record<string, string>;
		expect(headers['Idempotency-Key']).toBeUndefined();
	});

	it('reports transport failures as unknown outcomes', async () => {
		const fetch = vi.fn(async () => {
			throw new TypeError('offline');
		});
		await expect(
			client(fetch).mutate('forms.create', {}, { body: {} }),
		).rejects.toBeInstanceOf(TransportError);
	});
});

describe('Outbox', () => {
	function setup(execute: (op: OutboxOperation) => Promise<unknown>) {
		let clock = 1_000;
		let id = 0;
		const store = new MemoryOutboxStore();
		const outbox = new Outbox({
			store,
			execute,
			now: () => clock,
			random: () => 0,
			newId: () => `op-${++id}`,
		});
		return { outbox, store, advance: (ms: number) => (clock += ms) };
	}

	it('rejects online-only operations and member shared writes', async () => {
		const { outbox } = setup(async () => ({}));
		await expect(
			outbox.enqueue({ op: 'apiKeys.create', resourceKey: 'k' }, 'admin'),
		).rejects.toMatchObject({ reason: 'online_only' });
		await expect(
			outbox.enqueue(
				{
					op: 'picklists.update',
					params: { picklistId: 'p' },
					resourceKey: 'p',
				},
				'member',
			),
		).rejects.toBeInstanceOf(OutboxRejection);
		// Personal desired-state writes are allowed for members.
		await expect(
			outbox.enqueue(
				{
					op: 'team.favorite.set',
					params: { teamId: 't' },
					body: { favorite: true },
					resourceKey: 'fav:t',
				},
				'member',
			),
		).resolves.toMatchObject({ state: 'queued' });
	});

	it('sends in order per resource and reuses the key after a transport failure', async () => {
		const seen: string[] = [];
		let fail = true;
		const { outbox, advance } = setup(async (op) => {
			seen.push(`${op.operationId}:${op.localRevision}`);
			if (fail) {
				fail = false;
				throw new TransportError(new Error('timeout'));
			}
			return {};
		});
		await outbox.enqueue(
			{
				op: 'forms.update',
				params: { formId: 'f' },
				resourceKey: 'form:f',
				localRevision: 1,
			},
			'admin',
		);
		await outbox.enqueue(
			{
				op: 'forms.update',
				params: { formId: 'f' },
				resourceKey: 'form:f',
				localRevision: 2,
			},
			'admin',
		);
		await outbox.drain('admin');
		expect(seen).toEqual(['op-1:1']);
		expect(outbox.list()).toHaveLength(2);
		advance(60_000);
		await outbox.drain('admin');
		expect(seen).toEqual(['op-1:1', 'op-1:1', 'op-2:2']);
		expect(outbox.list()).toHaveLength(0);
	});

	it('coalesces replaceable writes only before the first send', async () => {
		const { outbox } = setup(async () => ({}));
		const a = await outbox.enqueue(
			{
				op: 'preferences.update',
				body: { v: 1 },
				resourceKey: 'prefs',
				replaceable: true,
			},
			'member',
		);
		const b = await outbox.enqueue(
			{
				op: 'preferences.update',
				body: { v: 2 },
				resourceKey: 'prefs',
				replaceable: true,
			},
			'member',
		);
		expect(b.operationId).toBe(a.operationId);
		expect(outbox.list()).toHaveLength(1);
		expect(outbox.list()[0].body).toEqual({ v: 2 });
	});

	it('blocks queued shared writes on downgrade and keeps them blocked after promotion', async () => {
		const execute = vi.fn(async () => ({}));
		const { outbox } = setup(execute);
		await outbox.enqueue(
			{
				op: 'strategy.saveNote',
				params: { planId: 'p', teamId: 't' },
				resourceKey: 'note:p:t',
			},
			'admin',
		);
		await outbox.drain('member');
		expect(outbox.list()[0]).toMatchObject({
			state: 'blocked',
			lastErrorCode: 'permission_denied',
		});
		await outbox.drain('admin');
		expect(execute).not.toHaveBeenCalled();
	});

	it('maps server outcomes to conflict, invalid, blocked and paused without retrying', async () => {
		const responses: Record<string, [number, string]> = {
			a: [412, 'revision_conflict'],
			b: [422, 'invalid_weights'],
			c: [403, 'permission_denied'],
			d: [401, 'token_expired'],
		};
		const { outbox } = setup(async (op) => {
			const [status, code] = responses[op.resourceKey];
			throw new ProblemError({
				type: 'about:blank',
				title: code,
				status,
				code,
			});
		});
		for (const key of Object.keys(responses))
			await outbox.enqueue(
				{
					op: 'picklists.update',
					params: { picklistId: key },
					resourceKey: key,
				},
				'admin',
			);
		await outbox.drain('admin');
		const states = Object.fromEntries(
			outbox.list().map((o) => [o.resourceKey, o.state]),
		);
		expect(states).toEqual({
			a: 'conflict',
			b: 'invalid',
			c: 'blocked',
			d: 'paused',
		});
	});

	it('moves operations past receipt retention to review instead of replaying', async () => {
		const execute = vi.fn(async () => {
			throw new TransportError(new Error('offline'));
		});
		const { outbox, advance } = setup(execute);
		await outbox.enqueue(
			{
				op: 'team.favorite.set',
				params: { teamId: 't' },
				resourceKey: 'fav:t',
			},
			'member',
		);
		await outbox.drain('member');
		advance(8 * 24 * 60 * 60 * 1000);
		await outbox.drain('member');
		expect(execute).toHaveBeenCalledTimes(1);
		expect(outbox.list()[0]).toMatchObject({
			state: 'review',
			lastErrorCode: 'receipt_expired',
		});
	});

	it('survives a restart from the store', async () => {
		const { outbox, store } = setup(async () => ({}));
		await outbox.enqueue(
			{
				op: 'forms.create',
				body: { name: 'Pit' },
				resourceKey: 'form:local-1',
			},
			'admin',
		);
		const restarted = new Outbox({ store, execute: async () => ({}) });
		await restarted.load();
		expect(restarted.list()).toHaveLength(1);
		await restarted.drain('admin');
		expect(store.rows.size).toBe(0);
	});
});

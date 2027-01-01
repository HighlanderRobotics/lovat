import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { WorkspaceSync } from './sync.ts';
import { lovatAPI } from '#lib/api/client.ts';
import { loadDraft } from './storage.ts';
beforeEach(() => {
	const storage = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => storage.get(k) ?? null,
		setItem: (k: string, v: string) => storage.set(k, v),
	});
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
const response = (data: unknown, status = 200) => ({
	ok: status < 300,
	status,
	body: JSON.stringify(data),
	headers: new Headers(),
	json: <T>() => data as T,
});
it('serializes rapid saves with the revision acknowledged by the previous command', async () => {
	const calls: Record<string, string>[] = [];
	const resource = vi
		.spyOn(lovatAPI, 'resource')
		.mockImplementation(async (method, _path, body, headers) => {
			if (method === 'GET') return response({ items: [], nextSkip: null });
			calls.push(headers ?? {});
			return response({
				id: 'one',
				revision: 'revision' + calls.length,
				value: body,
				deleted: false,
			});
		});
	const notices: string[] = [];
	const sync = new WorkspaceSync<{
		id: string;
		name: string;
		responses?: { id: string; voided?: boolean }[];
	}>(
		'admin',
		'forms',
		(m) => notices.push(m),
		() => true,
	);
	await sync.load([]);
	sync.save([{ id: 'one', name: 'First' }]);
	sync.save([
		{
			id: 'one',
			name: 'Latest',
			responses: [{ id: 'keep' }, { id: 'void', voided: true }],
		},
	]);
	await vi.waitFor(() => expect(calls).toHaveLength(2));
	expect(calls[0]['If-Match']).toBe('"new"');
	expect(calls[1]['If-Match']).toBe('"revision1"');
	expect(calls[1]['Idempotency-Key']).not.toBe(calls[0]['Idempotency-Key']);
	expect(resource.mock.calls.at(-1)?.[2]).toEqual({
		id: 'one',
		name: 'Latest',
		responses: [],
		voidedResponseIds: ['void'],
	});
});
it('retains the original command and base revision after a conflict and blocks further writes', async () => {
	let writes = 0;
	const notices: string[] = [];
	vi.spyOn(lovatAPI, 'resource').mockImplementation(async (method) => {
		if (method === 'GET')
			return response({
				items: [
					{
						id: 'one',
						revision: 'base',
						value: { id: 'one', name: 'Original' },
					},
				],
				nextSkip: null,
			});
		writes++;
		return response({ message: 'Changed on another device' }, 412);
	});
	const sync = new WorkspaceSync<{ id: string; name: string }>(
		'admin',
		'forms',
		(m) => notices.push(m),
		() => true,
	);
	await sync.load([]);
	sync.save([{ id: 'one', name: 'Draft' }]);
	await vi.waitFor(() =>
		expect(notices.at(-1)).toContain('Changed on another device'),
	);
	sync.save([{ id: 'one', name: 'Still a draft' }]);
	expect(writes).toBe(1);
	const stored = loadDraft<{
		pending: { expected: string; value: { name: string } }[];
	}>('admin', 'sync:forms', { pending: [] });
	expect(stored.pending[0].expected).toBe('base');
	expect(stored.pending[0].value.name).toBe('Draft');
});
it('does not send pending writes when the account becomes a member', async () => {
	let admin = true;
	const call = vi
		.spyOn(lovatAPI, 'resource')
		.mockResolvedValue(response({ items: [], nextSkip: null }));
	const notices: string[] = [];
	const sync = new WorkspaceSync<{ id: string }>(
		'admin',
		'forms',
		(m) => notices.push(m),
		() => admin,
	);
	await sync.load([]);
	admin = false;
	sync.save([{ id: 'one' }]);
	expect(call).toHaveBeenCalledTimes(1);
	expect(notices.at(-1)).toContain('Admin review');
});
it('does not resurrect a form deleted on another device', async () => {
	const item = { id: 'one', name: 'Shared' };
	const resource = vi.spyOn(lovatAPI, 'resource');
	resource.mockResolvedValueOnce(
		response({
			items: [{ id: 'one', revision: 'base', value: item }],
			nextSkip: null,
		}),
	);
	const first = new WorkspaceSync<typeof item>(
		'admin',
		'forms',
		() => {},
		() => true,
	);
	await first.load([]);
	resource.mockResolvedValueOnce(response({ items: [], nextSkip: null }));
	const reloaded = new WorkspaceSync<typeof item>(
		'admin',
		'forms',
		() => {},
		() => true,
	);
	expect(await reloaded.load([item])).toEqual([]);
});
it('retains edits made after a failed command when reloading the device draft', async () => {
	const resource = vi
		.spyOn(lovatAPI, 'resource')
		.mockImplementation(async (method) =>
			method === 'GET'
				? response({ items: [], nextSkip: null })
				: response({ message: 'Offline' }, 503),
		);
	const notices: string[] = [];
	const first = new WorkspaceSync<{ id: string; name: string }>(
		'admin',
		'forms',
		(m) => notices.push(m),
		() => true,
	);
	await first.load([]);
	first.save([{ id: 'one', name: 'First draft' }]);
	await vi.waitFor(() => expect(notices.at(-1)).toContain('Offline'));
	first.save([{ id: 'one', name: 'Latest draft' }]);
	const reloaded = new WorkspaceSync<{ id: string; name: string }>(
		'admin',
		'forms',
		() => {},
		() => true,
	);
	expect(await reloaded.load([{ id: 'one', name: 'Latest draft' }])).toEqual([
		{ id: 'one', name: 'Latest draft' },
	]);
	expect(resource.mock.calls.filter((c) => c[0] === 'PUT')).toHaveLength(1);
});
it('keeps a newly deleted offline form out of the library after reload', async () => {
	vi.spyOn(lovatAPI, 'resource').mockImplementation(async (method) =>
		method === 'GET'
			? response({ items: [], nextSkip: null })
			: response({ message: 'Offline' }, 503),
	);
	const notices: string[] = [];
	const first = new WorkspaceSync<{ id: string }>(
		'admin',
		'forms',
		(m) => notices.push(m),
		() => true,
	);
	await first.load([]);
	first.save([{ id: 'one' }]);
	await vi.waitFor(() => expect(notices.at(-1)).toContain('Offline'));
	first.save([]);
	const reloaded = new WorkspaceSync<{ id: string }>(
		'admin',
		'forms',
		() => {},
		() => true,
	);
	expect(await reloaded.load([])).toEqual([]);
});

import { roleFromLegacy } from '#lib/contracts/roles.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import type { UserSummary, ApiKeySummary } from '#lib/data/model.ts';
import { lovatAPI as api, raise } from '#lib/api/client.ts';
import {
	getAnalysts,
	getTeamEmail,
	setUsername,
	deleteAccount,
	editTeamEmail,
	getCSVExport,
} from '#lib/api/endpoints.ts';
import {
	loadDraft,
	saveDraft,
	csvCell,
} from '#lib/shared/workspace/storage.ts';
import type { SourcePreferences } from '#lib/contracts/sourceRules.ts';
export interface Member {
	id: string;
	name: string;
	email: string;
	role: 'admin' | 'member' | null;
	self?: boolean;
}
export class AdministrationStore {
	members = $state<Member[]>([]);
	keys = $state<ApiKeySummary[]>([]);
	email = $state('');
	pendingEmail = $state('');
	verified = $state(true);
	selectedMember = $state('self');
	loaded = $state(false);
	rules = $state<SourcePreferences>({
		teamSourceRule: { mode: 'EXCLUDE', items: [] },
		tournamentSourceRule: { mode: 'INCLUDE', items: [] },
	});
	private loading?: Promise<void>;
	constructor(
		private data: DashboardDataSource,
		private user: () => UserSummary | undefined,
	) {}
	private admin() {
		if (this.user()?.role !== 'admin')
			throw new Error('Only an Admin can change team resources.');
	}
	get member() {
		return this.members.find((item) => item.id === this.selectedMember);
	}
	get demo() {
		return this.data.kind === 'mock';
	}
	async load() {
		if (this.loaded) return;
		this.loading ??= (async () => {
			const user = this.user();
			if (!user) return;
			if (this.demo) {
				this.members = loadDraft<Member[]>('demo', 'members', [
					{
						id: 'self',
						name: user.name,
						email: user.email,
						role: user.role,
						self: true,
					},
					{
						id: 'member-1',
						name: 'Alex M',
						email: 'alex@example.test',
						role: 'member',
					},
					{
						id: 'admin-2',
						name: 'Sam R',
						email: 'sam@example.test',
						role: 'admin',
					},
				]);
				this.members = this.members.map((member) =>
					member.self ? { ...member, role: user.role } : member,
				);
				this.keys = this.demo
					? loadDraft('demo', 'key-metadata', await this.data.listApiKeys())
					: await this.data.listApiKeys();
				this.email = 'team@example.test';
			} else {
				const [response, analysts, email, keys] = await Promise.all([
					api.get('/v1/manager/users'),
					user.role === 'admin' ? getAnalysts() : Promise.resolve(null),
					user.role === 'admin'
						? getTeamEmail().catch(() => '')
						: Promise.resolve(''),
					user.role === 'admin' ? this.data.listApiKeys() : Promise.resolve([]),
				]);
				if (response.status !== 200)
					raise(response, 'Could not load team members.');
				const ids = new Set((analysts ?? []).map((person) => person.id));
				this.members = response
					.json<
						Array<{
							id: string;
							username: string | null;
							email: string;
							role?: string;
						}>
					>()
					.map((person) => ({
						id: person.id,
						name: person.username || person.email,
						email: person.email,
						self: person.email === user.email,
						role:
							person.email === user.email
								? user.role
								: (roleFromLegacy(person.role) ??
									(ids.has(person.id) ? 'member' : null)),
					}));
				this.email = email;
				this.keys = keys;
			}
			const sources = await this.data.dataSources().catch(() => undefined);
			if (sources)
				this.rules = {
					teamSourceRule:
						sources.teams === 'all-teams'
							? { mode: 'EXCLUDE', items: [] }
							: sources.teams === 'this-team'
								? { mode: 'INCLUDE', items: user.team ? [user.team] : [] }
								: { mode: 'INCLUDE', items: sources.teams },
					tournamentSourceRule: { mode: 'INCLUDE', items: sources.tournaments },
				};
			if (this.demo) this.rules = loadDraft('demo', 'sources', this.rules);
			else {
				const response = await api.get('/v1/manager/settings/sources');
				if (!response.ok) raise(response, 'Could not load data sources.');
				this.rules = response.json<SourcePreferences>();
			}
			this.loaded = true;
		})().catch((error) => {
			this.loading = undefined;
			throw error;
		});
		return this.loading;
	}
	async refreshKeys() {
		this.keys = this.demo
			? loadDraft('demo', 'key-metadata', await this.data.listApiKeys())
			: await this.data.listApiKeys();
	}
	async createKey(name: string): Promise<string> {
		this.admin();
		if (!name.trim()) throw new Error('Enter a key name.');
		if (this.demo) {
			this.keys.push({
				id: crypto.randomUUID(),
				name: name.trim(),
				owner: this.user()?.name ?? null,
				createdAt: Date.now() / 1000,
				lastUsed: null,
				requests: 0,
			});
			saveDraft('demo', 'key-metadata', this.keys);
			return `lvt-demo-${crypto.randomUUID()}`;
		}
		const response = await api.post('/v1/manager/apikey', undefined, {
			name: name.trim(),
		});
		if (response.status !== 200 && response.status !== 201)
			raise(
				response,
				'Could not confirm key creation. Check your key list before creating another.',
			);
		const result = response.json<{ apiKey: string }>();
		if (!result.apiKey)
			throw new Error(
				'The key was created but its secret is unavailable. Revoke it before retrying.',
			);
		void this.refreshKeys().catch(() => {});
		return result.apiKey;
	}
	async renameKey(id: string, name: string) {
		this.admin();
		if (!name.trim()) throw new Error('Enter a key name.');
		if (!this.demo) {
			const response = await api.patch('/v1/manager/apikey', undefined, {
				uuid: id,
				name: name.trim(),
			});
			if (!response.ok) raise(response, 'Could not rename key.');
		}
		this.keys = this.keys.map((key) =>
			key.id === id ? { ...key, name: name.trim() } : key,
		);
		if (this.demo) saveDraft('demo', 'key-metadata', this.keys);
	}
	async revokeKeys(ids: string[]) {
		this.admin();
		for (const id of ids) {
			if (!this.demo) {
				const response = await api.delete('/v1/manager/apikey', undefined, {
					uuid: id,
				});
				if (!response.ok)
					raise(
						response,
						'Some keys could not be revoked. Review the remaining keys before retrying.',
					);
			}
			this.keys = this.keys.filter((key) => key.id !== id);
			if (this.demo) saveDraft('demo', 'key-metadata', this.keys);
		}
	}
	async renameMember(id: string, name: string) {
		const member = this.members.find((item) => item.id === id);
		if (!member) throw new Error('Member unavailable.');
		if (!name.trim()) throw new Error('Enter a name.');
		if (!member.self) this.admin();
		if (!this.demo) {
			if (member.self) await setUsername(name.trim());
			else {
				const response = await api.put(
					'/v1/manager/users/' + encodeURIComponent(id),
					{ username: name.trim() },
				);
				if (!response.ok) raise(response, 'Could not rename this member.');
			}
		}
		member.name = name.trim();
		if (member.self && this.user()) this.user()!.name = name.trim();
		this.persistMembers();
	}
	async promote(ids: string[]) {
		this.admin();
		const members = ids.map((id) =>
			this.members.find((item) => item.id === id),
		);
		if (members.some((person) => !person || person.role !== 'member'))
			throw new Error(
				'The selected memberships changed. Review your selection.',
			);
		for (const member of members) {
			if (!this.demo) {
				const response = await api.post('/v1/manager/upgradeuser', {
					user: member!.id,
				});
				if (!response.ok)
					raise(response, 'Could not promote the selected member.');
			}
			member!.role = 'admin';
		}
		this.persistMembers();
	}
	async removeMember(id: string) {
		this.admin();
		const member = this.members.find((item) => item.id === id);
		if (!member) throw new Error('Member unavailable.');
		if (
			member.role === 'admin' &&
			this.members.filter((item) => item.role === 'admin').length <= 1
		)
			throw new Error('Keep at least one Admin on the team.');
		if (!this.demo) {
			const response = await api.delete(
				'/v1/manager/users/' + encodeURIComponent(id),
			);
			if (!response.ok) raise(response, 'Could not remove this membership.');
		}
		this.members = this.members.filter((item) => item.id !== id);
		this.persistMembers();
	}
	async removeSelf() {
		const member = this.members.find((item) => item.self);
		if (
			this.demo &&
			member?.role === 'admin' &&
			this.members.filter((item) => item.role === 'admin').length <= 1
		)
			throw new Error('Assign another Admin before deleting your account.');
		if (!this.demo) await deleteAccount();
		this.members = this.members.filter((item) => !item.self);
		this.persistMembers();
	}
	async requestEmail(email: string) {
		this.admin();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
			throw new Error('Enter a valid email address.');
		if (!this.demo) await editTeamEmail(email);
		this.pendingEmail = email;
		this.verified = false;
	}
	verifyDemoEmail() {
		this.admin();
		if (!this.demo)
			throw new Error('Use the verification link sent to your inbox.');
		this.email = this.pendingEmail;
		this.pendingEmail = '';
		this.verified = true;
	}
	async applySources(rules: SourcePreferences, scope: 'team' | 'tournament') {
		if (!this.demo) {
			const merged = {
				...this.rules,
				[scope === 'team' ? 'teamSourceRule' : 'tournamentSourceRule']:
					rules[scope === 'team' ? 'teamSourceRule' : 'tournamentSourceRule'],
			};
			const response = await api.put('/v1/manager/settings/sources', merged);
			if (!response.ok) raise(response, 'Could not save data sources.');
		}
		this.rules = JSON.parse(JSON.stringify(rules));
		if (this.demo) saveDraft('demo', 'sources', this.rules);
	}
	async exportData(
		event: string,
		grain: 'report' | 'team' | 'team-match',
		rows: { team: number; name: string; rank: number | null }[],
	): Promise<string> {
		this.admin();
		if (!this.demo) {
			return getCSVExport(
				event,
				grain === 'report'
					? 'reportcsv'
					: grain === 'team-match'
						? 'matchcsv'
						: 'csvplain',
				'',
			);
		}
		if (grain !== 'team') {
			const schedule = await this.data.listSchedule(event);
			const reports = schedule.matches.flatMap((match) =>
				[...match.redStations, ...match.blueStations].flatMap(
					(station, index) =>
						station.submitted
							? [
									{
										id: `${match.key}:${index}:0`,
										team: station.team,
										match: match.key,
										scouter: station.scouter ?? '',
									},
								]
							: [],
				),
			);
			if (grain === 'report')
				return [
					['Report ID', 'Team', 'Match', 'Scouter', 'Received at', 'Score']
						.map(csvCell)
						.join(','),
					...reports.map((report) =>
						[report.id, report.team, report.match, report.scouter, '', '']
							.map(csvCell)
							.join(','),
					),
				].join('\r\n');
			const grouped = new Map<
				string,
				{ team: number; match: string; reports: number }
			>();
			for (const report of reports) {
				const key = `${report.match}:${report.team}`;
				const row = grouped.get(key) ?? {
					team: report.team,
					match: report.match,
					reports: 0,
				};
				row.reports++;
				grouped.set(key, row);
			}
			return [
				['Team', 'Match', 'Reports', 'Average score'].map(csvCell).join(','),
				...Array.from(grouped.values()).map((row) =>
					[row.team, row.match, row.reports, ''].map(csvCell).join(','),
				),
			].join('\r\n');
		}
		return [
			['Team', 'Name', 'Official rank'].map(csvCell).join(','),
			...rows.map((row) =>
				[row.team, row.name, row.rank].map(csvCell).join(','),
			),
		].join('\r\n');
	}
	private persistMembers() {
		if (this.demo) saveDraft('demo', 'members', this.members);
	}
}

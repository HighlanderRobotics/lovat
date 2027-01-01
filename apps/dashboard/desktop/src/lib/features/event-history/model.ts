import type { EventSchedule, TournamentSummary } from '#lib/data/model.ts';

export interface HistoryAward {
	name: string;
	type: number;
	recipients: { teamNumber: number | null; name: string | null }[];
}
export interface HistoryAlliance {
	teams: number[];
	backup: { in: number; out: number } | null;
}
export interface HistoryRank {
	teamNumber: number;
	rank: number;
	matchesPlayed: number;
	record: { wins: number; losses: number; ties: number } | null;
}
export interface HistoryEvent {
	key: string;
	name: string;
	year: number;
	startDate: string | null;
	endDate: string | null;
	location: string | null;
	isParticipant: boolean;
	districtKey: string | null;
	officialUpdatedAt: string | null;
	rankingsUpdatedAt: string | null;
	awards: HistoryAward[] | null;
	alliances: HistoryAlliance[] | null;
	rankings: HistoryRank[] | null;
}
const positive = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const count = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const record = (value: unknown): Record<string, unknown> | null =>
	typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
const text = (value: unknown): string | null =>
	typeof value === 'string' && value.trim() !== '' ? value : null;
function date(value: unknown): string | null {
	const candidate = text(value);
	return candidate && Number.isFinite(Date.parse(candidate))
		? candidate.slice(0, 10)
		: null;
}
function timestamp(value: unknown): string | null {
	const candidate = text(value);
	return candidate && Number.isFinite(Date.parse(candidate)) ? candidate : null;
}
export function eventYear(key: string) {
	const match = /^(\d{4})/.exec(key);
	const year = match ? Number(match[1]) : null;
	return year !== null && year >= 1992 && year <= 2200 ? year : null;
}
function boundedArray<T>(
	value: unknown,
	maximum: number,
	parse: (item: unknown) => T | null,
): T[] | null {
	if (!Array.isArray(value) || value.length > maximum) return null;
	const result: T[] = [];
	for (const item of value) {
		const parsed = parse(item);
		if (parsed === null) return null;
		result.push(parsed);
	}
	return result;
}
function award(value: unknown): HistoryAward | null {
	const item = record(value);
	if (!item || !text(item.name) || !count(item.type)) return null;
	const recipients = boundedArray(item.recipients, 1000, (raw) => {
		const person = record(raw);
		if (
			!person ||
			(person.teamNumber !== null && !positive(person.teamNumber)) ||
			(person.name !== null && typeof person.name !== 'string')
		)
			return null;
		return {
			teamNumber: person.teamNumber as number | null,
			name: person.name as string | null,
		};
	});
	return recipients === null
		? null
		: { name: item.name as string, type: item.type, recipients };
}
function alliance(value: unknown): HistoryAlliance | null {
	const item = record(value);
	if (!item) return null;
	const teams = boundedArray(item.teams, 8, (team) =>
		positive(team) ? team : null,
	);
	if (!teams) return null;
	if (item.backup === null) return { teams, backup: null };
	const backup = record(item.backup);
	return backup && positive(backup.in) && positive(backup.out)
		? { teams, backup: { in: backup.in, out: backup.out } }
		: null;
}
function rank(value: unknown): HistoryRank | null {
	const item = record(value);
	if (
		!item ||
		!positive(item.teamNumber) ||
		!positive(item.rank) ||
		!count(item.matchesPlayed)
	)
		return null;
	let result: HistoryRank['record'] = null;
	if (item.record !== null) {
		const parsed = record(item.record);
		if (
			!parsed ||
			!count(parsed.wins) ||
			!count(parsed.losses) ||
			!count(parsed.ties)
		)
			return null;
		result = { wins: parsed.wins, losses: parsed.losses, ties: parsed.ties };
	}
	return {
		teamNumber: item.teamNumber,
		rank: item.rank,
		matchesPlayed: item.matchesPlayed,
		record: result,
	};
}
export function parseHistoryEvent(value: unknown): HistoryEvent | null {
	const item = record(value);
	if (
		!item ||
		typeof item.key !== 'string' ||
		!/^[\w-]{1,100}$/.test(item.key) ||
		!text(item.name)
	)
		return null;
	const year =
		count(item.seasonYear) && item.seasonYear >= 1992 && item.seasonYear <= 2200
			? item.seasonYear
			: eventYear(item.key);
	if (!year) return null;
	return {
		key: item.key,
		name: item.name as string,
		year,
		startDate: date(item.startDate ?? item.date),
		endDate: date(item.endDate),
		location: text(item.location),
		isParticipant: item.isParticipant === true,
		districtKey: text(item.districtSeasonKey),
		officialUpdatedAt: timestamp(item.officialDataUpdatedAt),
		rankingsUpdatedAt: timestamp(item.rankingsUpdatedAt),
		awards: boundedArray(item.awards, 200, award),
		alliances: boundedArray(item.allianceSelections, 32, alliance),
		rankings: boundedArray(record(item.officialRankings)?.rankings, 1000, rank),
	};
}
export function mockHistoryEvent(
	tournament: TournamentSummary,
): HistoryEvent | null {
	return parseHistoryEvent({
		key: tournament.key,
		name: tournament.name,
		location: tournament.location,
		startDate:
			tournament.startDate === null
				? null
				: new Date(tournament.startDate * 1000).toISOString(),
		isParticipant: tournament.participant,
	});
}
export function providerLinks(
	event: HistoryEvent,
): { label: string; url: string }[] {
	// Only canonical event and district keys can be placed into public links, never arbitrary catalog URLs.
	const links: { label: string; url: string }[] = [];
	if (/^\d{4}[a-z0-9]+$/.test(event.key)) {
		links.push({
			label: 'Event on The Blue Alliance',
			url: 'https://www.thebluealliance.com/event/' + event.key,
		});
		links.push({
			label: 'Event on Match13',
			url: 'https://www.match13.com/event/' + event.key,
		});
	}
	const district = event.districtKey?.match(/^([0-9]{4})([a-z0-9]+)$/);
	if (district && Number(district[1]) === event.year) {
		links.push({
			label: 'District on The Blue Alliance',
			url: 'https://www.thebluealliance.com/district/' + district[0],
		});
		links.push({
			label: 'District on Match13',
			url:
				'https://www.match13.com/district/' +
				district[2] +
				'?year=' +
				event.year,
		});
	}
	return links;
}
export function filterHistoryEvents(
	events: readonly HistoryEvent[],
	query: string,
	ownOnly: boolean,
) {
	const term = query.trim().toLowerCase();
	return events
		.filter(
			(event) =>
				(!ownOnly || event.isParticipant) &&
				(!term ||
					[event.key, event.name, event.location, event.districtKey].some(
						(value) => value?.toLowerCase().includes(term),
					)),
		)
		.sort(
			(a, b) =>
				(b.startDate ?? '').localeCompare(a.startDate ?? '') ||
				a.name.localeCompare(b.name),
		);
}
export function playoffRows(
	schedule: EventSchedule,
	event: string,
	query = '',
) {
	if (schedule.eventId !== event)
		throw new Error('Event schedule did not match the selected event.');
	const team = query.trim();
	return schedule.matches
		.filter(
			(match) =>
				match.level === 'elimination' &&
				(!team ||
					[...match.red, ...match.blue].some(
						(number) => String(number) === team,
					)),
		)
		.map((match) => ({
			key: match.key,
			label: match.label,
			number: match.number,
			red: match.red,
			blue: match.blue,
			status: match.phase === 'completed' ? 'Final' : 'Not final',
			redScore:
				match.phase === 'completed' && count(match.scores?.red.score)
					? match.scores!.red.score
					: null,
			blueScore:
				match.phase === 'completed' && count(match.scores?.blue.score)
					? match.scores!.blue.score
					: null,
		}))
		.sort((a, b) => a.number - b.number);
}

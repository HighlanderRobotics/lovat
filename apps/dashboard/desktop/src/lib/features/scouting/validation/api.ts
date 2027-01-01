import type { DashboardDataSource } from '#lib/data/source.ts';
import { lovatAPI, raise } from '#lib/api/client.ts';
import { getMatches } from '#lib/api/endpoints.ts';
import { MatchType } from '#lib/models/match.ts';
import {
	stations,
	type Estimate,
	type Observation,
	type ReportIndexRow,
	type ValidationMatch,
} from './model.ts';

type ReportResponse = {
	uuid: string;
	teamMatchKey?: string;
	reliability?: string;
	flagged?: boolean;
	scouter: { uuid: string; name: string };
	teamMatchData: { key: string; teamNumber: number; tournamentKey?: string };
};
export async function validationSnapshot(
	data: DashboardDataSource,
	eventId: string,
) {
	if (data.kind === 'mock') {
		const schedule = await data.listSchedule(eventId);
		const reports: ReportIndexRow[] = [];
		const matches = schedule.matches.map((match): ValidationMatch => {
			const positions = [...match.redStations, ...match.blueStations].map(
				(slot, i) => {
					const key = match.key + '_' + i;
					if (slot.submitted && slot.scouter)
						reports.push({
							id: match.key + ':' + i + ':0',
							matchKey: key,
							team: slot.team,
							scouterId: slot.scouter,
							scouter: slot.scouter,
							flagged: false,
						});
					return {
						team: slot.team,
						key,
						ownReports: slot.submitted ? 1 : 0,
						externalReports: slot.externalReports,
					};
				},
			);
			return {
				key: match.key,
				label: match.label,
				number: match.number,
				completed: match.phase === 'completed',
				red: positions.slice(0, 3),
				blue: positions.slice(3),
				scores: match.scores,
			};
		});
		return { matches, reports, partial: false };
	}

	// Manager index exposes exactly our team's reports; the existing schedule also
	// carries submitted counts, including positions beyond the capped index.
	const [raw, response] = await Promise.all([
		getMatches(eventId),
		lovatAPI.get('/v1/manager/scouterreports', { tournamentKey: eventId }),
	]);
	if (!response.ok) raise(response, 'Could not load report index.');
	const indexed = response.json<ReportResponse[]>();
	if (
		!Array.isArray(indexed) ||
		indexed.some(
			(row) =>
				!row.uuid ||
				!row.scouter?.uuid ||
				!row.teamMatchData?.key ||
				(row.teamMatchData.tournamentKey &&
					row.teamMatchData.tournamentKey !== eventId),
		)
	)
		throw new Error(
			'The report index response is incomplete or outside the selected tournament.',
		);
	const reports = indexed.map((row) => ({
		id: row.uuid,
		matchKey: row.teamMatchKey ?? row.teamMatchData.key,
		team: row.teamMatchData.teamNumber,
		scouterId: row.scouter.uuid,
		scouter: row.scouter.name,
		flagged: row.flagged === true || !!row.reliability?.startsWith('FLAGGED'),
		reliability: row.reliability,
	}));
	const matches = raw
		.filter((match) => match.identity.type !== MatchType.practice)
		.map((match): ValidationMatch => {
			const key = match.identity.toMediumKey();
			const positions = [...match.red, ...match.blue].map((slot, index) => ({
				key: key + '_' + index,
				team: slot.teamNumber,
				ownReports: slot.scouters.filter((scout) => scout.isScouted).length,
				externalReports:
					Number.isInteger(slot.externalReportCount) &&
					slot.externalReportCount >= 0
						? slot.externalReportCount
						: null,
			}));
			return {
				key,
				label:
					(match.identity.type === MatchType.qualifier ? 'Q' : 'E') +
					match.identity.number,
				number: match.identity.number,
				completed: match.isFinished,
				red: positions.slice(0, 3),
				blue: positions.slice(3),
				scores: match.scores,
			};
		});
	return { matches, reports, partial: indexed.length >= 500 };
}

type AnalysisMetric = { value: unknown; samples: number };
type AnalysisResponse = {
	season: number;
	teams: Record<
		string,
		{
			timeline?: {
				tournamentKey: string;
				matchKey: string;
				metrics: Record<string, AnalysisMetric>;
			}[];
		}
	>;
};
export async function matchEstimates(
	eventId: string,
	match: ValidationMatch,
): Promise<Map<string, Estimate>> {
	if (!eventId.startsWith('2026')) return new Map();
	const slots = stations(match);
	const response = await lovatAPI.post('/v3/analysis', {
		teams: [...new Set(slots.map((slot) => slot.team))],
		season: 2026,
		metrics: ['rawLovatScore'],
		reliability: ['VERIFIED', 'UNVERIFIED'],
		sources: { tournamentKeys: [eventId] },
		matchKeys: slots.map((slot) => slot.key),
		timeline: true,
	});
	if (!response.ok) raise(response, 'Could not load scoring comparison.');
	const data = response.json<AnalysisResponse>();
	if (data.season !== 2026)
		throw new Error('Scoring comparison returned the wrong season.');
	const estimates = new Map<string, Estimate>();
	for (const slot of slots) {
		const result = data.teams?.[String(slot.team)]?.timeline?.find(
			(row) => row.tournamentKey === eventId && row.matchKey === slot.key,
		)?.metrics?.rawLovatScore;
		if (
			typeof result?.value === 'number' &&
			Number.isFinite(result.value) &&
			result.value >= 0 &&
			Number.isInteger(result.samples) &&
			result.samples > 0
		)
			estimates.set(slot.key, {
				points: result.value,
				samples: result.samples,
			});
	}
	return estimates;
}

type ObservationResponse = {
	uuid: string;
	scouter: { name: string; sourceTeamNumber?: number };
	reliability?: string;
	notes?: string;
	robotBrokeDescription?: string;
};
export async function matchObservations(match: ValidationMatch) {
	const settled = await Promise.allSettled(
		stations(match).map(async (slot) => {
			// Already-authorized analysis report endpoint respects active source filters
			// and masks other teams' individual scouts. No unscoped text access.
			const response = await lovatAPI.get(
				'/v1/analysis/scoutreports/match/' + encodeURIComponent(slot.key),
			);
			if (!response.ok) raise(response, 'Could not load observations.');
			const rows = response.json<ObservationResponse[]>();
			const observations = rows.flatMap((row): Observation[] =>
				row.uuid &&
				((typeof row.notes === 'string' && row.notes.trim()) ||
					(typeof row.robotBrokeDescription === 'string' &&
						row.robotBrokeDescription.trim()))
					? [
							{
								id: row.uuid,
								team: slot.team,
								scouter: row.scouter?.name ?? 'Scouter',
								sourceTeam: row.scouter?.sourceTeamNumber,
								note: typeof row.notes === 'string' ? row.notes : '',
								issue:
									typeof row.robotBrokeDescription === 'string'
										? row.robotBrokeDescription
										: '',
								reliability: row.reliability,
							},
						]
					: [],
			);
			return { observations, truncated: rows.length >= 1000 };
		}),
	);
	return {
		rows: settled.flatMap((result) =>
			result.status === 'fulfilled' ? result.value.observations : [],
		),
		partial: settled.some(
			(result) => result.status === 'rejected' || result.value.truncated,
		),
	};
}

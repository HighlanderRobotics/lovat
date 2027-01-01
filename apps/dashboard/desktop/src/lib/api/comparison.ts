import { lovatAPI, raise } from '#lib/api/client.ts';
import { metricCategories } from '#lib/metrics.ts';

import {
	MAX_ROBOT_METRICS,
	MAX_ROBOT_TEAMS,
	ROBOT_IMMOBILE,
	ROBOT_COVERAGE,
	type RobotSeries,
} from '#lib/api/comparison-types.ts';

const numericMetrics = new Set(
	metricCategories.flatMap(({ metrics }) => metrics.map((m) => m.path)),
);

interface WireMetric {
	value: unknown;
	samples: number;
}
interface WireAnalysis {
	season: number;
	teams: Record<
		string,
		{
			timeline?: {
				tournamentKey: string;
				matchKey: string;
				metrics: Record<string, WireMetric>;
			}[];
		}
	>;
}

function observation(metric: WireMetric | undefined): number | null {
	// The analysis engine reduces all eligible reports for a robot-match into
	// a single observation. samples=1 is one match, not one submitted report.
	return metric?.samples === 1 &&
		typeof metric.value === 'number' &&
		Number.isFinite(metric.value)
		? metric.value
		: null;
}

function immobileShare(metric: WireMetric | undefined): number | null {
	if (
		metric?.samples !== 1 ||
		!metric.value ||
		typeof metric.value !== 'object' ||
		Array.isArray(metric.value)
	)
		return null;
	const distribution = metric.value as Record<string, unknown>;
	const share = distribution.IMMOBILE;
	// A wholly empty role distribution is not proof that a robot was operational.
	return typeof share === 'number' &&
		Number.isFinite(share) &&
		share >= 0 &&
		share <= 1 &&
		Object.values(distribution).some(
			(v) => typeof v === 'number' && Number.isFinite(v) && v > 0,
		)
		? share * 100
		: null;
}

/** One authenticated, source-filtered read for the roster. No team-by-team
 * fanout; the server additionally bounds report/event reads and cold analysis. */
export async function readRobotSeries(
	eventId: string,
	teams: readonly number[],
	metricIds: readonly string[],
	verifiedOnly = false,
): Promise<RobotSeries> {
	const roster = [...new Set(teams)].sort((a, b) => a - b);
	const requested = [...new Set(metricIds)].sort();
	if (
		!/^2026[a-zA-Z0-9_-]{1,96}$/.test(eventId) ||
		!roster.length ||
		roster.length > MAX_ROBOT_TEAMS ||
		roster.some((t) => !Number.isInteger(t) || t <= 0 || t > 2_147_483_647) ||
		!requested.length ||
		requested.length > MAX_ROBOT_METRICS ||
		requested.some(
			(id) =>
				!numericMetrics.has(id) &&
				id !== ROBOT_IMMOBILE &&
				id !== ROBOT_COVERAGE,
		)
	)
		throw new Error(
			'Choose an eligible 2026 event, up to 100 teams and 12 metrics.',
		);

	const wireMetrics = [
		...new Set(
			requested.map((id) =>
				id === ROBOT_IMMOBILE
					? 'robotRole'
					: id === ROBOT_COVERAGE
						? 'rawLovatScore'
						: id,
			),
		),
	];
	const response = await lovatAPI.post('/v3/analysis', {
		teams: roster,
		metrics: wireMetrics,
		season: 2026,
		gameVersion: 1,
		timeline: true,
		sources: { tournamentKeys: [eventId] },
		reliability: verifiedOnly ? ['VERIFIED'] : ['VERIFIED', 'UNVERIFIED'],
	});
	if (!response.ok) raise(response, 'Could not load robot-match analysis.');
	const data = response.json<WireAnalysis>();
	if (
		!data ||
		data.season !== 2026 ||
		!data.teams ||
		typeof data.teams !== 'object'
	)
		throw new Error(
			'Robot-match analysis returned an unexpected season or data.',
		);

	// The backend already applies scope and excludes practice/training. Do not
	// merge parent/B/C identities or parse loose match prefixes. The model later
	// joins these precise slot keys against the completed official schedule.
	const result: Record<
		string,
		Record<string, Record<string, number | null>>
	> = {};
	const escaped = eventId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const validSlot = new RegExp('^' + escaped + '_qm[1-9]\\d*_[0-5]$');
	for (const team of roster) {
		const slots: Record<string, Record<string, number | null>> = {};
		const seen = new Set<string>();
		const timeline = data.teams[String(team)]?.timeline;
		if (!Array.isArray(timeline))
			throw new Error(
				'Robot-match analysis was incomplete; retry the request.',
			);
		for (const point of timeline) {
			if (point?.tournamentKey !== eventId || !validSlot.test(point.matchKey))
				continue;
			// Duplicate slot responses are ambiguous, not independent matches.
			if (seen.has(point.matchKey)) {
				delete slots[point.matchKey];
				continue;
			}
			seen.add(point.matchKey);
			slots[point.matchKey] = Object.fromEntries(
				requested.map((id) => [
					id,
					id === ROBOT_IMMOBILE
						? immobileShare(point.metrics?.robotRole)
						: id === ROBOT_COVERAGE
							? observation(point.metrics?.rawLovatScore) !== null
								? 1
								: null
							: observation(point.metrics?.[id]),
				]),
			);
		}
		result[String(team)] = slots;
	}
	return { eventId, metricIds: requested, verifiedOnly, teams: result };
}

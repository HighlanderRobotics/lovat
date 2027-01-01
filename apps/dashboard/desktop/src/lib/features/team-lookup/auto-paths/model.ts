import {
	AutoPathEventType,
	AutoPathLocation,
	locationName,
	locationOffset,
	type AutoPath,
	type AutoPathEvent,
	type Offset,
} from '#lib/models/autoPath.ts';
import { MatchType } from '#lib/models/match.ts';

const knownLocations = new Set<AutoPathLocation>([
	AutoPathLocation.leftTrench,
	AutoPathLocation.leftBump,
	AutoPathLocation.hub,
	AutoPathLocation.rightTrench,
	AutoPathLocation.rightBump,
	AutoPathLocation.neutralZone,
	AutoPathLocation.depot,
	AutoPathLocation.outpost,
	AutoPathLocation.tower,
	AutoPathLocation.startLeftTrench,
	AutoPathLocation.startLeftBump,
	AutoPathLocation.startHub,
	AutoPathLocation.startRightTrench,
	AutoPathLocation.startRightBump,
]);

export function mappedLocation(event: AutoPathEvent): Offset | null {
	return knownLocations.has(event.location)
		? locationOffset(event.location)
		: null;
}

export function zoneName(location: AutoPathLocation) {
	return knownLocations.has(location)
		? (location >= AutoPathLocation.startLeftTrench ? 'Start · ' : '') +
				locationName(location)
		: 'Location unavailable';
}

const descriptions: Partial<Record<AutoPathEventType, string>> = {
	[AutoPathEventType.startMatch]: 'Start',
	[AutoPathEventType.startScoring]: 'Started scoring',
	[AutoPathEventType.stopScoring]: 'Finished scoring',
	[AutoPathEventType.intake]: 'Intake',
	[AutoPathEventType.outtake]: 'Outtake',
	[AutoPathEventType.disrupt]: 'Disrupted fuel',
	[AutoPathEventType.cross]: 'Crossed zone',
	[AutoPathEventType.climb]: 'Climb',
	[AutoPathEventType.startFeeding]: 'Started feeding',
	[AutoPathEventType.stopFeeding]: 'Finished feeding',
};

export function eventName(event: AutoPathEvent) {
	const description = descriptions[event.type] ?? 'Recorded event';
	const hasQuantity = [
		AutoPathEventType.stopScoring,
		AutoPathEventType.intake,
		AutoPathEventType.outtake,
		AutoPathEventType.stopFeeding,
	].includes(event.type);
	const quantity = event.quantity;
	return (
		description +
		(hasQuantity &&
		typeof quantity === 'number' &&
		Number.isFinite(quantity) &&
		quantity >= 0
			? ' · ' + quantity + ' fuel'
			: '')
	);
}

export function recordedOffset(timestamp: number) {
	return Number.isFinite(timestamp) && timestamp >= 0
		? (timestamp / 1000).toFixed(1) + ' s'
		: 'Offset unavailable';
}

export type PathSummary = {
	id: number;
	path: AutoPath;
	frequency: number | null;
	average: number | null;
	matchLinks: { key: string; label: string; tournament: string }[];
};

/** The API's frequency counts report observations, not unique matches. Its
 * grouped representative timeline can contain a longer sequence than other
 * reports in that same group, so never duplicate its location counts. */
export function summarizePaths(paths: readonly AutoPath[]): PathSummary[] {
	return paths
		.map((path, id): PathSummary => {
			const scores = path.scores.filter(
				(score) =>
					typeof score === 'number' && Number.isFinite(score) && score >= 0,
			);
			const matchLinks = new Map<string, PathSummary['matchLinks'][number]>();
			for (const match of path.matches) {
				const key = match.toMediumKey();
				matchLinks.set(key, {
					key,
					label:
						(match.type === MatchType.qualifier
							? 'Q'
							: match.type === MatchType.practice
								? 'P'
								: 'E') + match.number,
					tournament: match.localizedTournament,
				});
			}
			return {
				id,
				path,
				frequency:
					Number.isInteger(path.frequency) && path.frequency > 0
						? path.frequency
						: null,
				average: scores.length
					? scores.reduce((sum, score) => sum + score, 0) / scores.length
					: null,
				matchLinks: [...matchLinks.values()],
			};
		})
		.sort((a, b) => (b.frequency ?? -1) - (a.frequency ?? -1) || a.id - b.id);
}

export type LocationCount = {
	location: AutoPathLocation;
	position: Offset;
	groups: number;
};
/** Counts each mapped zone once per returned representative route group.
 * Not a robot travel trace, dwell time, or report-frequency-weighted heatmap. */
export function locationCounts(paths: readonly AutoPath[]): LocationCount[] {
	const counts = new Map<AutoPathLocation, number>();
	for (const path of paths) {
		const unique = new Set(
			path.timeline
				.filter((event) => mappedLocation(event) !== null)
				.map((event) => event.location),
		);
		for (const location of unique)
			counts.set(location, (counts.get(location) ?? 0) + 1);
	}
	return [...counts.entries()]
		.map(([location, groups]) => ({
			location,
			groups,
			position: locationOffset(location),
		}))
		.sort((a, b) => b.groups - a.groups || a.location - b.location);
}

/** Playback reveals discrete, mapped recorded observations. Unlocated events
 * never inherit an interpolated or last-known position. */
export function playbackFrame(
	timeline: readonly AutoPathEvent[],
	index: number,
) {
	const current = timeline[index];
	const positions = new Map<
		AutoPathLocation,
		{ position: Offset; count: number }
	>();
	if (!current) return { current: undefined, position: null, visited: [] };
	for (const event of timeline.slice(0, index + 1)) {
		const position = mappedLocation(event);
		if (!position) continue;
		positions.set(event.location, {
			position,
			count: (positions.get(event.location)?.count ?? 0) + 1,
		});
	}
	return {
		current,
		position: mappedLocation(current),
		visited: [...positions.entries()].map(([location, value]) => ({
			location,
			...value,
		})),
	};
}

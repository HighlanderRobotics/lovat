import { invoke, isTauri } from '@tauri-apps/api/core';
import type {
	EventSummary,
	MatchStatus,
	MatchSummary,
	TeamNumber,
} from '#lib/data/model.ts';

/** Mirrors `MatchActivityAttributes.Match` in the Swift plugin. */
export interface ActivityMatch {
	label: string;
	alliance: 'red' | 'blue';
	/** Alliance partners, excluding the followed team. */
	partners: TeamNumber[];
	opponents: TeamNumber[];
	startTime: number | null;
}

/** Mirrors `MatchActivityAttributes.ContentState`. */
export interface ActivityState {
	eventName: string;
	nowMatch: string | null;
	next: ActivityMatch | null;
	updatedAt: number;
}

export interface LiveActivityStatus {
	supported: boolean;
	enabled: boolean;
	active: boolean;
	dismissed: boolean;
}

function forTeam(match: MatchSummary, team: TeamNumber): ActivityMatch | null {
	const alliance = match.red.includes(team)
		? 'red'
		: match.blue.includes(team)
			? 'blue'
			: null;
	if (!alliance) return null;
	const own = alliance === 'red' ? match.red : match.blue;
	return {
		label: match.label,
		alliance,
		partners: own.filter((number) => number !== team),
		opponents: alliance === 'red' ? [...match.blue] : [...match.red],
		startTime: match.startTime,
	};
}

/**
 * The Live Activity's content for the followed team, or null when there is
 * nothing to track (its schedule is complete or unknown), which ends it.
 */
export function activityState(
	event: EventSummary,
	status: MatchStatus,
	clock = Math.floor(Date.now() / 1000),
): ActivityState | null {
	const next =
		status.team !== null && status.next && forTeam(status.next, status.team);
	if (!next) return null;
	return {
		eventName: event.name,
		nowMatch:
			status.nowConfirmed === false ? null : (status.now?.label ?? null),
		next,
		updatedAt: clock,
	};
}

/** Clear the previous event's tracker when there is no selected event/team. */
export async function stopLiveActivity(): Promise<
	LiveActivityStatus | undefined
> {
	if (!isTauri()) return undefined;
	return invoke<LiveActivityStatus>('plugin:live-activity|stop').catch(
		() => undefined,
	);
}

/**
 * Starts, updates or ends the iOS match tracker. Outside the Tauri app, or where
 * the native plugin is unavailable, it does nothing and returns undefined.
 */
export async function syncLiveActivity(
	event: EventSummary,
	status: MatchStatus,
): Promise<LiveActivityStatus | undefined> {
	if (!isTauri()) return undefined;
	if (status.team === null) return stopLiveActivity();
	const state = activityState(event, status);
	try {
		return await invoke<LiveActivityStatus>('plugin:live-activity|sync', {
			eventKey: event.id,
			teamNumber: status.team,
			preview: false,
			state: state && JSON.stringify(state),
		});
	} catch {
		return undefined;
	}
}

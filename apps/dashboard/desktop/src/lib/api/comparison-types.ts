export const MAX_ROBOT_METRICS = 12;
export const MAX_ROBOT_TEAMS = 100;
export const ROBOT_IMMOBILE = 'immobileRoleShare';
export const ROBOT_COVERAGE = 'reportCoverage';

export type RobotSeries = {
	eventId: string;
	/** Only requested, successfully fetched metrics. */
	metricIds: readonly string[];
	verifiedOnly: boolean;
	/** Event-local numeric participant -> exact robot-slot key -> per-match values. */
	teams: Readonly<
		Record<
			string,
			Readonly<Record<string, Readonly<Record<string, number | null>>>>
		>
	>;
};

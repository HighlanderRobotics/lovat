export interface MetricRow {
	id: string;
	label: string;
	value: string;
	rank?: string;
	samples?: number;
	observations?: readonly (number | null | undefined)[];
	trendLabel?: string;
	trendUnavailable?: boolean;
	range?: string;
	href?: string;
	accessibleLabel?: string;
	detail?: boolean;
}
export interface MetricGroup {
	label: string;
	rows: readonly MetricRow[];
}

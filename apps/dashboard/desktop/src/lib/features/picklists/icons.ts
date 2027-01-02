export const picklistIconOptions = [
	{ name: 'format_list_numbered', label: 'Ranked list' },
	{ name: 'star', label: 'Star' },
	{ name: 'flag', label: 'Flag' },
	{ name: 'shield', label: 'Shield' },
	{ name: 'bar_chart', label: 'Chart' },
	{ name: 'compare_arrows', label: 'Compare' },
	{ name: 'assignment', label: 'Clipboard' },
	{ name: 'schedule', label: 'Clock' },
	{ name: 'group', label: 'Teams' },
	{ name: 'check_circle', label: 'Check' },
	{ name: 'grid_view', label: 'Grid' },
	{ name: 'archive', label: 'Archive' },
] as const;
export type PicklistIcon = (typeof picklistIconOptions)[number]['name'];
export const defaultPicklistIcon: PicklistIcon = 'format_list_numbered';
export function normalizePicklistIcon(value: unknown): PicklistIcon {
	return (
		picklistIconOptions.find((icon) => icon.name === value)?.name ??
		defaultPicklistIcon
	);
}

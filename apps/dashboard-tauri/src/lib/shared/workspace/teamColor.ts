import { teamGradientColor, teamPrimaryColor } from '#lib/teamColors.ts';

type TeamColorOptions = number | { number: number; flat: boolean };

/** Share the legacy Dashboard's cached FRC Colors lookup without changing card layout. */
export function teamColor(node: HTMLElement, team: TeamColorOptions) {
	let generation = 0;
	function update(options: TeamColorOptions) {
		const number = typeof options === 'number' ? options : options.number;
		const flat = typeof options !== 'number' && options.flat;
		const current = ++generation;
		if (!number) {
			delete node.dataset.teamCard;
			node.style.removeProperty('background-image');
			node.style.removeProperty('--team-primary');
			node.style.removeProperty('--team-gradient-color');
			return;
		}
		node.dataset.teamCard = '';
		const fallback = ['#555555', '#346392', '#9a413d', '#857036', '#366c5b'][
			number % 5
		];
		node.style.setProperty('--team-primary', fallback);
		node.style.setProperty('--team-gradient-color', fallback);
		if (flat) node.style.removeProperty('background-image');
		else
			node.style.backgroundImage =
				'linear-gradient(90deg, var(--team-card-tint, color-mix(in srgb, var(--team-gradient-color) 45%, #292929)), #292929)';
		void teamPrimaryColor(String(number)).then((color) => {
			if (current === generation && color) {
				node.style.setProperty('--team-primary', color);
				node.style.setProperty(
					'--team-gradient-color',
					teamGradientColor(color),
				);
			}
		});
	}
	update(team);
	return {
		update,
		destroy() {
			generation++;
		},
	};
}

import { teamPrimaryColor } from '#lib/teamColors.ts';

/** Share the legacy Dashboard's cached FRC Colors lookup without changing card layout. */
export function teamColor(node: HTMLElement, team: number) {
	let generation = 0;
	function update(number: number) {
		const current = ++generation;
		node.dataset.teamCard = '';
		node.style.setProperty(
			'--team-primary',
			['#62499a', '#346392', '#9a413d', '#857036', '#366c5b'][number % 5],
		);
		node.style.backgroundImage =
			'linear-gradient(90deg, var(--team-card-tint, color-mix(in srgb, var(--team-primary) 45%, #292929)), #292929)';
		void teamPrimaryColor(String(number)).then((color) => {
			if (current === generation && color)
				node.style.setProperty('--team-primary', color);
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

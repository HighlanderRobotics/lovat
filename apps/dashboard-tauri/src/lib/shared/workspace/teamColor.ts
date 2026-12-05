import { teamPrimaryColor } from '#lib/teamColors.ts';

/** Share the legacy Dashboard's cached FRC Colors lookup without changing card layout. */
export function teamColor(node: HTMLElement, team: number) {
	let generation = 0;
	function update(number: number) {
		const current = ++generation;
		node.style.removeProperty('--team-primary');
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

import type { RouteName } from '#lib/app/routing/routes.ts';
import {
	publicTeamLogo,
	publicTeams,
} from '#lib/features/team-lookup/public-results.ts';
import { nodes } from '#lib/design/behaviors.ts';
import { textOf, type DesignNode } from '#lib/design/model.ts';

/** Fill the shared Teams row template with the event snapshot before adding search and navigation. */
export function populateRankings(tree: DesignNode, route: RouteName) {
	const body = nodes(tree).find((item) => item.name === 'Body');
	if (!body) return;
	const templates = body.children.filter(
		(item): item is DesignNode =>
			typeof item !== 'string' && /^\d+\s+[⁃-]/.test(textOf(item)),
	);
	const template = templates[0];
	if (!template) return;

	const mode = route.includes('.score')
		? 'score'
		: route.includes('.record')
			? 'record'
			: 'rank';
	const winRate = (team: (typeof publicTeams)[number]) =>
		Number(team.record.split('-')[0]) / Math.max(1, team.played);
	const teams = [...publicTeams].sort((a, b) => {
		if (a.event !== b.event) return a.event.localeCompare(b.event);
		return (
			(mode === 'record'
				? winRate(b) - winRate(a)
				: mode === 'score'
					? b.average - a.average
					: 0) || a.rank - b.rank
		);
	});
	const rows = teams.map((team) => {
		const matching = templates.find((item) =>
			textOf(item).startsWith(`${team.number} `),
		);
		const row = structuredClone(matching ?? template);
		const parts = nodes(row);
		const [name, summary, value] = parts.filter((item) => item.tag === 'p');
		const icon = parts.find((item) => item.name === 'image 1');
		row.id = `team-ranking:${team.number}`;
		name.children = [`${team.number} - ${team.name}`];
		name.style +=
			';flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis';
		summary.children = [
			team.event === '2026casnf'
				? `${mode === 'rank' ? '' : `#${team.rank} / `}${team.rankingPoints} RP / ${team.played} QM`
				: team.eventName,
		];
		value.children = [
			String(
				mode === 'record'
					? team.record
					: mode === 'score'
						? team.average
						: team.rank,
			),
		];
		value.style += ';font-size:18px';
		value.style = value.style.replace('text-box-trim:trim-both;', '');
		const valueContainer = parts.find((item) => item.children.includes(value));
		if (valueContainer) valueContainer.style += ';width:auto;min-width:39px';
		const url = publicTeamLogo(team.number);
		if (icon) {
			const image = icon.children[0];
			if (url && image && typeof image !== 'string') image.src = url;
			else if (!matching) {
				icon.children = [];
				icon.style += ';background:#404040;border-radius:4px';
			}
		}
		if (!matching) {
			row.style += ';background-image:none;background-color:#292929';
			const accent = parts[1]?.children[0];
			if (accent && typeof accent !== 'string')
				accent.style += ';background-color:#615279';
		}
		return row;
	});
	const fixed = body.children.filter(
		(item) => typeof item === 'string' || !templates.includes(item),
	);
	body.children = [...fixed, ...rows];
}

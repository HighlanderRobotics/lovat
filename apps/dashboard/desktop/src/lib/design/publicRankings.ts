import { teamGradientColor } from '#lib/teamColors.ts';
import type { RouteName } from '#lib/app/routing/routes.ts';
import type {
	MatchStatus,
	MatchSummary,
	TeamStanding,
} from '#lib/data/model.ts';
import { nodes } from '#lib/design/behaviors.ts';
import { textOf, type DesignNode } from '#lib/design/model.ts';

/** Missing values read as a dash, never as zero. */
const shown = (value: string | number | null) =>
	value === null ? '—' : String(value);
const summaryOf = (standing: TeamStanding) =>
	`${shown(standing.rankingPoints)} RP / ${shown(standing.played)} QM`;

const neutralRow = ';background-image:none;background-color:#292929';

/** Replace a template row's logo tile with the team's branding, robot photo or a neutral tile. */
function brandTile(row: DesignNode, standing: TeamStanding) {
	const parts = nodes(row);
	const icon = parts.find((item) => item.name === 'image 1');
	const tile = parts.find((item) => item.children.includes(icon!));
	const { logo, color, tint, photo } = standing.team.branding;
	const image = icon?.children[0];
	if (icon && image && typeof image !== 'string' && (logo ?? photo)) {
		image.src = logo ?? photo;
	} else if (icon) {
		icon.children = [];
		icon.style += ';background:#404040;border-radius:4px';
	}
	// Logos (reference tiles or FRC avatars) sit padded on their colour; photos fill the tile.
	if (tile)
		tile.style += logo
			? `;background-image:none;background-color:${color ?? '#404040'}`
			: ';background-image:none;background-color:#404040;padding:0;overflow:clip';
	if (tile && !logo && photo && icon) icon.style += ';width:38px;height:38px';
	row.style +=
		logo && tint
			? `;background-image:linear-gradient(90deg, ${teamGradientColor(tint)} 0%, rgba(0,0,0,0) 100%), linear-gradient(90deg, #292929 0%, #292929 100%)`
			: neutralRow;
}

/** Fill the shared Teams row template with the event standings before adding search and navigation. */
export function populateRankings(
	tree: DesignNode,
	route: RouteName,
	standings: readonly TeamStanding[],
) {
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
	const winRate = (standing: TeamStanding) =>
		standing.record === null
			? -1
			: Number(standing.record.split('-')[0]) /
				Math.max(1, standing.played ?? 0);
	// Unknown values sort after every known one.
	const last = Number.POSITIVE_INFINITY;
	const sorted = [...standings].sort(
		(a, b) =>
			(mode === 'record'
				? winRate(b) - winRate(a)
				: mode === 'score'
					? (b.averageScore ?? -last) - (a.averageScore ?? -last)
					: 0) || (a.rank ?? last) - (b.rank ?? last),
	);
	const rows = sorted.map((standing) => {
		const { number, name: teamName } = standing.team;
		const matching = templates.find((item) =>
			textOf(item).startsWith(`${number} `),
		);
		const row = structuredClone(matching ?? template);
		const parts = nodes(row);
		const [name, summary, value] = parts.filter((item) => item.tag === 'p');
		row.id = `team-ranking:${number}`;
		name.children = [`${number} - ${teamName}`];
		name.style +=
			';flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis';
		summary.children = [
			`${mode === 'rank' ? '' : `#${shown(standing.rank)} / `}${summaryOf(standing)}`,
		];
		// Reference rows were sized for shorter summaries; keep each on one line.
		summary.style += ';white-space:nowrap';
		value.children = [
			String(
				mode === 'record'
					? shown(standing.record)
					: mode === 'score'
						? shown(standing.averageScore)
						: shown(standing.rank),
			),
		];
		value.style += ';font-size:18px';
		value.style = value.style.replace('text-box-trim:trim-both;', '');
		const valueContainer = parts.find((item) => item.children.includes(value));
		if (valueContainer) valueContainer.style += ';width:auto;min-width:39px';
		if (!matching) {
			brandTile(row, standing);
			const accent = parts[1]?.children[0];
			if (accent && typeof accent !== 'string' && !standing.team.branding.logo)
				accent.style += ';background-color:#615279';
		}
		return row;
	});
	const fixed = body.children.filter(
		(item) => typeof item === 'string' || !templates.includes(item),
	);
	body.children = [...fixed, ...rows];
}

const homeCard = /^\d+ \d+ RP \/ \d+ QM \d+$/;

/** Fill Home's four team cards with the top of the standings; hide cards with no team to show. */
export function populateHomeTeams(
	tree: DesignNode,
	standings: readonly TeamStanding[],
) {
	// The outermost node with one team's text is the whole card, including its logo tile.
	const cards: DesignNode[] = [];
	(function visit(node: DesignNode) {
		if (homeCard.test(textOf(node))) return void cards.push(node);
		for (const child of node.children)
			if (typeof child !== 'string') visit(child);
	})(tree);
	const top = [...standings].sort(
		(a, b) =>
			(a.rank ?? Number.POSITIVE_INFINITY) -
			(b.rank ?? Number.POSITIVE_INFINITY),
	);
	cards.forEach((card, index) => {
		const standing = top[index];
		if (!standing) {
			card.style += ';visibility:hidden';
			return;
		}
		const [number, summary, rank] = nodes(card).filter(
			(item) => item.tag === 'p',
		);
		number.children = [String(standing.team.number)];
		summary.children = [summaryOf(standing)];
		rank.children = [shown(standing.rank)];
		card.id = `home-team:${standing.team.number}`;
		brandTile(card, standing);
	});
}

/** Fill Home's match cards: the match on the field, then the event team's next match. */
export function populateHomeMatches(
	tree: DesignNode,
	status: MatchStatus | undefined,
) {
	const cards = nodes(tree).filter((node) =>
		node.name.startsWith('Qualification '),
	);
	const shown: [MatchSummary | null | undefined, string][] = [
		[status?.now, 'Now Playing'],
		[status?.next, `NEXT FOR ${status?.team ?? ''}`],
	];
	cards.slice(0, 2).forEach((card, index) => {
		const [match, badge] = shown[index]!;
		if (!match) {
			card.style += ';display:none';
			return;
		}
		// Title, badge, then the blue row and the red row, three teams each.
		const [title, label, ...teams] = nodes(card).filter(
			(item) => item.tag === 'p',
		);
		title.children = [`Qualification ${match.number}`];
		label.children = [badge];
		[...match.blue, ...match.red].forEach((team, slot) => {
			if (teams[slot]) teams[slot].children = [String(team)];
		});
		card.id = `home-match:${match.key}`;
	});
}

/** Local banner artwork for events that have it; other events get a neutral banner. */
const eventArtwork = new Set(['2026casnf']);

/** Title Home's event banner with the selected event; show the photo only where it depicts that event. */
export function populateHomeEvent(
	tree: DesignNode,
	event: { id: string; name: string } | undefined,
) {
	const all = nodes(tree);
	const title = all.find(
		(node) => node.tag === 'p' && textOf(node) === 'San Francisco Regional',
	);
	if (title) {
		title.children = [event?.name ?? 'No tournament selected'];
		// Long event names wrap upward from the banner's bottom edge instead of overflowing.
		title.style = title.style
			.replace(/top:\d+px;?/, '')
			.replace('white-space:nowrap', 'white-space:normal');
		title.style += ';bottom:7px;right:13px;line-height:26px';
	}
	const photo = all.find((node) => node.id === '5775:9819');
	if (photo && (!event || !eventArtwork.has(event.id))) {
		photo.children = [];
		photo.style += ';background:#292929';
	}
}

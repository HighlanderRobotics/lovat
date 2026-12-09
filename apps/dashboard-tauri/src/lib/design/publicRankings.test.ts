import { describe, expect, it } from 'vitest';
import scene from '#lib/design/scenes/5775-9807.json';
import { populateHomeTeams } from '#lib/design/publicRankings.ts';
import { createFixtures } from '#lib/data/mock/fixtures.ts';
import { nodes } from '#lib/design/behaviors.ts';
import { textOf, type DesignNode } from '#lib/design/model.ts';

const home = () => structuredClone(scene) as unknown as DesignNode;

describe('populateHomeTeams', () => {
	it('shows the top four standings with each team’s own photo or logo', () => {
		const tree = home();
		const standings = createFixtures().standings;
		populateHomeTeams(tree, standings);
		const cards = nodes(tree).filter((node) =>
			node.id?.startsWith('home-team:'),
		);
		expect(cards.map((card) => card.id)).toEqual(
			standings.slice(0, 4).map((s) => `home-team:${s.team.number}`),
		);
		for (const [index, card] of cards.entries()) {
			const standing = standings[index]!;
			expect(textOf(card)).toBe(
				`${standing.team.number} ${standing.rankingPoints} RP / ${standing.played} QM ${standing.rank}`,
			);
			const image = nodes(card).find((node) => node.tag === 'img');
			const { logo, photo } = standing.team.branding;
			expect(image?.src).toBe(logo ?? photo);
		}
	});

	it('hides cards when the event has no standings', () => {
		const tree = home();
		populateHomeTeams(tree, []);
		const hidden = nodes(tree).filter((node) =>
			node.style.endsWith('visibility:hidden'),
		);
		expect(hidden).toHaveLength(4);
	});
});

describe('populateHomeMatches', () => {
	it('shows the match on the field and the team’s next match, blue row first', async () => {
		const { createMockDataSource } = await import('#lib/data/mock/source.ts');
		const { populateHomeMatches } =
			await import('#lib/design/publicRankings.ts');
		const data = createMockDataSource();
		const status = await data.matchStatus((await data.currentEvent()).id);
		const tree = home();
		populateHomeMatches(tree, status);
		const cards = nodes(tree).filter((node) =>
			node.id?.startsWith('home-match:'),
		);
		expect(cards.map(textOf)).toEqual([
			'Qualification 55 Now Playing 5700 10615 5940 8751 3970 7667',
			'Qualification 57 NEXT FOR 8033 4159 8033 841 10281 11230 7245',
		]);
	});

	it('hides both cards when there is no schedule', async () => {
		const { populateHomeMatches } =
			await import('#lib/design/publicRankings.ts');
		const tree = home();
		populateHomeMatches(tree, {
			eventId: 'e',
			team: 8033,
			now: null,
			next: null,
		});
		const hidden = nodes(tree).filter(
			(node) =>
				node.name.startsWith('Qualification ') &&
				node.style.endsWith('display:none'),
		);
		expect(hidden).toHaveLength(2);
	});
});

describe('populateHomeEvent', () => {
	it('titles the banner with the event and keeps artwork only for its own event', async () => {
		const { populateHomeEvent } = await import('#lib/design/publicRankings.ts');
		const sf = home();
		populateHomeEvent(sf, {
			id: '2026casnf',
			name: 'CA District San Francisco Event',
		});
		expect(
			nodes(sf).some((n) => textOf(n) === 'CA District San Francisco Event'),
		).toBe(true);
		expect(
			nodes(sf).find((n) => n.id === '5775:9819')!.children.length,
		).toBeGreaterThan(0);

		const other = home();
		populateHomeEvent(other, {
			id: '2026caoak',
			name: 'CA District Oakland Event',
		});
		expect(
			nodes(other).some((n) => textOf(n) === 'CA District Oakland Event'),
		).toBe(true);
		expect(nodes(other).find((n) => n.id === '5775:9819')!.children).toEqual(
			[],
		);
		expect(
			nodes(other).some((n) => textOf(n) === 'San Francisco Regional'),
		).toBe(false);
	});
});

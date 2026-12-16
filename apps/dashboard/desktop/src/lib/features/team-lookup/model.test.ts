import { expect, it } from 'vitest';
import { demoLookup } from '#lib/features/team-lookup/demo.ts';
import {
	distribution,
	isAnswered,
	metricStanding,
	robotPhoto,
	scopedReports,
} from '#lib/features/team-lookup/model.ts';

it('excludes missing values and ranks lower-is-better metrics across the source', () => {
	const source = demoLookup.sources[0];
	const metric = demoLookup.seasons[0].categories
		.flatMap((group) => group.metrics)
		.find((metric) => metric.id === 'recovery')!;
	const reports = scopedReports(demoLookup, source);
	expect(metricStanding(metric, reports, 8033)).toMatchObject({
		value: 4,
		rank: 1,
		total: 4,
	});
	expect(metricStanding(metric, reports, 7426)).toMatchObject({
		value: 7,
		rank: 4,
		total: 4,
	});
	expect(metricStanding(metric, reports, 1)).toMatchObject({
		value: undefined,
		rank: undefined,
	});
});

it('counts each option independently and includes explicit empty selections', () => {
	const options = [
		{ id: 'a', label: 'A' },
		{ id: 'b', label: 'B' },
	];
	expect(
		distribution(options, [['a', 'b'], ['a'], null].filter(isAnswered)).map(
			(item) => item.percent,
		),
	).toEqual([100, 50]);
	expect(
		distribution(options, [['a'], [], undefined].filter(isAnswered))[0].percent,
	).toBe(50);
});

it('uses photos only for the requested team, season, and build', () => {
	const team = demoLookup.teams[0],
		source = demoLookup.sources[0];
	const data = {
		...demoLookup,
		photos: [
			{
				team: team.number,
				season: source.season,
				build: 'practice',
				url: '/practice.png',
			},
			{
				team: team.number,
				season: '2025',
				build: source.build,
				url: '/archive.png',
			},
			{
				team: team.number,
				season: source.season,
				build: source.build,
				url: '/regional.png',
			},
		],
	};
	expect(robotPhoto(data, team, source)).toBe('/regional.png');
	expect(robotPhoto(demoLookup, team, demoLookup.sources[1])).toBeUndefined();
});

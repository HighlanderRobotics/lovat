import { lovatAPI, raise } from '#lib/api/client.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import {
	mockHistoryEvent,
	parseHistoryEvent,
	type HistoryEvent,
} from './model.ts';

export async function loadSeasonHistory(
	source: DashboardDataSource,
	year: number,
	active: () => boolean,
): Promise<HistoryEvent[]> {
	if (!Number.isSafeInteger(year) || year < 1992 || year > 2200)
		throw new Error('Select a valid season.');
	if (source.kind === 'mock') {
		return (await source.listTournaments(String(year))).flatMap(
			(tournament) => {
				const parsed = mockHistoryEvent(tournament);
				return parsed && parsed.year === year ? [parsed] : [];
			},
		);
	}
	// The existing authorized catalog already returns stored Tournament rows.
	// Limit pages and use explicit paging rather than downloading all seasons.
	const size = 150;
	const result = new Map<string, HistoryEvent>();
	let skip = 0;
	for (let page = 0; page < 15; page++) {
		if (!active()) return [];
		const response = await lovatAPI.get('/v1/manager/tournaments', {
			take: size,
			skip,
			filter: String(year),
		});
		if (!response.ok) raise(response, 'Could not load event history.');
		const payload = response.json<{ tournaments: unknown[]; count: number }>();
		if (
			!Number.isSafeInteger(payload.count) ||
			payload.count < 0 ||
			!Array.isArray(payload.tournaments) ||
			payload.tournaments.length > size ||
			(payload.tournaments.length === 0 && skip < payload.count)
		)
			throw new Error('The tournament catalog page is incomplete.');
		for (const value of payload.tournaments) {
			const event = parseHistoryEvent(value);
			if (event?.year === year) result.set(event.key, event);
		}
		skip += payload.tournaments.length;
		if (skip >= payload.count) return [...result.values()];
	}
	throw new Error(
		'This season exceeds the catalog page safety limit. Use the public provider for the complete list.',
	);
}

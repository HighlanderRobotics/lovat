import { prefs } from '#lib/storage.ts';
import { dedupeTournamentYear, formatTournamentLabel } from './tournamentLabels';

export interface Tournament {
	key: string;
	name: string;
	date?: Date | null;
	endDate?: Date | null;
	location?: string | null;
	/** One-based event week, when published. */
	week?: number;
	isParticipant?: boolean;
}

export function tournamentLabel(t: Tournament): string {
	return formatTournamentLabel(t.name, t.date?.getFullYear());
}

function parseDate(value: unknown): Date | null {
	if (typeof value !== 'string' || !value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function tournamentFromJson(json: any): Tournament {
	return {
		key: json.key,
		name: json.name,
		date: parseDate(json.startDate ?? json.date),
		endDate: parseDate(json.endDate),
		location: json.location ?? null,
		...(Number.isSafeInteger(json.week) && json.week >= 0 ? { week: json.week + 1 } : {}),
		isParticipant: json.isParticipant ?? false
	};
}

/**
 * The selected tournament, shared by every page, stored under the same
 * preference names the Flutter app used (`tournament`, `tournament_localized`).
 */
class CurrentTournament {
	value = $state<Tournament | null>(null);

	constructor() {
		const key = prefs.getString('tournament');
		const name = prefs.getString('tournament_localized');
		const week = Number(prefs.getString('tournament_week'));
		if (key && name) this.value = { key, name: dedupeTournamentYear(name), ...(Number.isSafeInteger(week) && week > 0 ? { week } : {}) };
	}

	set(t: Tournament | null) {
		if (t) {
			prefs.setString('tournament', t.key);
			prefs.setString('tournament_localized', tournamentLabel(t));
			if (t.week != null) prefs.setString('tournament_week', String(t.week));
			else prefs.remove('tournament_week');
			this.value = { ...t, name: tournamentLabel(t), date: null };
		} else {
			prefs.remove('tournament');
			prefs.remove('tournament_localized');
			prefs.remove('tournament_week');
			this.value = null;
		}
	}
}

export const currentTournament = new CurrentTournament();

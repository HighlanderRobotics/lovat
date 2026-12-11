export class ScoutingStore {
	responseScouter = $state<string | null>(null);
	matchPrediction = $state('Win');
	filters = $state<Record<string, string>>({});
	matchLevels = $state<string[]>(['Quals', 'Elims']);
}

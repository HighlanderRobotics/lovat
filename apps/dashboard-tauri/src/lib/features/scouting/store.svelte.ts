export class ScoutingStore {
	matchPrediction = $state('Win');
	filters = $state<Record<string, string>>({});
	matchLevels = $state<string[]>(['Quals', 'Elims']);
}

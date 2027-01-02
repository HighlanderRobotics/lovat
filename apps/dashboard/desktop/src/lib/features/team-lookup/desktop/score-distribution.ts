export function scoreDistribution(
	values: readonly (number | null | undefined)[],
) {
	const sorted = values
		.filter(
			(value): value is number =>
				typeof value === 'number' && Number.isFinite(value),
		)
		.sort((a, b) => a - b);
	const count = sorted.length;
	if (!count) return null;
	const average = sorted.reduce((sum, value) => sum + value, 0) / count;
	const middle = Math.floor(count / 2);
	const median =
		count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
	const deviation = Math.sqrt(
		sorted.reduce((sum, value) => sum + (value - average) ** 2, 0) / count,
	);
	return {
		count,
		average,
		median,
		min: sorted[0],
		max: sorted[count - 1],
		deviation,
	};
}

export function sparkline(values: readonly (number | null | undefined)[]) {
	const valid = values.filter(
		(value): value is number =>
			typeof value === 'number' && Number.isFinite(value),
	);
	if (!valid.length)
		return { count: 0, min: null, max: null, lines: [], dots: [] };
	const min = Math.min(...valid),
		max = Math.max(...valid);
	const runs: { x: number; y: number }[][] = [];
	let run: { x: number; y: number }[] = [];
	values.forEach((value, index) => {
		if (typeof value !== 'number' || !Number.isFinite(value)) {
			if (run.length) runs.push(run);
			run = [];
			return;
		}
		run.push({
			x: values.length === 1 ? 50 : 3 + (94 * index) / (values.length - 1),
			y: max === min ? 13 : 23 - (20 * (value - min)) / (max - min),
		});
	});
	if (run.length) runs.push(run);
	return {
		count: valid.length,
		min,
		max,
		lines: runs
			.filter((run) => run.length > 1)
			.map((run) =>
				run
					.map((point, index) => (index ? 'L' : 'M') + point.x + ' ' + point.y)
					.join(''),
			),
		dots: runs.filter((run) => run.length === 1).map((run) => run[0]),
	};
}

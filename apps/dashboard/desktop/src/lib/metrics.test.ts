import { describe, expect, it } from 'vitest';
import {
	formatMetric,
	metricCategories,
	numToStringRounded,
} from './metrics.ts';

describe('metric formatting', () => {
	it('always displays one decimal for measured values', () => {
		expect(numToStringRounded(3)).toBe('3.0');
		expect(numToStringRounded(3.04)).toBe('3.0');
		expect(numToStringRounded(3.25)).toBe('3.3');
		expect(numToStringRounded(null)).toBe('--');
	});

	it('applies units and custom formatters', () => {
		const metrics = metricCategories.flatMap((c) => c.metrics);
		const accuracy = metrics.find((m) => m.path === 'accuracy')!;
		const driver = metrics.find((m) => m.path === 'driverAbility')!;
		expect(formatMetric(accuracy, 72.44)).toBe('72.4%');
		expect(formatMetric(driver, 4)).toBe('4.0/5');
		expect(formatMetric(accuracy, null)).toBe('--');
	});
});

it('groups driver ability, phase scores and throughput exactly once', () => {
	const group = (id: string) =>
		metricCategories
			.filter((c) => c.metrics.some((m) => m.path === id))
			.map((c) => c.localizedName);
	expect(group('driverAbility')).toEqual(['Overview']);
	expect(group('endgamePoints')).toEqual(['Score']);
	expect(group('totalFuelOutputted')).toEqual(['Hub']);
});

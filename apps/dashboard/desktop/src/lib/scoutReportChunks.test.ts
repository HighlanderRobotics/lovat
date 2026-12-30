import { describe, expect, it } from 'vitest';
import { ChunkedReport, parseChunk } from './scoutReportChunks.ts';
import {
	splitScoutReportIntoCodes,
	reportCode,
} from '@lovat/contracts/report-transfer';

const sample = {
	uuid: 'r1',
	scouterUuid: 's1',
	tournamentKey: '2026test',
	matchNumber: 1,
	teamNumber: 8033,
	matchType: 'QUALIFICATION',
	notes: 'A+B & #3 50%20',
};
const chunks = splitScoutReportIntoCodes(sample, 64).map((chunk) =>
	parseChunk(reportCode(chunk)),
);

describe('scout report QR chunks', () => {
	it('reassembles actual Collection chunks in index order', () => {
		const report = new ChunkedReport(chunks.at(-1)!);
		expect(report.isComplete).toBe(false);
		for (const chunk of chunks.slice(0, -1).reverse())
			expect(report.add(chunk)).toBe(true);
		expect(report.isComplete).toBe(true);
		expect(JSON.parse(report.data)).toEqual(sample);
	});
	it('ignores repeat or conflicting chunks', () => {
		const report = new ChunkedReport(chunks[0]);
		expect(report.add(chunks[0])).toBe(false);
		expect(report.add({ ...chunks[1], total: 999 })).toBe(false);
		expect(report.chunks).toHaveLength(1);
	});
	it('rejects codes that are not Lovat reports', () => {
		expect(() => parseChunk('https://example.com')).toThrow();
		expect(() => parseChunk('not a url')).toThrow();
	});
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverageDimensions, coverageGeometry, coverageMaxRowWidth, coverageSideWidth } from '../../../src/features/scouting/coverage-layout.ts';

test('schedule coverage has symmetric gutters and six proportional cells on narrow and wide screens', () => {
  for (const width of [320, 393, 430, 768, 1024]) {
    const { rowWidth, gridWidth, cellWidth, iconScale } = coverageGeometry(width);
    const outside = (width - rowWidth) / 2;
    const left = outside + coverageSideWidth;
    const right = width - left - gridWidth;
    assert.ok(outside >= 0);
    const originalWidth = width - 2 * coverageDimensions.inset - coverageDimensions.labelWidth - coverageDimensions.labelGap;
    assert.equal(gridWidth, Math.min(originalWidth, coverageDimensions.chipWidth * coverageDimensions.stations * coverageDimensions.maxIconScale));
    assert.equal(left, right);
    assert.equal(gridWidth, cellWidth * coverageDimensions.stations);
    assert.ok(cellWidth > 0);
    assert.ok(iconScale >= 0.8 && iconScale <= coverageDimensions.maxIconScale);
  }
});

test('the matrix grows with the phone, but cells stop growing at the tablet width limit', () => {
  assert.ok(coverageGeometry(393).cellWidth > coverageGeometry(320).cellWidth);
  assert.equal(coverageGeometry(1024).rowWidth, coverageMaxRowWidth);
  assert.equal(coverageGeometry(1024).iconScale, coverageDimensions.maxIconScale);
  assert.equal(coverageGeometry(0).gridWidth, 0);
});

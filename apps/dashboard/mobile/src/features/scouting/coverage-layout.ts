// Retain the station widths from before the centering change. Distribute
// the former left label column and both outer margins evenly around the grid.
export const coverageDimensions = {
  inset: 16,
  labelWidth: 40,
  labelGap: 7,
  chipWidth: 40,
  chipHeight: 22,
  stations: 6,
  maxIconScale: 1.75,
} as const;

const { inset, labelWidth, labelGap, chipWidth, stations, maxIconScale } = coverageDimensions;
export const coverageSideWidth = inset + (labelWidth + labelGap) / 2;
export const coverageLabelGap = 3;
export const coverageMaxRowWidth = 2 * coverageSideWidth + chipWidth * stations * maxIconScale;

export function coverageGeometry(listWidth: number) {
  const rowWidth = Math.max(0, Math.min(coverageMaxRowWidth, listWidth));
  const sideWidth = Math.min(coverageSideWidth, rowWidth / 2);
  const gridWidth = Math.max(0, rowWidth - sideWidth * 2);
  const cellWidth = gridWidth / stations;
  const iconScale = Math.min(maxIconScale, Math.max(0.8, cellWidth / chipWidth));
  return { rowWidth, gridWidth, cellWidth, iconScale };
}

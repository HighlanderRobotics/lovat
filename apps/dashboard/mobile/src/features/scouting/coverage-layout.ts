// Center the six station cells independently of the match number column. The
// matching trailing gutter keeps the grid centered at every phone/tablet width.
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
export const coverageSideWidth = labelWidth + labelGap;
export const coverageMaxRowWidth = 2 * coverageSideWidth + chipWidth * stations * maxIconScale;

export function coverageGeometry(listWidth: number) {
  const rowWidth = Math.max(0, Math.min(coverageMaxRowWidth, listWidth - inset * 2));
  const gridWidth = Math.max(0, rowWidth - coverageSideWidth * 2);
  const cellWidth = gridWidth / stations;
  const iconScale = Math.min(maxIconScale, Math.max(0.8, cellWidth / chipWidth));
  return { rowWidth, gridWidth, cellWidth, iconScale };
}

// Backgrounds from the mobile Home team tiles. Team artwork itself stays dynamic.
const tileColors: Readonly<Partial<Record<number, string>>> = {
  114: '#0201ff',
  5940: '#ffe0bb',
  8033: '#ffffff',
  7426: '#dcab26',
};

export function teamLogoTile(number: number, hasArtwork: boolean) {
  const brand = tileColors[number];
  return {
    backgroundColor: brand ?? (hasArtwork ? 'transparent' : '#424242'),
    numberColor: brand && number !== 114 ? '#1f1f1f' : '#e0e0e0',
  };
}

export function teamArtworkSize(tileSize: number) {
  return Math.round(tileSize * 24 / 38);
}

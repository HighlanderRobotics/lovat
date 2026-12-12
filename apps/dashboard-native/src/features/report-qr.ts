export type Chunk = { uuid: string; index: number; total: number; data: string };

export function parseChunk(value: string): Chunk {
  const url = new URL(value);
  const raw = url.searchParams.get('d');
  if (!raw) throw new Error('That QR code is not from Lovat Collection.');
  const chunk = JSON.parse(raw) as Partial<Chunk> | null;
  if (!chunk || typeof chunk.uuid !== 'string' || !chunk.uuid || typeof chunk.data !== 'string' ||
      typeof chunk.index !== 'number' || !Number.isInteger(chunk.index) || typeof chunk.total !== 'number' ||
      !Number.isInteger(chunk.total) || chunk.total < 1 || chunk.index < 0 || chunk.index > chunk.total) {
    throw new Error('That QR code is not from Lovat Collection.');
  }
  return chunk as Chunk;
}

export function assembledReport(chunks: Chunk[]) {
  if (!chunks.length || chunks.length !== chunks[0].total) return null;
  const sorted = chunks.slice().sort((a, b) => a.index - b.index);
  if (sorted.some((chunk, index) => chunk.index !== sorted[0].index + index)) return null;
  return JSON.parse(sorted.map(chunk => chunk.data).join('')) as { teamNumber: number; matchNumber: number; matchType: string };
}

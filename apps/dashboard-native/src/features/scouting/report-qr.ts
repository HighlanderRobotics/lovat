export type Chunk = { uuid: string; index: number; total: number; data: string };
const maxChunks = 256;
const maxData = 4096;
const invalidCode = 'That QR code is not from Lovat Collection.';
const invalidReport = 'The scanned report is unreadable. Clear and scan again.';
const matchTypes = ['QUALIFICATION', 'ELIMINATION', 'PRACTICE'] as const;
type ScannedReport = Record<string, unknown> & { uuid: string; teamNumber: number; matchNumber: number;
  tournamentKey: string; scouterUuid: string; matchType: typeof matchTypes[number] };

function validChunk(chunk: unknown): chunk is Chunk {
  if (!chunk || typeof chunk !== 'object') return false;
  const { uuid, index, total, data } = chunk as Partial<Chunk>;
  return typeof uuid === 'string' && uuid.length > 0 && uuid.length <= 128 &&
    typeof data === 'string' && data.length > 0 && data.length <= maxData &&
    typeof total === 'number' && Number.isSafeInteger(total) && total >= 1 && total <= maxChunks &&
    typeof index === 'number' && Number.isSafeInteger(index) && index >= 0 && index <= (total - 1) * maxData;
}

export function parseChunk(value: string): Chunk {
  try {
    if (value.length > 4 * maxData) throw new Error(invalidCode);
    const url = new URL(value);
    if (url.origin !== 'https://lovat.app' || url.username || url.password ||
        (url.pathname !== '/c' && url.pathname !== '/')) throw new Error(invalidCode);
    const query = value.slice(value.indexOf('?') + 1);
    // Current Collection builds put JSON straight after d= rather than URL-encoding it.
    // Read that complete JSON so a note containing & or # is not truncated and '+' survives.
    const raw = query.startsWith('d={') ? query.slice(2)
      : url.searchParams.getAll('d').length === 1 && !url.hash ? url.searchParams.get('d') : null;
    if (!raw) throw new Error(invalidCode);
    const chunk: unknown = JSON.parse(raw);
    if (validChunk(chunk)) return chunk;
  } catch { /* Keep parser details and scanned text out of the user-facing message. */ }
  throw new Error(invalidCode);
}

export function assembledReport(chunks: readonly Chunk[]): ScannedReport | null {
  if (!chunks.length || chunks.length !== chunks[0].total) return null;
  if (chunks.some(chunk => !validChunk(chunk) || chunk.uuid !== chunks[0].uuid ||
    chunk.total !== chunks[0].total)) return null;
  const sorted = chunks.slice().sort((a, b) => a.index - b.index);
  // Collection qrPayload.ts uses UTF-16 offsets (0, step, 2*step), not code numbers.
  // An older ordinal sequence (0, 1, 2) is safe too when it is complete and contiguous.
  const step = sorted[0].data.length;
  const ordinal = sorted.every((chunk, index) => chunk.index === index);
  const offset = sorted.every((chunk, index) => chunk.index === index * step &&
    (index === sorted.length - 1 ? chunk.data.length <= step : chunk.data.length === step));
  if (!ordinal && !offset) return null;

  let report: Partial<ScannedReport> | null;
  try { report = JSON.parse(sorted.map(chunk => chunk.data).join('')); }
  catch { throw new Error(invalidReport); }
  const positiveInt = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
  if (!report || typeof report !== 'object' || Array.isArray(report) || report.uuid !== sorted[0].uuid ||
      !positiveInt(report.teamNumber) || !positiveInt(report.matchNumber) ||
      typeof report.tournamentKey !== 'string' || !report.tournamentKey.trim() ||
      typeof report.scouterUuid !== 'string' || !report.scouterUuid.trim() ||
      !matchTypes.some(type => type === report.matchType)) throw new Error(invalidReport);
  return report as ScannedReport;
}

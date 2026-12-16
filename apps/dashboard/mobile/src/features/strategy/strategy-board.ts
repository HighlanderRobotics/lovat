export const phases = { auto: 'Auto', transition: 'Transition', inactive: 'Inactive', active: 'Active', endgame: 'Endgame' };
export type Phase = keyof typeof phases;
type StoredPhase = Phase | 'teleop';
export type Point = [number, number];
export type Stroke = { id: string; points: Point[]; width: number; color: string };
export type Marker = { team: number; x: number; y: number };
export type Board = { strokes: Stroke[]; markers: Marker[] };
export type Plan = {
  id: string; eventId: string; matchKey: string | null; label: string; private: boolean; participants: number[];
  notes: Record<string, string>; boards: Partial<Record<StoredPhase, Stroke[]>>;
  markers?: Partial<Record<StoredPhase, Marker[]>>; updatedAt: string;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
export function boardPoint(x: number, y: number, width: number, height: number): Point {
  return [clamp(x / Math.max(1, width)), clamp(y / Math.max(1, height))];
}

export function readBoard(plan: Plan | undefined, phase: Phase, red: number[], blue: number[]): Board {
  const legacy = phase === 'active' ? 'teleop' : phase;
  const markers = plan?.markers?.[phase] ?? plan?.markers?.[legacy] ?? [];
  return {
    strokes: plan?.boards[phase] ?? plan?.boards[legacy] ?? [],
    markers: [red, blue].flatMap((alliance, side) => alliance.map((team, station) =>
      markers.find(marker => marker.team === team) ?? { team, x: 0.25 + station * 0.25, y: side === 0 ? 0.8 : 0.2 })),
  };
}

export function applyBoard(plan: Plan, phase: Phase, board: Board, updatedAt = new Date().toISOString()): Plan {
  return {
    ...plan,
    boards: { ...plan.boards, [phase]: board.strokes },
    markers: { ...plan.markers, [phase]: board.markers.filter(marker => plan.participants.includes(marker.team)) },
    updatedAt,
  };
}

export function eraseBoardAt(strokes: Stroke[], point: Point, radius = 0.035) {
  return strokes.filter(stroke => !stroke.points.some((a, index) => {
    const b = stroke.points[index + 1] ?? a;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx ** 2 + dy ** 2 || 1));
    return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy) < radius;
  }));
}

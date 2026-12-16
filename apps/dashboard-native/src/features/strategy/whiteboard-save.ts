import { applyBoard, type Board, type Phase, type Plan } from './strategy-board.ts';

export type BoardScope = {
  origin: string; account: string; team: number; event: string; match: string; phase: Phase;
};
export type BoardDraft = { board: Board; commandId: string; baseRevision: string; updatedAt: string };
export type BoardCommand = { key: string; revision: string; plan: Plan };
export type BoardQueue = { latest?: BoardDraft; command?: BoardCommand; conflict?: boolean };

export function boardStorageKey(scope: BoardScope) {
  return 'lovat.dashboard.board-draft.v2:' + JSON.stringify([
    scope.origin, scope.account, scope.team, scope.event, scope.match, scope.phase,
  ]);
}

export function readBoardQueue(raw: string | null, scope: BoardScope): BoardQueue {
  if (raw == null) return {};
  const value = JSON.parse(raw) as BoardQueue | null;
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || (!value.latest && value.command)
    || (value.latest && (!value.latest.commandId || !value.latest.baseRevision ||
      !Array.isArray(value.latest.board?.strokes) || !Array.isArray(value.latest.board?.markers)))
    || (value.command && (!value.command.key || !value.command.revision || !value.command.plan?.id ||
      value.command.plan.eventId !== scope.event || value.command.plan.matchKey !== scope.match))) {
    throw new Error('This saved whiteboard draft could not be read.');
  }
  return value;
}

export function queueBoard(queue: BoardQueue, draft: BoardDraft): BoardQueue {
  return { ...queue, latest: draft };
}

export function prepareBoardSave(queue: BoardQueue, base: Plan, revision: string, phase: Phase): BoardQueue {
  if (queue.conflict || queue.command || !queue.latest) return queue;
  if (queue.latest.baseRevision !== revision) return { ...queue, conflict: true };
  const { board, commandId, updatedAt } = queue.latest;
  return { ...queue, command: { key: commandId, revision, plan: applyBoard(base, phase, board, updatedAt) } };
}

export function acknowledgeBoardSave(queue: BoardQueue, key: string, revision: string): BoardQueue {
  if (queue.command?.key !== key || !queue.latest) return queue;
  if (queue.latest.commandId === key) return {};
  // Only this never-sent successor may use the revision the server just acknowledged.
  return { latest: { ...queue.latest, baseRevision: revision } };
}

export function rejectBoardSave(queue: BoardQueue, key: string): BoardQueue {
  return queue.command?.key === key ? { ...queue, conflict: true } : queue;
}


export function migrateWhiteboardDraft(raw: string, currentRevision: string, scope: BoardScope, newKey: () => string): BoardQueue {
  if (!currentRevision || currentRevision === 'new') return {};
  try {
    const prior = JSON.parse(raw) as BoardDraft | null;
    if (prior?.baseRevision !== currentRevision) return {};
    const next = readBoardQueue(JSON.stringify({ latest: { ...prior, commandId: newKey() } }), scope);
    // The old storage format cannot prove which exact body was sent. Never reuse its command key.
    return next;
  } catch {
    return {};
  }
}

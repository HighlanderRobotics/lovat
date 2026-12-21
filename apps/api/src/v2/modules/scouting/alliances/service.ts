import {
  receipt,
  transaction,
  type Database,
  type Transaction,
} from "../../../platform/database.js";
import { applyAllianceAction, type AllianceAction } from "./actions.js";
import { allianceScope } from "./scope.js";
import { allianceState } from "./state.js";

export function scoutingAlliance(
  db: Database,
  eventId: string,
  teamNumber: number,
  authorize: (tx: Transaction) => Promise<void>,
  command?: {
    action: AllianceAction;
    receipt: {
      principalId: string;
      workspaceId: string;
      operationId: string;
      key: string;
    };
  },
) {
  return transaction(db, async (tx) => {
    await authorize(tx);
    let scope = await allianceScope(tx, eventId, teamNumber, !!command);
    let replayed = false;
    if (command) {
      const entry = await receipt(tx, command.receipt, {
        tournamentKey: scope.tournamentKey,
        ...command.action,
      });
      replayed = !!entry.previous;
      if (!replayed) {
        await applyAllianceAction(tx, scope, command.action);
        // Re-derive permissions and membership after mutation; never return a saved snapshot.
        scope = await allianceScope(tx, scope.tournamentKey, teamNumber, true);
        await entry.save({ applied: true });
      }
    }
    return { data: await allianceState(tx, scope), replayed };
  });
}

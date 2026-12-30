import type { ScoutReportMeta } from "../models/ScoutReportMeta";
import { post, useUrlPrefix } from "./lovatAPI";
import { sendReportLifecycle } from "./collectionRequests";
import { useTeamStore } from "../storage/userStores";
import { queueReportRequest } from "./reportQueue";
export { queueReportRequest } from "./reportQueue";

export const reportPost = (meta: ScoutReportMeta) => {
  const team = useTeamStore.getState();
  const origin = useUrlPrefix.getState().getUrlPrefix();

  if (meta.collection && meta.collection.sourceTeamNumber !== team.number) {
    throw new Error("Switch to the report's original team before uploading.");
  }

  // Capture ownership before a request starts; queued reports may belong to a
  // different scout than the one currently selected on this device.
  const headers = {
    "X-Team-Code": team.code,
    "X-Scouter-UUID": meta.scouterUUID,
  };

  return (path: string, body: unknown) => post(path, body, headers, origin);
};

export const syncReportLifecycle = async (
  uuid: string,
  meta: ScoutReportMeta,
  startTime?: number,
) => {
  const request = reportPost(meta);
  return queueReportRequest(uuid, () =>
    sendReportLifecycle(request, uuid, meta, startTime),
  );
};

/** Lead-only review annotations over submitted REBUILT report data.
 * They are evidence, not a replacement report or an analysis input. */
export type ReportReviewField =
  | "notes"
  | "robotIssue"
  | "autoClimb"
  | "endgameClimb"
  | "eventTime"
  | "eventQuantity"
  | "disposition";
export type ReportReviewValue = string | number | null;
type Context = { reason: string; evidence?: string };
export type ReportReviewInput = Context &
  (
    | { field: "notes"; value: string }
    | { field: "robotIssue"; value: string | null }
    | { field: "autoClimb"; value: "NOT_ATTEMPTED" | "FAILED" | "SUCCEEDED" }
    | {
        field: "endgameClimb";
        value: "NOT_ATTEMPTED" | "FAILED" | "L1" | "L2" | "L3";
      }
    | { field: "eventTime" | "eventQuantity"; eventId: string; value: number }
    | { field: "disposition"; value: "reviewed_as_captured" | "needs_rescout" }
  );
export type ReportReviewEntry = {
  revision: string;
  field: ReportReviewField;
  eventId?: string;
  eventAction?: string;
  originalValue: ReportReviewValue;
  value: ReportReviewValue;
  reason: string;
  evidence: string;
  reviewer: string;
  reviewedAt: string;
};
export type ReportReviewEvent = {
  id: string;
  action: string;
  position: string;
  timeSeconds: number;
  quantity: number | null;
};
export type ReportReviewSnapshot = {
  reportId: string;
  revision: string;
  sourceTeam: number;
  observedAt: string;
  submittedAt: string | null;
  reliability: string;
  flagCount: number;
  raw: {
    notes: string;
    robotIssue: string | null;
    autoClimb: string;
    endgameClimb: string;
  };
  events: ReportReviewEvent[];
  eventsOmitted: boolean;
  history: ReportReviewEntry[];
  nextSkip: number | null;
};
export type ReportReviewSaveResult = {
  revision: string;
  entry: ReportReviewEntry;
};

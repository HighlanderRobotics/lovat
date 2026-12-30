import { analyzeGameReports } from "@lovat/analysis";
import {
  prepareFacts,
  type Facts,
  type ReportInput,
} from "@lovat/analysis/2026";
import type { MetricRegistry } from "@lovat/analysis";
import type { AnalysisRequest } from "@lovat/api";
// Compatibility entrypoint; new game modules use the generic engine directly.
export function analyzeReports(
  reports: readonly ReportInput[],
  request: AnalysisRequest,
  registry: MetricRegistry<Facts>,
) {
  return analyzeGameReports(reports, request, registry, prepareFacts);
}

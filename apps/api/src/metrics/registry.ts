import type { Facts } from "@lovat/analysis/2026";
import {
  MetricRegistry as GenericRegistry,
  defineMetricFor,
  defineDerivedMetricFor,
} from "@lovat/analysis";
export { mean, recencyWeightedMean } from "@lovat/analysis";
export type MetricDefinition =
  import("@lovat/analysis").MetricDefinition<Facts>;
export class MetricRegistry extends GenericRegistry<Facts> {}
export const defineMetric = defineMetricFor<Facts>();
export const defineDerivedMetric = defineDerivedMetricFor<Facts>();

import { weightFields } from './picklist-model';

export const picklistMetricLabel = (key: string) => weightFields[key as keyof typeof weightFields] ?? key;
export const formatPicklistScore = (value?: number | null) => value != null && Number.isFinite(value)
  ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';

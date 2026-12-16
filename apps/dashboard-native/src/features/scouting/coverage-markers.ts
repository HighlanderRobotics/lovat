export function stationCoverage(scouters: readonly { name: string; scouted: boolean }[], externalReports = 0) {
  const reportCount = Number.isFinite(externalReports) ? Math.max(0, Math.floor(externalReports)) : 0;
  const status = scouters.map(scout => scout.name + ': ' + (scout.scouted ? 'submitted' : 'not submitted'));
  const shown: string[] = scouters.slice(0, scouters.length > 2 ? 1 : 2).map(scout => scout.scouted ? '⊙' : '⊖');
  if (!shown.length) shown.push('◌');
  if (scouters.length > 2) shown.push('+' + (scouters.length - 1));
  const label = [
    status.length ? status.join(', ') : 'Unassigned',
    reportCount ? reportCount + (reportCount === 1 ? ' external report' : ' external reports') : '',
  ].filter(Boolean).join('. ');
  return { shown, label, reportCount };
}

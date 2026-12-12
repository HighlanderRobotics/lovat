import type { CSSProperties } from 'react';
import { colors, Icon, TeamLogo } from '../components/ui';
import type { DesktopPicklistProps } from './DesktopPicklistTable';
import { weightFields } from './picklist-model';

const cell: CSSProperties = {
  padding: '10px 14px', textAlign: 'right', whiteSpace: 'nowrap', borderBottom: '1px solid ' + colors.border,
  fontVariantNumeric: 'tabular-nums',
};
const pinned: CSSProperties = { position: 'sticky', backgroundColor: colors.panel, zIndex: 1 };
const rankWidth = 60;
const rankCell: CSSProperties = { ...cell, ...pinned, left: 0, width: rankWidth, minWidth: rankWidth, boxSizing: 'border-box' };
const teamCell: CSSProperties = { ...cell, ...pinned, left: rankWidth, textAlign: 'left', width: 205, boxShadow: '1px 0 ' + colors.border };
const formatScore = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';

export const DesktopPicklistTable = Object.assign(function DesktopPicklistTable({
  visible, ordered, roster, scores, flags, openTeam,
}: DesktopPicklistProps) {
  const metricKeys = new Set(Array.from(scores.values()).flatMap(score => score.breakdown?.map(entry => entry.type) ?? []));
  const tagKeys = new Set(Array.from(scores.values()).flatMap(score => score.flags?.map(entry => entry.type) ?? []));
  const metrics = Object.entries(weightFields).filter(([key]) => metricKeys.has(key));
  const flagKeys = Object.keys(flags).filter(key => tagKeys.has(key));
  const positions = new Map(ordered.map((number, index) => [number, index + 1]));
  if (!visible.length) return null;
  return <div role="region" aria-label="Picklist comparison" tabIndex={0}
    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', overflowX: 'auto',
      border: '1px solid ' + colors.border, borderRadius: 12, backgroundColor: colors.panel }}>
    <table aria-label="Picklist rankings" style={{ width: '100%', minWidth: 424, borderSpacing: 0,
      color: colors.text, fontFamily: 'inherit', fontSize: 14 }}>
      <thead style={{ color: colors.secondary }}>
        <tr>
          <th scope="col" style={rankCell}>Rank</th>
          <th scope="col" style={teamCell}>Team</th>
          <th scope="col" style={cell}>Weighted score</th>
          {metrics.map(([metric, label]) => <th scope="col" key={metric} style={cell}>{label}<br /><small>Contribution</small></th>)}
          {flagKeys.map(flag => <th scope="col" key={flag} style={cell}>{flags[flag]}<br /><small>Metric tag</small></th>)}
        </tr>
      </thead>
      <tbody>{visible.map(number => {
        const team = roster.get(number) ?? { number, name: '' };
        const score = scores.get(number);
        return <tr key={number}>
          <td style={rankCell}>{positions.get(number)}</td>
          <th scope="row" style={teamCell}>
            <button type="button" onClick={() => openTeam(number)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: 177, cursor: 'pointer',
                color: 'inherit', font: 'inherit', padding: 0, border: 0, background: 'transparent', textAlign: 'left' }}>
              <TeamLogo team={team} />
              <span style={{ flex: 1, minWidth: 0 }}><strong>{number}</strong>
                {team.name && <small style={{ display: 'block', color: colors.secondary, overflow: 'hidden', textOverflow: 'ellipsis' }}>{team.name}</small>}
              </span>
              <Icon name="Chevron" color={colors.secondary} />
            </button>
          </th>
          <td style={{ ...cell, fontWeight: 700 }}>{formatScore(score?.result)}</td>
          {metrics.map(([metric]) => <td key={metric} style={cell}>{formatScore(score?.breakdown?.find(entry => entry.type === metric)?.result)}</td>)}
          {flagKeys.map(flag => {
            const value = score?.flags?.find(entry => entry.type === flag)?.result;
            const label = formatScore(value);
            return <td key={flag} style={cell}>{flag === 'rank' && label !== '—' ? '#' + label : label}</td>;
          })}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}, { available: true });

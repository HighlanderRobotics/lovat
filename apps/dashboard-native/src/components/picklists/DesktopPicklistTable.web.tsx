import { useRef, type CSSProperties } from 'react';
import { colors, Icon, TeamLogo } from '../ui';
import type { DesktopPicklistProps } from './DesktopPicklistTable';
import { weightFields } from '../../features/picklists/picklist-model';

const cell: CSSProperties = {
  padding: '10px 14px', textAlign: 'right', whiteSpace: 'nowrap', borderBottom: '1px solid ' + colors.border,
  fontVariantNumeric: 'tabular-nums',
};
const pinned: CSSProperties = { position: 'sticky', backgroundColor: colors.panel, zIndex: 1 };
const rankWidth = 60;
const teamWidth = 205;
const metricWidth = 150;
const moveWidth = 174;
const metricHeading: CSSProperties = { ...cell, width: metricWidth, boxSizing: 'border-box', whiteSpace: 'normal' };
const rankCell: CSSProperties = { ...cell, ...pinned, left: 0, width: rankWidth, minWidth: rankWidth, boxSizing: 'border-box' };
const teamCell: CSSProperties = { ...cell, ...pinned, left: rankWidth, textAlign: 'left', width: teamWidth, boxSizing: 'border-box', boxShadow: '1px 0 ' + colors.border };
const iconControl: CSSProperties = {
  border: '1px solid ' + colors.border, borderRadius: 6, background: colors.panel, color: colors.text,
  width: 32, height: 32, display: 'inline-grid', placeItems: 'center', font: 'inherit', fontSize: 18, cursor: 'pointer',
};
const controlStyle = (disabled: boolean): CSSProperties => disabled
  ? { ...iconControl, opacity: 0.4, cursor: 'default' } : iconControl;
const formatScore = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';

export const DesktopPicklistTable = Object.assign(function DesktopPicklistTable({
  visible, ordered, roster, scores, flags, openTeam, manual, edit,
}: DesktopPicklistProps) {
  const dragged = useRef<number | null>(null);
  const metricKeys = new Set(Array.from(scores.values()).flatMap(score => score.breakdown?.map(entry => entry.type) ?? []));
  const tagKeys = new Set(Array.from(scores.values()).flatMap(score => score.flags?.map(entry => entry.type) ?? []));
  const metrics = Object.entries(weightFields).filter(([key]) => metricKeys.has(key));
  const flagKeys = Object.keys(flags).filter(key => tagKeys.has(key));
  const minimumWidth = rankWidth + teamWidth + 130 + (metrics.length + flagKeys.length) * metricWidth + (edit ? moveWidth : 0);
  const positions = new Map(ordered.map((number, index) => [number, index + 1]));
  if (!visible.length) return null;
  return <div role="region" aria-label="Picklist comparison" tabIndex={0}
    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', overflowX: 'auto',
      border: '1px solid ' + colors.border, borderRadius: 12, backgroundColor: colors.panel }}>
    <table aria-label="Picklist rankings" style={{ width: '100%', minWidth: minimumWidth, borderSpacing: 0, tableLayout: 'fixed',
      color: colors.text, fontFamily: 'inherit', fontSize: 14 }}>
      <thead style={{ color: colors.secondary }}>
        <tr>
          <th scope="col" style={rankCell}>Rank</th>
          <th scope="col" style={teamCell}>Team</th>
          <th scope="col" style={cell}>{manual ? 'Score' : 'Weighted score'}</th>
          {metrics.map(([metric, label]) => <th scope="col" key={metric} style={metricHeading}>{label}<br /><small>Contribution</small></th>)}
          {flagKeys.map(flag => <th scope="col" key={flag} style={metricHeading}>{flags[flag]}<br /><small>Metric tag</small></th>)}
          {edit && <th scope="col" style={{ ...cell, width: moveWidth, boxSizing: 'border-box' }}>Move</th>}
        </tr>
      </thead>
      <tbody>{visible.map(number => {
        const team = roster.get(number) ?? { number, name: '' };
        const score = scores.get(number);
        const rank = positions.get(number)!;
        const up = ordered[rank - 2];
        const down = ordered[rank];
        function move(target: number | undefined) {
          if (target !== undefined) edit?.move?.(number, target);
        }
        return <tr key={number}
          onKeyDown={event => {
            if (!edit?.move || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            move(event.key === 'ArrowUp' ? up : down);
          }}
          onDragOver={event => {
            if (edit?.move && dragged.current !== null && dragged.current !== number) {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
            }
          }}
          onDrop={event => {
            const source = dragged.current;
            dragged.current = null;
            if (!edit?.move || source === null || source === number) return;
            event.preventDefault();
            edit.move(source, number);
          }}>
          <td style={rankCell}>{rank}</td>
          <th scope="row" style={teamCell}>
            <button type="button" aria-label={[number, team.name].filter(Boolean).join(' ')} onClick={() => openTeam(number)}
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
          {edit && <td style={cell}><div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
            {edit.move && <span draggable aria-hidden="true" title={'Drag team ' + number + ' to reorder'}
              style={{ ...iconControl, cursor: 'grab' }} onDragStart={event => {
                dragged.current = number;
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('application/x-lovat-picklist-reorder', '1');
              }} onDragEnd={() => { dragged.current = null; }}>⠿</span>}
            <button type="button" aria-label={'Move ' + number + ' up'} disabled={!edit.move || up === undefined}
              style={controlStyle(!edit.move || up === undefined)} onClick={() => move(up)}>↑</button>
            <button type="button" aria-label={'Move ' + number + ' down'} disabled={!edit.move || down === undefined}
              style={controlStyle(!edit.move || down === undefined)} onClick={() => move(down)}>↓</button>
            <button type="button" aria-label={'Remove team ' + number} disabled={!edit.remove}
              style={controlStyle(!edit.remove)} onClick={() => edit.remove?.(number)}>×</button>
          </div></td>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}, { available: true });

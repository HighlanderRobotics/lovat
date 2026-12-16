import { useState } from 'react';
import { Message, Row, Search } from '../ui';
import type { Match } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';
import type { Form, Response } from '../../features/forms/form-model';

function responseMatch(response: Response, matches: Match[]) {
  return matches.find(match => match.key === response.match || match.label === response.match);
}

function responseTitle(response: Response, matches: Match[]) {
  const match = responseMatch(response, matches);
  const matchLabel = (match?.key ?? response.match)?.split('_')[1]?.toUpperCase() ?? response.match;
  if (response.alliance) {
    const alliance = response.alliance === 'red' ? 'Red' : 'Blue';
    const lineup = match?.[response.alliance].map(team => team.number).join(', ');
    return alliance + (lineup ? ' (' + lineup + ')' : '') + (matchLabel ? ' in ' + matchLabel : '');
  }
  if (response.team != null) {
    const index = match ? [...match.red, ...match.blue].findIndex(item => item.number === response.team) : -1;
    const station = index >= 0 ? ' (' + (index < 3 ? 'R' : 'B') + (index % 3 + 1) + ')' : '';
    return response.team + station + (matchLabel ? ' in ' + matchLabel : '');
  }
  return 'Response';
}

function uploadTime(dateString: string) {
  const date = new Date(dateString);
  if (!Number.isFinite(date.getTime())) return undefined;
  return date.toLocaleString(undefined, { month: 'numeric', day: 'numeric', year: '2-digit', hour: 'numeric', minute: '2-digit' });
}

export function ResponseList({ form }: { form: Form }) {
  const { matches, go } = useDashboard();
  const [query, setQuery] = useState('');
  const rows = form.responses.filter(response => !response.voided).map(response => ({ response, title: responseTitle(response, matches) }))
    .filter(row => (row.title + ' ' + row.response.scouter).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <Search placeholder="Search responses" value={query} onChange={setQuery} />
    {!rows.length && <Message empty={query.trim() ? 'No matching responses' : 'No responses yet'} />}
    {rows.map(({ response, title }) => {
      const posted = uploadTime(response.receivedAt);
      return <Row key={response.id} title={title} subtitle={[response.scouter, posted && 'Uploaded ' + posted].filter(Boolean).join(' · ')}
        onPress={() => go({ name: 'form-response', form: form.id, response: response.id })} />;
    })}
  </>;
}

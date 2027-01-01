/** A legacy canonical match key establishes its event, but old pit responses
 * with no captured event remain unknown. Short labels never establish scope. */
export function formResponseInEvent(
  response: { tournamentKey?: string; match?: string | null },
  event: string | undefined,
): boolean {
  if (!event) return false;
  if (response.tournamentKey !== undefined && response.tournamentKey !== event)
    return false;
  if (response.match) {
    const prefix = event + "_";
    return (
      response.match.startsWith(prefix) &&
      /^(qm|em)[1-9]\d*$/.test(response.match.slice(prefix.length))
    );
  }
  return response.tournamentKey === event;
}

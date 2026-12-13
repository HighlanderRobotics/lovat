-- Legacy snapshots only. Pipe the resulting anonymous JSON lines to audit-reports.mjs.
-- No UUIDs, personal notes, report text or timestamps leave PostgreSQL.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
COPY (
  WITH features AS (
    SELECT "scoutReportUuid" AS id,
      min(time) AS earliest, max(time) AS latest,
      count(*) AS taps,
      count(*) FILTER (WHERE time > 0) AS activity,
      sum(points) AS points,
      sum(coalesce((to_jsonb(e)->>'quantity')::int, points))
        FILTER (WHERE action::text='STOP_SCORING') AS scored
    FROM "Event" e GROUP BY 1
  ), reports AS (
    SELECT t."tournamentKey" AS event, t."matchNumber" AS qm, t."matchType" AS kind,
      t."teamNumber" AS team,
      dense_rank() OVER (ORDER BY t.key) AS slot,
      dense_rank() OVER (PARTITION BY t.key ORDER BY s."sourceTeamNumber") AS source,
      f.earliest, f.latest, coalesce(f.taps,0) AS taps, coalesce(f.activity,0) AS activity,
      coalesce(f.points,0) AS points, coalesce(f.scored,0) AS scored,
      CASE WHEN t."tournamentKey" LIKE '2026%' THEN
        CASE to_jsonb(r)->>'autoClimb' WHEN 'SUCCEEDED' THEN 15 ELSE 0 END +
        CASE to_jsonb(r)->>'endgameClimb' WHEN 'L1' THEN 10 WHEN 'L2' THEN 20 WHEN 'L3' THEN 30 ELSE 0 END
      ELSE 0 END AS bonus
    FROM "ScoutReport" r
    LEFT JOIN "TeamMatchData" t ON t.key=r."teamMatchKey"
    LEFT JOIN "Scouter" s ON s.uuid=r."scouterUuid"
    LEFT JOIN features f ON f.id=r.uuid
  )
  SELECT row_to_json(reports) FROM reports ORDER BY event,kind,qm,team,slot,source
) TO STDOUT;
COMMIT;

-- Give the Worker a durable publication record for each existing observation
-- scope, including data imported before the writer triggers were installed.
SELECT lovat_record_metric_subjects(ARRAY(
  SELECT 0
  UNION
  SELECT slot."teamNumber"
  FROM "TeamMatchData" slot
  WHERE EXISTS (
    SELECT 1 FROM "ScoutReport" legacy
    WHERE legacy."teamMatchKey" = slot.key AND NOT legacy.training
  ) OR EXISTS (
    SELECT 1 FROM "GameReport" report
    WHERE report."teamMatchKey" = slot.key AND NOT report.training
  )
));

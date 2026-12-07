BEGIN;

-- Record the revision in the writer's transaction, including legacy and bulk
-- writers. Statement triggers coalesce every changed subject in a statement.
CREATE FUNCTION lovat_record_metric_subjects(subjects integer[])
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  recorded integer[] := COALESCE(NULLIF(current_setting('lovat.metric_subjects', true), ''), '{}')::integer[];
  pending integer[];
BEGIN
  SELECT ARRAY(SELECT DISTINCT subject FROM unnest(subjects) AS subject
    WHERE subject IS NOT NULL AND NOT subject = ANY(recorded)) INTO pending;
  IF cardinality(pending) = 0 THEN RETURN; END IF;
  PERFORM set_config('lovat.metric_subjects', (recorded || pending)::text, true);

  WITH changed AS (
    INSERT INTO "AnalysisRevision" ("teamNumber", revision, "updatedAt")
    SELECT subject, 1, CURRENT_TIMESTAMP FROM unnest(pending) AS subject
    ORDER BY subject
    ON CONFLICT ("teamNumber") DO UPDATE
      SET revision = "AnalysisRevision".revision + 1, "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "teamNumber", revision
  )
  INSERT INTO "ApiOutbox" (id, "dedupeKey", kind, payload)
  SELECT gen_random_uuid()::text,
         'analysis:' || "teamNumber" || ':' || revision,
         'cache.revision',
         jsonb_build_object('kind', 'cache.revision', 'teamNumber', "teamNumber", 'revision', revision::text)
  FROM changed;
END;
$$;

CREATE FUNCTION lovat_metric_subjects_changed()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  source text;
  subjects integer[];
BEGIN
  source := CASE TG_OP
    WHEN 'INSERT' THEN 'SELECT * FROM metric_new'
    WHEN 'DELETE' THEN 'SELECT * FROM metric_old'
    ELSE 'SELECT * FROM metric_old UNION ALL SELECT * FROM metric_new'
  END;

  -- A deleted parent row may already be gone when a cascade runs. The
  -- parent's own transition table invalidates those subjects separately.
  CASE TG_TABLE_NAME
    WHEN 'ScoutReport', 'GameReport' THEN
      EXECUTE 'SELECT ARRAY(SELECT DISTINCT slot."teamNumber" FROM (' || source ||
              ') changed_row JOIN "TeamMatchData" slot ON slot.key = changed_row."teamMatchKey" WHERE NOT changed_row.training)' INTO subjects;
    WHEN 'Event' THEN
      EXECUTE 'SELECT ARRAY(SELECT DISTINCT slot."teamNumber" FROM (' || source ||
              ') changed_row JOIN "ScoutReport" report ON report.uuid = changed_row."scoutReportUuid" ' ||
              'JOIN "TeamMatchData" slot ON slot.key = report."teamMatchKey" WHERE NOT report.training)' INTO subjects;
    WHEN 'TeamMatchData' THEN
      IF TG_OP = 'UPDATE' THEN
        SELECT ARRAY(
          SELECT DISTINCT subject FROM (
            SELECT old_row."teamNumber" AS subject FROM metric_old old_row
            LEFT JOIN metric_new new_row USING (key)
            WHERE new_row.key IS NULL OR
              ROW(old_row."teamNumber", old_row."tournamentKey", old_row."matchType")
                IS DISTINCT FROM ROW(new_row."teamNumber", new_row."tournamentKey", new_row."matchType")
            UNION
            SELECT new_row."teamNumber" FROM metric_new new_row
            LEFT JOIN metric_old old_row USING (key)
            WHERE old_row.key IS NULL OR
              ROW(old_row."teamNumber", old_row."tournamentKey", old_row."matchType")
                IS DISTINCT FROM ROW(new_row."teamNumber", new_row."tournamentKey", new_row."matchType")
          ) changed
        ) INTO subjects;
      ELSIF TG_OP = 'DELETE' THEN
        SELECT ARRAY(SELECT DISTINCT "teamNumber" FROM metric_old) INTO subjects;
      END IF;
    WHEN 'Scouter' THEN
      IF TG_OP = 'UPDATE' AND EXISTS (
        SELECT 1 FROM metric_old old_row JOIN metric_new new_row USING (uuid)
        WHERE old_row."sourceTeamNumber" IS DISTINCT FROM new_row."sourceTeamNumber"
      ) THEN
        subjects := ARRAY[0];
      END IF;
    WHEN 'Tournament' THEN
      IF TG_OP = 'UPDATE' THEN
        IF EXISTS (
          SELECT 1 FROM metric_old old_row FULL JOIN metric_new new_row USING (key)
          WHERE ROW(old_row.key, old_row.date, old_row."seasonYear")
                IS DISTINCT FROM ROW(new_row.key, new_row.date, new_row."seasonYear")
        ) THEN
          subjects := ARRAY[0];
        END IF;
      ELSIF TG_OP = 'INSERT' THEN
        IF EXISTS (SELECT 1 FROM metric_new) THEN subjects := ARRAY[0]; END IF;
      ELSIF EXISTS (SELECT 1 FROM metric_old) THEN
        subjects := ARRAY[0];
      END IF;
  END CASE;

  IF cardinality(subjects) > 0 THEN
    PERFORM lovat_record_metric_subjects(subjects);
  END IF;
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['ScoutReport','GameReport','Event','TeamMatchData','Tournament'] LOOP
    EXECUTE format('CREATE TRIGGER lovat_metric_insert AFTER INSERT ON %I REFERENCING NEW TABLE AS metric_new FOR EACH STATEMENT EXECUTE FUNCTION lovat_metric_subjects_changed()', tab);
    EXECUTE format('CREATE TRIGGER lovat_metric_update AFTER UPDATE ON %I REFERENCING OLD TABLE AS metric_old NEW TABLE AS metric_new FOR EACH STATEMENT EXECUTE FUNCTION lovat_metric_subjects_changed()', tab);
    EXECUTE format('CREATE TRIGGER lovat_metric_delete AFTER DELETE ON %I REFERENCING OLD TABLE AS metric_old FOR EACH STATEMENT EXECUTE FUNCTION lovat_metric_subjects_changed()', tab);
  END LOOP;
END;
$$;

CREATE TRIGGER lovat_metric_update AFTER UPDATE ON "Scouter"
REFERENCING OLD TABLE AS metric_old NEW TABLE AS metric_new
FOR EACH STATEMENT EXECUTE FUNCTION lovat_metric_subjects_changed();

CREATE FUNCTION lovat_metric_storage_truncated()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM lovat_record_metric_subjects(ARRAY[0]);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['ScoutReport','GameReport','Event','TeamMatchData','Scouter','Tournament'] LOOP
    EXECUTE format('CREATE TRIGGER lovat_metric_truncate AFTER TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION lovat_metric_storage_truncated()', tab);
  END LOOP;
END;
$$;

COMMIT;

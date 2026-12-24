-- Recover orphaned/duplicate in-flight records before enforcing one active run per job.
WITH active_runs AS (
  SELECT id,
         started_at,
         row_number() OVER (
           PARTITION BY automation_key
           ORDER BY started_at DESC, id DESC
         ) AS active_rank
  FROM app.automation_runs
  WHERE status='running'
)
UPDATE app.automation_runs AS run
SET status='failed',
    completed_at=now(),
    error=CASE
      WHEN active_runs.active_rank > 1
        THEN 'Recovered duplicate overlapping execution during cron lock rollout.'
      ELSE 'Recovered stale execution after 2 hours without completion.'
    END
FROM active_runs
WHERE run.id=active_runs.id
  AND (
    active_runs.active_rank > 1
    OR active_runs.started_at < now() - interval '2 hours'
  );

CREATE UNIQUE INDEX IF NOT EXISTS automation_runs_one_active_per_key_idx
  ON app.automation_runs(automation_key)
  WHERE status='running';

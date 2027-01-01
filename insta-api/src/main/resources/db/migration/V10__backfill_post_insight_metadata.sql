UPDATE post_insights AS pi
SET pillar = CASE
        WHEN pi.pillar IS NULL OR BTRIM(pi.pillar) = '' THEN j.pillar
        ELSE pi.pillar
    END,
    tone = CASE
        WHEN pi.tone IS NULL OR BTRIM(pi.tone) = '' THEN j.tone
        ELSE pi.tone
    END
FROM jobs AS j
WHERE pi.job_id = j.id
  AND (
    pi.pillar IS NULL OR BTRIM(pi.pillar) = ''
    OR pi.tone IS NULL OR BTRIM(pi.tone) = ''
  );

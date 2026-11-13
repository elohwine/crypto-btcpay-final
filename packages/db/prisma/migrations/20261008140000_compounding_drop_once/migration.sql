-- A second sweep credited the same sessions again. Keep the earliest
-- ledger row for each session, take the extra amount back out of spot,
-- and refuse another row with the same session id.

DELETE FROM "Notification" AS n
USING (
  SELECT "userId", "createdAt"
  FROM (
    SELECT "userId", "createdAt",
           ROW_NUMBER() OVER (PARTITION BY "refId" ORDER BY "createdAt" ASC, id ASC) AS rn
    FROM "LedgerEntry"
    WHERE "refType" = 'compounding_drop' AND "refId" IS NOT NULL
  ) ranked
  WHERE rn > 1
) AS dup
WHERE n."userId" = dup."userId"
  AND n.title = 'Earnings added'
  AND n."createdAt" BETWEEN dup."createdAt" - INTERVAL '5 seconds' AND dup."createdAt" + INTERVAL '5 seconds';

WITH ranked AS (
  SELECT "userId", "deltaMinor",
         ROW_NUMBER() OVER (PARTITION BY "refId" ORDER BY "createdAt" ASC, id ASC) AS rn
  FROM "LedgerEntry"
  WHERE "refType" = 'compounding_drop' AND "refId" IS NOT NULL
),
dups AS (
  SELECT "userId", SUM("deltaMinor")::numeric AS extra_minor
  FROM ranked
  WHERE rn > 1
  GROUP BY "userId"
)
UPDATE "SpotBalance" AS s
SET available = GREATEST(0, s.available - (dups.extra_minor / 100000000))
FROM dups
WHERE s."userId" = dups."userId"
  AND s.currency = 'USDT';

DELETE FROM "LedgerEntry"
WHERE id IN (
  SELECT id FROM (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY "refId" ORDER BY "createdAt" ASC, id ASC) AS rn
    FROM "LedgerEntry"
    WHERE "refType" = 'compounding_drop' AND "refId" IS NOT NULL
  ) ranked
  WHERE rn > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS "LedgerEntry_compounding_drop_ref_uidx"
ON "LedgerEntry" ("refType", "refId")
WHERE "refType" = 'compounding_drop' AND "refId" IS NOT NULL;

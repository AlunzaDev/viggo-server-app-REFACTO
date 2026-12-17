ALTER TABLE "permission_profiles" ADD COLUMN "module_levels" JSONB NOT NULL DEFAULT '{}';

UPDATE "permission_profiles" AS p
SET "module_levels" = (
  SELECT jsonb_object_agg(m::text, 'full')
  FROM unnest(p."modules") AS m
)
WHERE cardinality(p."modules") > 0;

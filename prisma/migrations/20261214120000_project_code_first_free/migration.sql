-- Project codes reuse the first free value instead of a sequence that never comes back.
CREATE FUNCTION "next_free_project_code"() RETURNS VARCHAR(4)
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  free_code INTEGER;
BEGIN
  -- Serializes automatic codes so two inserts at once never pick the same value.
  PERFORM pg_advisory_xact_lock(hashtext('proyectos.codigo_proyecto'));

  SELECT candidate INTO free_code
  FROM generate_series(1, 9999) AS candidate
  WHERE NOT EXISTS (
    SELECT 1 FROM "proyectos" WHERE "codigo_proyecto" = lpad(candidate::text, 4, '0')
  )
  ORDER BY candidate
  LIMIT 1;

  IF free_code IS NULL THEN
    RAISE EXCEPTION 'project_code_exhausted';
  END IF;

  RETURN lpad(free_code::text, 4, '0');
END;
$$;

ALTER TABLE "proyectos" ALTER COLUMN "codigo_proyecto" SET DEFAULT "next_free_project_code"();

DROP SEQUENCE "proyecto_codigo_seq";

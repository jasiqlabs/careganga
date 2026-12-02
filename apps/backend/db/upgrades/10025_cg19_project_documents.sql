-- CG05: allow private project documents (PDF) and media (images/MP4) under the existing CG19 project file owner.
-- Public project cover eligibility still requires verified image MIME only.
DO $cg05$
DECLARE original_sql text;
BEGIN
 SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO original_sql
 FROM pg_constraint WHERE conrelid='cg19_upload_intent'::regclass AND conname='cg19_intent_source_classification' AND contype='c';
 IF original_sql IS NULL THEN RAISE EXCEPTION 'Original CG19 constraint missing: cg19_intent_source_classification'; END IF;
 EXECUTE 'ALTER TABLE cg19_upload_intent DROP CONSTRAINT cg19_intent_source_classification';
 EXECUTE format(
  'ALTER TABLE cg19_upload_intent ADD CONSTRAINT cg19_intent_source_classification CHECK (((%s) OR (owner_kind=''CG05_PROJECT'' AND classification=''PROJECT_DOCUMENT'' AND mime IN(''image/jpeg'',''image/png'',''image/webp'',''application/pdf'',''video/mp4''))) IS TRUE)',
  original_sql
 );
END; $cg05$;

ALTER TABLE cg19_stored_file DROP CONSTRAINT IF EXISTS cg19_project_file_disjoint;
ALTER TABLE cg19_stored_file ADD CONSTRAINT cg19_project_file_disjoint CHECK(
 (owner_kind='CG05_PROJECT' AND project_id IS NOT NULL AND original_mime IN('image/jpeg','image/png','image/webp','application/pdf','video/mp4'))
 OR (owner_kind<>'CG05_PROJECT' AND project_id IS NULL));

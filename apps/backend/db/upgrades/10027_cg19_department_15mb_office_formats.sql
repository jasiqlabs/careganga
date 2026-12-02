-- Allow client-reference compliance document formats and 15 MB size cap for
-- CG02 department and department-draft evidence without relaxing other owners.
ALTER TABLE cg19_upload_intent DROP CONSTRAINT cg19_upload_intent_mime_check;
ALTER TABLE cg19_upload_intent ADD CONSTRAINT cg19_upload_intent_mime_check CHECK (
  mime IN ('application/pdf','image/jpeg','image/png','image/webp')
  OR (owner_kind IN ('CG02_DEPARTMENT','CG02_DEPARTMENT_DRAFT') AND mime IN (
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain'
  ))
);
ALTER TABLE cg19_upload_intent DROP CONSTRAINT cg19_upload_intent_size_bytes_check;
ALTER TABLE cg19_upload_intent ADD CONSTRAINT cg19_upload_intent_size_bytes_check CHECK (
  size_bytes >= 1 AND (
    (owner_kind IN ('CG02_DEPARTMENT','CG02_DEPARTMENT_DRAFT') AND size_bytes <= 15728640)
    OR size_bytes <= 10485760
  )
);
ALTER TABLE cg19_stored_file DROP CONSTRAINT cg19_stored_file_original_mime_check;
ALTER TABLE cg19_stored_file ADD CONSTRAINT cg19_stored_file_original_mime_check CHECK (
  original_mime IN ('application/pdf','image/jpeg','image/png','image/webp')
  OR (owner_kind IN ('CG02_DEPARTMENT','CG02_DEPARTMENT_DRAFT') AND original_mime IN (
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain'
  ))
);
ALTER TABLE cg19_stored_file DROP CONSTRAINT cg19_stored_file_verified_size_bytes_check;
ALTER TABLE cg19_stored_file ADD CONSTRAINT cg19_stored_file_verified_size_bytes_check CHECK (
  verified_size_bytes >= 1 AND (
    (owner_kind IN ('CG02_DEPARTMENT','CG02_DEPARTMENT_DRAFT') AND verified_size_bytes <= 15728640)
    OR verified_size_bytes <= 10485760
  )
);
ALTER TABLE cg19_stored_file DROP CONSTRAINT cg19_department_file_mime;
ALTER TABLE cg19_stored_file ADD CONSTRAINT cg19_department_file_mime CHECK (
  owner_kind <> 'CG02_DEPARTMENT' OR original_mime IN (
    'image/jpeg','image/png','image/webp','application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv','text/plain'
  )
);
ALTER TABLE cg19_stored_file DROP CONSTRAINT ck_cg19_department_draft_mime;
ALTER TABLE cg19_stored_file ADD CONSTRAINT ck_cg19_department_draft_mime CHECK (
  owner_kind <> 'CG02_DEPARTMENT_DRAFT' OR original_mime IN (
    'image/jpeg','image/png','image/webp','application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv','text/plain'
  )
);
DO $dept_formats$
DECLARE original text; extra text;
BEGIN
  SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO original FROM pg_constraint
  WHERE conrelid='cg19_upload_intent'::regclass AND conname='cg19_intent_source_classification' AND contype='c';
  IF original IS NULL THEN RAISE EXCEPTION 'Original CG19 classification constraint missing'; END IF;
  extra:='owner_kind IN(''CG02_DEPARTMENT'',''CG02_DEPARTMENT_DRAFT'') AND classification=''DEPARTMENT_COMPLIANCE'' AND mime IN(''image/jpeg'',''image/png'',''image/webp'',''application/pdf'',''application/msword'',''application/vnd.openxmlformats-officedocument.wordprocessingml.document'',''application/vnd.ms-excel'',''application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'',''text/csv'',''text/plain'')';
  ALTER TABLE cg19_upload_intent DROP CONSTRAINT cg19_intent_source_classification;
  EXECUTE format('ALTER TABLE cg19_upload_intent ADD CONSTRAINT cg19_intent_source_classification CHECK (((%s) OR (%s)) IS TRUE)',original,extra);
END; $dept_formats$;

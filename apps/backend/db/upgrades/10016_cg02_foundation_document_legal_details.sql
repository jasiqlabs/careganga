-- Add optional structured legal metadata to the existing authoritative CG02 profile.
-- Existing clients can omit these fields. No sample identifiers are seeded.
ALTER TABLE foundation_profile ADD COLUMN document_legal_details jsonb NOT NULL DEFAULT '{}'::jsonb
 CHECK (jsonb_typeof(document_legal_details)='object' AND octet_length(document_legal_details::text)<=4096);

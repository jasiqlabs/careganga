-- Minimise identity data: never store a full Aadhaar or other identity number.
ALTER TABLE beneficiary ADD COLUMN identity_proof_type text CHECK(char_length(identity_proof_type) BETWEEN 2 AND 40 AND identity_proof_type !~ '[0-9]'),
 ADD COLUMN identity_proof_last_four text CHECK(identity_proof_last_four ~ '^[A-Z0-9]{4}$'),
 ADD CONSTRAINT ck_cg06_identity_suffix_pair CHECK((identity_proof_type IS NULL)=(identity_proof_last_four IS NULL)),
 ADD CONSTRAINT ck_cg06_aadhaar_suffix CHECK(lower(identity_proof_type)<>'aadhaar' OR identity_proof_last_four ~ '^[0-9]{4}$');

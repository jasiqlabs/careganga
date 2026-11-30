-- Additive fields; never backfill fabricated identity data.
ALTER TABLE membership_application
 ADD COLUMN date_of_birth date CHECK(date_of_birth >= DATE '1900-01-01'),
 ADD COLUMN gender text CHECK(gender IN ('MALE','FEMALE','OTHER')),
 ADD COLUMN block_municipality text CHECK(char_length(block_municipality)<=120),
 ADD COLUMN identity_proof_type text CHECK(identity_proof_type IN ('AADHAAR','VOTER_ID','PAN','PASSPORT','DRIVING_LICENCE','RATION_CARD','OTHER'));
ALTER TABLE cg19_membership_file_intent DROP CONSTRAINT cg19_membership_file_intent_classification_check;
ALTER TABLE cg19_membership_file_intent ADD CONSTRAINT cg19_membership_file_intent_classification_check
 CHECK(classification IN ('MEMBER_IDENTITY_PROOF','MEMBER_PORTRAIT','MEMBER_IDENTITY_BACK'));

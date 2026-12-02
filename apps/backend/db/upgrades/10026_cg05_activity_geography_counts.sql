-- Nullable fields preserve historical activities and distinguish missing counts from zero.
ALTER TABLE project_activity ADD COLUMN block_ref uuid,
 ADD COLUMN beneficiary_target integer CHECK(beneficiary_target>=0),
 ADD COLUMN beneficiaries_reached integer CHECK(beneficiaries_reached>=0),
 ADD CONSTRAINT fk_activity_block FOREIGN KEY(block_ref,root_realm_id) REFERENCES geography_area(id,root_realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT ck_activity_block_district CHECK(block_ref IS NULL OR district_ref IS NOT NULL),
 ADD CONSTRAINT ck_activity_reached_completed CHECK(beneficiaries_reached IS NULL OR status='COMPLETED');

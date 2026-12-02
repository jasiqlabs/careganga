-- Nullable private profile details. No additional public or list projections.
ALTER TABLE beneficiary
 ADD COLUMN alternate_mobile text CHECK(char_length(alternate_mobile)<=16),
 ADD COLUMN private_email text CHECK(char_length(private_email)<=254),
 ADD COLUMN village_label text CHECK(char_length(village_label)<=160),
 ADD COLUMN private_address text CHECK(char_length(private_address)<=500),
 ADD COLUMN mother_name text CHECK(char_length(mother_name)<=160),
 ADD COLUMN guardian_occupation text CHECK(char_length(guardian_occupation)<=160),
 ADD COLUMN annual_family_income numeric(14,2) CHECK(annual_family_income>=0),
 ADD COLUMN income_group text CHECK(char_length(income_group)<=80);

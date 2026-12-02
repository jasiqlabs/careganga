-- Optional DOB; classification is derived at profile save, numeric age is never persisted.
ALTER TABLE beneficiary ADD COLUMN date_of_birth date;

-- Add kyc_status and bank_details to sellers table
ALTER TABLE sellers ADD COLUMN kyc_status TEXT DEFAULT 'pending' CHECK(kyc_status IN ('pending', 'approved', 'rejected'));
ALTER TABLE sellers ADD COLUMN bank_details TEXT;

-- For existing rows
UPDATE sellers SET kyc_status = 'pending' WHERE kyc_status IS NULL;
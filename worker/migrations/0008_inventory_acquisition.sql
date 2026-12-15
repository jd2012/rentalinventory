ALTER TABLE inventory ADD COLUMN serial_number TEXT;
ALTER TABLE inventory ADD COLUMN acquisition_year INTEGER CHECK (acquisition_year BETWEEN 1000 AND 9999);

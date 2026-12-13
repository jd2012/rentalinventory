-- Remove historical guest ages while preserving rental and pending records.
ALTER TABLE pending_rentals DROP COLUMN guest_age;
ALTER TABLE rentals DROP COLUMN guest_age;

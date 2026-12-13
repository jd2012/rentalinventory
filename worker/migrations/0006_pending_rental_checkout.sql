ALTER TABLE rentals ADD COLUMN guest_name TEXT;
ALTER TABLE rentals ADD COLUMN guest_age INTEGER;
CREATE TABLE pending_rentals (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id),
  guest_name TEXT NOT NULL,
  guest_age INTEGER NOT NULL CHECK(guest_age >= 0),
  pass_id TEXT,
  due_date TEXT NOT NULL,
  gear TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX pending_rentals_shop ON pending_rentals(shop_id, created_at, id);

-- Apply ONLY to a new, dedicated review database after the normal migrations.
-- Never run this against the production database. No credentials or guest records.
INSERT OR IGNORE INTO resorts (resort_id, name)
VALUES ('apple-review', 'App Review Demo');

INSERT OR IGNORE INTO shops (shop_id, resort_id, name)
VALUES ('app-review', 'apple-review', 'App Review Demo Shop');

INSERT OR IGNORE INTO inventory
  (gear_id, gear_type, size, status, updated_at, shop_id)
VALUES
  ('REVIEW-SKI-101', 'Ski', '150 cm', 'ACTIVE', CURRENT_TIMESTAMP, 'app-review'),
  ('REVIEW-BOOT-102', 'Boot', '26.5', 'ACTIVE', CURRENT_TIMESTAMP, 'app-review');

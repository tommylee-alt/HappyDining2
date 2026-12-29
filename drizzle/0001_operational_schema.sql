-- Happy Dining Operational PostgreSQL Schema & Double-Booking Prevention Migration
-- Venue: 123 Moi Avenue, Nairobi · EAT (Africa/Nairobi, UTC+03:00)
-- Default turnover: 90 min seating + 15 min reset buffer (105 min seating_window)
-- Pending hold TTL: 12 minutes

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Reference DDL matching src/db/schema.ts (applied via Drizzle Kit push):
-- 1. users, staff_users, tables, operating_hours, closures,
--    reservations, reservation_events, menu_items, chefs_specials,
--    feedback_reviews, support_tickets, audit_logs

-- 1. Database-level overlap exclusion constraint (makes double bookings impossible)
-- Active statuses block the table for the entire seating_window (seating + 15m reset).
ALTER TABLE reservations
  DROP CONSTRAINT IF EXISTS reservations_no_table_overlap;

ALTER TABLE reservations
  ADD CONSTRAINT reservations_no_table_overlap
  EXCLUDE USING gist (
    table_id WITH =,
    seating_window WITH &&
  )
  WHERE (status IN ('pending_hold', 'confirmed', 'seated'));

-- 2. Integrity checks
ALTER TABLE reservations
  DROP CONSTRAINT IF EXISTS reservations_party_size_check;
ALTER TABLE reservations
  ADD CONSTRAINT reservations_party_size_check
  CHECK (party_size >= 1 AND party_size <= 12);

ALTER TABLE reservations
  DROP CONSTRAINT IF EXISTS reservations_status_check;
ALTER TABLE reservations
  ADD CONSTRAINT reservations_status_check
  CHECK (status IN ('pending_hold', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show', 'expired'));

ALTER TABLE reservations
  DROP CONSTRAINT IF EXISTS reservations_tier_check;
ALTER TABLE reservations
  ADD CONSTRAINT reservations_tier_check
  CHECK (requested_tier IN ('standard', 'classic', 'vip'));

ALTER TABLE feedback_reviews
  DROP CONSTRAINT IF EXISTS feedback_rating_range_check;
ALTER TABLE feedback_reviews
  ADD CONSTRAINT feedback_rating_range_check
  CHECK (rating BETWEEN 1 AND 5);

ALTER TABLE tables
  DROP CONSTRAINT IF EXISTS tables_capacity_check;
ALTER TABLE tables
  ADD CONSTRAINT tables_capacity_check
  CHECK (min_party_size >= 1 AND max_party_size >= min_party_size);

ALTER TABLE chefs_specials
  DROP CONSTRAINT IF EXISTS chefs_specials_stock_check;
ALTER TABLE chefs_specials
  ADD CONSTRAINT chefs_specials_stock_check
  CHECK (daily_prep_limit >= 0 AND remaining_portions >= 0);

-- 3. Partial GiST index for fast active window checks
CREATE INDEX IF NOT EXISTS reservations_active_window_gist_idx
  ON reservations USING gist (table_id, seating_window)
  WHERE status IN ('pending_hold', 'confirmed', 'seated');

-- 4. Operational seed data (idempotent)
INSERT INTO staff_users (email, display_name, role, is_active)
VALUES ('bruce2005510@gmail.com', 'Happy Dining Admin', 'admin', true)
ON CONFLICT (email) DO NOTHING;

INSERT INTO tables (table_code, tier, min_party_size, max_party_size, zone, is_active, sort_order)
VALUES
  ('S1', 'standard', 1, 2, 'Main Floor', true, 1),
  ('S2', 'standard', 1, 2, 'Courtyard', true, 2),
  ('S3', 'standard', 2, 4, 'Main Floor', true, 3),
  ('S4', 'standard', 2, 4, 'Main Floor', true, 4),
  ('S5', 'standard', 2, 4, 'Courtyard', true, 5),
  ('C1', 'classic', 2, 4, 'Dining Room', true, 6),
  ('C2', 'classic', 2, 4, 'Dining Room', true, 7),
  ('C3', 'classic', 4, 6, 'Dining Room', true, 8),
  ('C4', 'classic', 4, 6, 'Garden Window', true, 9),
  ('V1', 'vip', 2, 6, 'VIP Lounge', true, 10),
  ('V2', 'vip', 2, 6, 'VIP Lounge', true, 11),
  ('V3', 'vip', 4, 8, 'Private Alcove', true, 12)
ON CONFLICT (table_code) DO NOTHING;

INSERT INTO operating_hours (day_of_week, day_label, open_time, close_time, is_closed, seating_minutes, reset_buffer_minutes, hold_ttl_minutes)
VALUES
  (0, 'Sunday',    '10:00', '22:00', false, 90, 15, 12),
  (1, 'Monday',    '09:00', '21:00', false, 90, 15, 12),
  (2, 'Tuesday',   '09:00', '21:00', false, 90, 15, 12),
  (3, 'Wednesday', '09:00', '21:00', false, 90, 15, 12),
  (4, 'Thursday',  '09:00', '21:00', false, 90, 15, 12),
  (5, 'Friday',    '09:00', '21:00', false, 90, 15, 12),
  (6, 'Saturday',  '10:00', '22:00', false, 90, 15, 12)
ON CONFLICT (day_of_week) DO NOTHING;

-- Backups, PII & Rate-Limiting Notes:
-- - Cloud SQL provides automated daily backups and Point-in-Time Recovery (PITR).
-- - Public endpoints never expose guest emails, phone numbers, or other reservations.
-- - Public writes (holds, feedback, support) apply per-IP sliding-window rate limits (HTTP 429).
-- - Server logs redact guest contact PII and return sanitized error messages.

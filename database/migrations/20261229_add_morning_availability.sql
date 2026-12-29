-- Add separate weekly morning hours and date-specific morning openings.
-- Existing opening_hours remains the afternoon schedule.
CREATE TABLE IF NOT EXISTS public.morning_opening_hours (
  day_id SMALLINT PRIMARY KEY CHECK (day_id BETWEEN 1 AND 7),
  day_name TEXT NOT NULL,
  open_time TIME NOT NULL DEFAULT '09:00',
  close_time TIME NOT NULL DEFAULT '12:00',
  is_closed BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT morning_opening_hours_valid_range CHECK (open_time < close_time)
);

INSERT INTO public.morning_opening_hours (day_id, day_name, open_time, close_time, is_closed)
VALUES
  (1, 'Hétfő', '09:00', '12:00', TRUE),
  (2, 'Kedd', '09:00', '12:00', TRUE),
  (3, 'Szerda', '09:00', '12:00', TRUE),
  (4, 'Csütörtök', '09:00', '12:00', TRUE),
  (5, 'Péntek', '09:00', '12:00', TRUE),
  (6, 'Szombat', '09:00', '12:00', TRUE),
  (7, 'Vasárnap', '09:00', '12:00', TRUE)
ON CONFLICT (day_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.morning_open_dates (
  open_date DATE PRIMARY KEY,
  open_time TIME NOT NULL DEFAULT '09:00',
  close_time TIME NOT NULL DEFAULT '12:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT morning_open_dates_valid_range CHECK (open_time < close_time)
);


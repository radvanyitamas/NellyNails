-- Equal opening and closing times represent one available start slot.
ALTER TABLE public.morning_open_dates
  DROP CONSTRAINT IF EXISTS morning_open_dates_valid_range;

ALTER TABLE public.morning_open_dates
  ADD CONSTRAINT morning_open_dates_valid_range
  CHECK (open_time <= close_time);

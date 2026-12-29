-- Track reminder delivery so hourly cron runs never resend successful reminders.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS bookings_unreminded_confirmed_date_idx
  ON public.bookings (booking_date)
  WHERE status = 'confirmed' AND reminder_sent_at IS NULL;

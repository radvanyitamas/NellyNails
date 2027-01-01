-- Before running, inspect pg_policies for these tables and remove any obsolete
-- or restrictive policies that conflict with the intended public-read rules.
do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'closed_dates',
    'gallery',
    'morning_open_dates',
    'morning_opening_hours',
    'nail_services',
    'opening_hours',
    'price_categories',
    'prices',
    'services',
    'site_settings'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('revoke all on public.%I from public, anon, authenticated', target_table);
    execute format('grant select on public.%I to anon, authenticated', target_table);

    execute format('drop policy if exists public_read on public.%I', target_table);

    execute format(
      'create policy public_read on public.%I for select to anon, authenticated using (true)',
      target_table
    );
  end loop;
end $$;

alter table public.bookings enable row level security;
revoke all on public.bookings from public, anon, authenticated;

select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

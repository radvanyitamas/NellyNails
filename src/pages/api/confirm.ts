// Ez a fájl a foglalás e-mailes megerősítő linkjének szerveroldali végpontja.
// Fő funkciók: azonosító ellenőrzése, foglalás confirmed státuszra állítása és köszönőoldalra irányítás.

import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase-admin';

export const GET: APIRoute = async ({ url, redirect }) => {
  const id = url.searchParams.get('id');
  if (!id) return redirect('/?error=invalid');

  // 1. Megkeressük a foglalást a megerősítés előtt, hogy tudjuk a dátumot
  const { data: booking } = await supabaseAdmin
    .from('bookings')
    .select('booking_date, name')
    .eq('id', id)
    .single();

  if (!booking) return redirect('/?error=not_found');

  // 2. Státusz frissítése
  const { error: updateError } = await supabaseAdmin.from('bookings').update({ status: 'confirmed' }).eq('id', id);
  if (updateError) {
    console.error('Foglalás megerősítési hiba:', updateError);
    return redirect('/?error=update_failed');
  }

  // 3. Átirányítás a dátummal és névvel paraméterben
  const searchParams = new URLSearchParams({
    date: booking.booking_date,
    name: booking.name
  });

  return redirect(`/thank-you?${searchParams.toString()}`);
};

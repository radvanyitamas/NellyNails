// Ez a fájl a megerősített és függőben lévő foglalások kezdőidőpontjait szolgáltatja.
// Fő funkciók: Supabase lekérés, időzóna-jelölők eltávolítása és JSON tömbös válasz időpontokkal.

import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase-admin';

export const GET: APIRoute = async () => {
  const { data, error } = await supabaseAdmin
    .from('bookings')
    .select('booking_date, prices(duration_minutes)')
    .or('status.eq.confirmed,status.eq.pending');

  if (error) {
    console.error('Foglaltsági adatok lekérdezési hiba:', error);
    return new Response(JSON.stringify({ error: 'Nem sikerült lekérni a foglalásokat.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Átalakítjuk a dátumokat úgy, hogy elhagyjuk az időzóna eltolást (Z / +00), 
  // így a naptár pontosan a DB-be mentett helyi órákat fogja vizsgálni elcsúszás nélkül.
  const formattedSlots = data?.map(b => {
    if (!b.booking_date) return '';
    const price = Array.isArray(b.prices) ? b.prices[0] : b.prices;
    return {
      booking_date: b.booking_date.replace(/([+-]\d{2}:\d{2}|Z)$/, ''),
      duration_minutes: price?.duration_minutes || 180
    };
  }).filter(Boolean) || [];

  return new Response(JSON.stringify(formattedSlots), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
};

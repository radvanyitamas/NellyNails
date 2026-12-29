// Ez a fájl a régi típusú admin beállításmentő API-végpontot valósítja meg.
// Fő funkciók: jelszó ellenőrzése, kapcsolati érték és nyitvatartási beállítások Supabase-frissítése.

import type { APIRoute } from 'astro';
import { supabase } from '../../../lib/supabase';

export const PATCH: APIRoute = async ({ request }) => {
  const { pw, contact, hours } = await request.json();

  if (pw !== import.meta.env.ADMIN_PASSWORD) {
    return new Response(null, { status: 401 });
  }

  // Frissítjük a telefonszámot/címet
  await supabase.from('site_settings').update({ value: contact }).eq('key', 'contact');
  
  // Frissítjük a nyitvatartást
  await supabase.from('site_settings').update({ value: hours }).eq('key', 'hours');

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};

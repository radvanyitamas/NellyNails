// Ez a fájl a régi típusú admin beállításmentő API-végpontot valósítja meg.
// Fő funkciók: jelszó ellenőrzése, kapcsolati érték és nyitvatartási beállítások Supabase-frissítése.

import type { APIRoute } from 'astro';
import { isAdminAuthenticated, unauthorizedResponse } from '../../../lib/admin-auth';
import { supabaseAdmin } from '../../../lib/supabase-admin';

export const PATCH: APIRoute = async ({ request, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  const { contact, hours } = await request.json();

  // Frissítjük a telefonszámot/címet
  const { error: contactError } = await supabaseAdmin.from('site_settings').update({ value: contact }).eq('key', 'contact');
  if (contactError) return new Response(JSON.stringify({ error: contactError.message }), { status: 500 });
  
  // Frissítjük a nyitvatartást
  const { error: hoursError } = await supabaseAdmin.from('site_settings').update({ value: hours }).eq('key', 'hours');
  if (hoursError) return new Response(JSON.stringify({ error: hoursError.message }), { status: 500 });

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};

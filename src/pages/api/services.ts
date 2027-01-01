// Ez a fájl az árlistában szereplő szolgáltatások adatbázisműveleteit kezeli.
// Fő funkciók: szolgáltatás létrehozása, módosítása és törlése, valamint a műveletek eredményének JSON válaszban küldése.

import type { APIRoute } from 'astro';
import { isAdminAuthenticated, unauthorizedResponse } from '../../lib/admin-auth';
import { supabaseAdmin } from '../../lib/supabase-admin';

// Új ár hozzáadása
export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  const { service_name, price_value, category_id, description } = await request.json();
  const { error } = await supabaseAdmin.from('prices').insert([{
    service_name, 
    price_value, 
    category_id,
    description 
  }]);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  return new Response(JSON.stringify({ success: true }), { status: 200 });
};

// Módosítás
export const PATCH: APIRoute = async ({ request, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  const { id, service_name, price_value, description } = await request.json();
  const { error } = await supabaseAdmin
    .from('prices')
    .update({ service_name, price_value, description })
    .eq('id', id);
  
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  return new Response(JSON.stringify({ success: true }), { status: 200 });
};

// Törlés
export const DELETE: APIRoute = async ({ url, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  const id = url.searchParams.get('id');
  const { error } = await supabaseAdmin.from('prices').delete().eq('id', id);
  if (error) return new Response(null, { status: 500 });
  return new Response(JSON.stringify({ success: true }), { status: 200 });
};

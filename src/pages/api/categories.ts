// Ez a fájl az árkategóriák létrehozását és törlését kezeli.
// Fő funkciók: új kategória beszúrása, kategória azonosító alapján történő törlése és JSON hibaválaszok.

import type { APIRoute } from 'astro';
import { isAdminAuthenticated, unauthorizedResponse } from '../../lib/admin-auth';
import { supabaseAdmin } from '../../lib/supabase-admin';

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  try {
    const { name } = await request.json();
    
    const { data, error } = await supabaseAdmin
      .from('price_categories')
      .insert([{ 
        name, 
        display_order: 0 
      }])
      .select();

    if (error) throw error;

    return new Response(JSON.stringify({ success: true, data }), { 
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};

export const DELETE: APIRoute = async ({ url, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) return unauthorizedResponse();
  try {
    const id = url.searchParams.get('id');
    if (!id) return new Response(null, { status: 400 });

    const { error } = await supabaseAdmin
      .from('price_categories')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};

import type { APIRoute } from 'astro';
import { isAdminAuthenticated, unauthorizedResponse } from '../../../lib/admin-auth';
import { supabaseAdmin } from '../../../lib/supabase-admin';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(record: JsonRecord, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Érvénytelen vagy hiányzó mező: ${key}`);
  }
  return value.trim();
}

function requiredNumber(record: JsonRecord, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Érvénytelen vagy hiányzó mező: ${key}`);
  }
  return value;
}

function jsonResponse(body: JsonRecord, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function handleGalleryUpload(formData: FormData): Promise<Response> {
  const title = formData.get('title');
  const category = formData.get('category');
  const file = formData.get('file');
  if (typeof title !== 'string' || !title.trim()
    || typeof category !== 'string' || !category.trim()
    || !(file instanceof File) || file.type !== 'image/webp'
    || file.size === 0 || file.size > 2 * 1024 * 1024) {
    return jsonResponse({ error: 'Érvénytelen kép vagy hiányzó galériaadat.' }, 400);
  }

  const path = `${crypto.randomUUID()}.webp`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from('gallery')
    .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
  assertNoError(uploadError);

  const { data: publicUrlData } = supabaseAdmin.storage.from('gallery').getPublicUrl(path);
  const { error: insertError } = await supabaseAdmin.from('gallery').insert([{
    title: title.trim(),
    category: category.trim(),
    src: publicUrlData.publicUrl,
    storage_path: path
  }]);

  if (insertError) {
    const { error: cleanupError } = await supabaseAdmin.storage.from('gallery').remove([path]);
    if (cleanupError) {
      console.error('A félbemaradt galériakép törlése nem sikerült:', cleanupError);
    }
    throw new Error(insertError.message);
  }

  return jsonResponse({ success: true });
}

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isAdminAuthenticated(cookies.get('admin_auth')?.value)) {
    return unauthorizedResponse();
  }

  try {
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const formData = await request.formData();
      if (formData.get('action') !== 'upload-gallery') {
        return jsonResponse({ error: 'Ismeretlen művelet.' }, 400);
      }
      return await handleGalleryUpload(formData);
    }

    const body: unknown = await request.json();
    if (!isRecord(body) || typeof body.action !== 'string') {
      return jsonResponse({ error: 'Érvénytelen kérés.' }, 400);
    }

    switch (body.action) {
      case 'create-category': {
        const name = requiredString(body, 'name');
        const { error } = await supabaseAdmin.from('price_categories').insert([{ name }]);
        assertNoError(error);
        break;
      }
      case 'update-price': {
        if (!isRecord(body.data)) throw new Error('Érvénytelen ár-adatok.');
        const id = requiredString(body, 'id');
        const { error } = await supabaseAdmin.from('prices').update({
          service_name: requiredString(body.data, 'service_name'),
          description: typeof body.data.description === 'string' ? body.data.description : '',
          price_value: requiredNumber(body.data, 'price_value'),
          duration_minutes: requiredNumber(body.data, 'duration_minutes')
        }).eq('id', id);
        assertNoError(error);
        break;
      }
      case 'create-price': {
        const { error } = await supabaseAdmin.from('prices').insert([{
          category_id: requiredString(body, 'category_id'),
          service_name: requiredString(body, 'service_name'),
          description: typeof body.description === 'string' ? body.description : '',
          price_value: requiredNumber(body, 'price_value'),
          duration_minutes: requiredNumber(body, 'duration_minutes')
        }]);
        assertNoError(error);
        break;
      }
      case 'delete-price': {
        const { error } = await supabaseAdmin.from('prices').delete().eq('id', requiredString(body, 'id'));
        assertNoError(error);
        break;
      }
      case 'delete-category': {
        const { error } = await supabaseAdmin.from('price_categories').delete().eq('id', requiredString(body, 'id'));
        assertNoError(error);
        break;
      }
      case 'save-settings': {
        if (!Array.isArray(body.settings) || !body.settings.every(isRecord)) {
          throw new Error('Érvénytelen beállítások.');
        }
        const settings = body.settings.map(setting => {
          const value = setting.value;
          if (typeof value !== 'string') throw new Error('Érvénytelen beállítási érték.');
          return { key: requiredString(setting, 'key'), value };
        });
        const { error } = await supabaseAdmin.from('site_settings').upsert(settings);
        assertNoError(error);
        break;
      }
      case 'save-opening-hours':
      case 'save-morning-hours': {
        if (!Array.isArray(body.days) || !body.days.every(isRecord) || body.days.length !== 7) {
          throw new Error('A heti nyitvatartás hiányos.');
        }
        const table = body.action === 'save-opening-hours' ? 'opening_hours' : 'morning_opening_hours';
        for (const day of body.days) {
          const { error } = await supabaseAdmin.from(table).update({
            open_time: requiredString(day, 'open_time'),
            close_time: requiredString(day, 'close_time'),
            is_closed: day.is_closed === true
          }).eq('day_id', requiredNumber(day, 'day_id'));
          assertNoError(error);
        }
        break;
      }
      case 'upsert-morning-dates': {
        if (!Array.isArray(body.rows) || !body.rows.every(isRecord) || body.rows.length === 0) {
          throw new Error('Válassz legalább egy délelőtti dátumot.');
        }
        const rows = body.rows.map(row => ({
          open_date: requiredString(row, 'open_date'),
          open_time: requiredString(row, 'open_time'),
          close_time: requiredString(row, 'close_time')
        }));
        const { error } = await supabaseAdmin.from('morning_open_dates').upsert(rows, { onConflict: 'open_date' });
        assertNoError(error);
        break;
      }
      case 'update-morning-date': {
        const { data, error } = await supabaseAdmin.from('morning_open_dates').update({
          open_time: requiredString(body, 'open_time'),
          close_time: requiredString(body, 'close_time')
        }).eq('open_date', requiredString(body, 'open_date')).select('open_date').maybeSingle();
        assertNoError(error);
        return jsonResponse({ success: true, data: Boolean(data) });
      }
      case 'delete-morning-date': {
        const { data, error } = await supabaseAdmin.from('morning_open_dates').delete()
          .eq('open_date', requiredString(body, 'open_date')).select('open_date');
        assertNoError(error);
        return jsonResponse({ success: true, data: Boolean(data?.length) });
      }
      case 'create-closed-dates': {
        if (!Array.isArray(body.rows) || !body.rows.every(isRecord) || body.rows.length === 0) {
          throw new Error('Válassz legalább egy zárvatartási napot.');
        }
        const rows = body.rows.map(row => ({
          closed_date: requiredString(row, 'closed_date'),
          reason: typeof row.reason === 'string' ? row.reason : null
        }));
        const { error } = await supabaseAdmin.from('closed_dates').insert(rows);
        assertNoError(error);
        break;
      }
      case 'delete-closed-date': {
        const { error } = await supabaseAdmin.from('closed_dates').delete()
          .eq('id', requiredNumber(body, 'id'));
        assertNoError(error);
        break;
      }
      case 'delete-gallery': {
        const id = requiredString(body, 'id');
        const { data: galleryItem, error: fetchError } = await supabaseAdmin.from('gallery')
          .select('storage_path')
          .eq('id', id)
          .maybeSingle();
        assertNoError(fetchError);
        if (!galleryItem) return jsonResponse({ error: 'A galériaelem nem található.' }, 404);
        if (galleryItem.storage_path) {
          const { error } = await supabaseAdmin.storage.from('gallery').remove([galleryItem.storage_path]);
          assertNoError(error);
        }
        const { error } = await supabaseAdmin.from('gallery').delete().eq('id', id);
        assertNoError(error);
        break;
      }
      default:
        return jsonResponse({ error: 'Ismeretlen művelet.' }, 400);
    }

    return jsonResponse({ success: true });
  } catch (error) {
    console.error('Admin adatmentési hiba:', error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Szerverhiba történt.'
    }, 500);
  }
};

// Ez a fájl óránként ellenőrzi a közelgő függő és megerősített foglalásokat, majd kiküldi az emlékeztetőket.
// Fő funkciók: Vercel Cron hitelesítése, 24 órás határidő ellenőrzése, Resend e-mail és ismétlődés elleni jelölés.

import type { APIRoute } from 'astro';
import { Resend } from 'resend';
import { getReminderEmailHtml } from '../../lib/emailTemplate';
import { supabase } from '../../lib/supabase';

const apiKey = import.meta.env.RESEND_API_KEY;
const cronSecret = import.meta.env.CRON_SECRET;
const resend = apiKey ? new Resend(apiKey) : null;
const reminderLeadTimeMs = 24 * 60 * 60 * 1000;

function jsonResponse(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

export const GET: APIRoute = async ({ request }) => {
  if (!cronSecret) {
    console.error('A CRON_SECRET környezeti változó nincs beállítva.');
    return jsonResponse({ error: 'Az emlékeztető szolgáltatás nincs konfigurálva.' }, 500);
  }
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return jsonResponse({ error: 'Nincs jogosultság.' }, 401);
  }
  if (!resend) {
    console.error('A RESEND_API_KEY környezeti változó nincs beállítva.');
    return jsonResponse({ error: 'Az e-mail szolgáltatás nincs konfigurálva.' }, 500);
  }

  const now = new Date();
  const next24Hours = new Date(now.getTime() + reminderLeadTimeMs);
  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('id, name, email, booking_date, cancel_token, created_at')
    .in('status', ['confirmed', 'pending'])
    .is('reminder_sent_at', null)
    .gt('booking_date', now.toISOString())
    .lte('booking_date', next24Hours.toISOString())
    .order('booking_date', { ascending: true });

  if (bookingsError) {
    console.error('Emlékeztetőre váró foglalások lekérdezési hibája:', bookingsError);
    return jsonResponse({ error: 'Nem sikerült lekérni a foglalásokat.' }, 500);
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const siteUrl = import.meta.env.SITE || new URL(request.url).origin;

  for (const booking of bookings || []) {
    const appointmentTime = new Date(booking.booking_date).getTime();
    const createdTime = booking.created_at ? new Date(booking.created_at).getTime() : Number.NaN;
    if (Number.isNaN(appointmentTime) || (Number.isFinite(createdTime) && createdTime > appointmentTime - reminderLeadTimeMs)) {
      skipped++;
      continue;
    }

    if (!booking.cancel_token) {
      console.error(`Nem küldhető emlékeztető, hiányzó lemondási token: ${booking.id}`);
      failed++;
      continue;
    }

    const dateMatch = booking.booking_date.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!dateMatch) {
      console.error(`Nem értelmezhető foglalási dátum az emlékeztetőhöz: ${booking.id}`);
      failed++;
      continue;
    }
    const formattedDate = `${dateMatch[1]}. ${dateMatch[2]}. ${dateMatch[3]}. ${dateMatch[4]}:${dateMatch[5]}`;
    const manageLink = `${siteUrl}/manage-booking?token=${encodeURIComponent(booking.cancel_token)}`;

    try {
      const { error: emailError } = await resend.emails.send({
        from: 'Nails by Nelly <info@nailsbynelly.hu>',
        to: [booking.email],
        subject: '⏰ Emlékeztető: holnap időpontod van a Nails by Nellynél',
        html: getReminderEmailHtml(booking.name, formattedDate, manageLink)
      });

      if (emailError) {
        console.error(`Nem sikerült emlékeztetőt küldeni (${booking.id}):`, emailError);
        failed++;
        continue;
      }

      const { error: updateError } = await supabase
        .from('bookings')
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq('id', booking.id)
        .is('reminder_sent_at', null);

      if (updateError) {
        console.error(`Az e-mail kiment, de nem sikerült rögzíteni az emlékeztető státuszát (${booking.id}):`, updateError);
        failed++;
        continue;
      }
      sent++;
    } catch (error) {
      console.error(`Váratlan hiba az emlékeztető küldésekor (${booking.id}):`, error);
      failed++;
    }
  }

  return jsonResponse({ sent, failed, skipped }, failed > 0 ? 500 : 200);
};

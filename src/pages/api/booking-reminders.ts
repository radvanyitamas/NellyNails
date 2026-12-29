// Ez a fájl naponta megkeresi a mai budapesti napon esedékes függő és megerősített foglalásokat, majd emlékeztetőt küld.
// Fő funkciók: Vercel Schedule hitelesítése, helyi napi dátumtartomány ellenőrzése, Resend e-mail és ismétlődés elleni jelölés.

import type { APIRoute } from 'astro';
import { Resend } from 'resend';
import { getReminderEmailHtml } from '../../lib/emailTemplate';
import { supabase } from '../../lib/supabase';

const apiKey = import.meta.env.RESEND_API_KEY;
const cronSecret = import.meta.env.CRON_SECRET;
const resend = apiKey ? new Resend(apiKey) : null;
const bookingTimeZone = 'Europe/Budapest';
const bookingDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: bookingTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function getDateTimePart(date: Date, partType: string): number {
  const value = bookingDateTimeFormatter.formatToParts(date).find(part => part.type === partType)?.value;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`Nem sikerült kiolvasni a(z) ${partType} dátumrészt.`);
  }
  return number;
}

function getLocalDate(date: Date): string {
  const parts = bookingDateTimeFormatter.formatToParts(date);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  const year = value('year');
  const month = value('month');
  const day = value('day');
  if (!year || !month || !day) {
    throw new Error('Nem sikerült meghatározni a budapesti helyi dátumot.');
  }
  return `${year}-${month}-${day}`;
}

function addCalendarDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function getUtcForLocalMidnight(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const utcMidnightGuess = Date.UTC(year, month - 1, day);
  const localAtGuessAsUtc = Date.UTC(
    getDateTimePart(new Date(utcMidnightGuess), 'year'),
    getDateTimePart(new Date(utcMidnightGuess), 'month') - 1,
    getDateTimePart(new Date(utcMidnightGuess), 'day'),
    getDateTimePart(new Date(utcMidnightGuess), 'hour'),
    getDateTimePart(new Date(utcMidnightGuess), 'minute'),
    getDateTimePart(new Date(utcMidnightGuess), 'second')
  );
  return new Date(utcMidnightGuess - (localAtGuessAsUtc - utcMidnightGuess));
}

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

  const { data: addressSetting, error: addressError } = await supabase
    .from('site_settings')
    .select('value')
    .eq('key', 'contact_address')
    .maybeSingle();

  if (addressError) {
    console.error('A szalon pontos címének lekérdezése nem sikerült:', addressError);
    return jsonResponse({ error: 'Nem sikerült lekérni a szalon címét.' }, 500);
  }

  const salonAddress = typeof addressSetting?.value === 'string' ? addressSetting.value.trim() : '';
  if (!salonAddress) {
    console.error('A site_settings táblában nincs beállítva a contact_address érték.');
    return jsonResponse({ error: 'A szalon pontos címe nincs beállítva az adminban.' }, 500);
  }

  const now = new Date();
  const today = getLocalDate(now);
  const tomorrow = addCalendarDay(today);
  const startOfToday = getUtcForLocalMidnight(today);
  const startOfTomorrow = getUtcForLocalMidnight(tomorrow);
  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('id, name, email, booking_date, cancel_token, status')
    .in('status', ['confirmed', 'pending'])
    .is('reminder_sent_at', null)
    .gt('booking_date', now.toISOString())
    .gte('booking_date', startOfToday.toISOString())
    .lt('booking_date', startOfTomorrow.toISOString())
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
    if (Number.isNaN(appointmentTime)) {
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
    const confirmLink = booking.status === 'pending'
      ? `${siteUrl}/confirm-booking?id=${encodeURIComponent(booking.id)}`
      : undefined;

    try {
      const { error: emailError } = await resend.emails.send({
        from: 'Nails by Nelly <info@nailsbynelly.hu>',
        to: [booking.email],
        subject: '⏰ Emlékeztető: ma időpontod van a Nails by Nellynél',
        html: getReminderEmailHtml(booking.name, formattedDate, salonAddress, manageLink, confirmLink)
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

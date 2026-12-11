import QRCode from 'qrcode';
import type { JourneyItemDoc, ReservationDoc } from '../types/amaro';

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDateTime(dateIso: string, timeHhMm = '09:00'): string {
  const cleanDate = String(dateIso || '').replace(/-/g, '').slice(0, 8);
  const [hhRaw, mmRaw] = String(timeHhMm || '09:00').split(':');
  const hh = String(Number.isFinite(Number(hhRaw)) ? Math.min(23, Math.max(0, Number(hhRaw))) : 9).padStart(2, '0');
  const mm = String(Number.isFinite(Number(mmRaw)) ? Math.min(59, Math.max(0, Number(mmRaw))) : 0).padStart(2, '0');
  return `${cleanDate}T${hh}${mm}00`;
}

function addMinutesToIcs(dateIso: string, timeHhMm: string, durationMinutes: number): string {
  const base = new Date(`${dateIso}T${timeHhMm || '09:00'}:00Z`);
  if (Number.isNaN(base.getTime())) {
    return toIcsDateTime(dateIso, '11:00');
  }
  const end = new Date(base.getTime() + Math.max(30, durationMinutes || 90) * 60_000);
  const y = end.getUTCFullYear();
  const m = String(end.getUTCMonth() + 1).padStart(2, '0');
  const d = String(end.getUTCDate()).padStart(2, '0');
  const hh = String(end.getUTCHours()).padStart(2, '0');
  const mm = String(end.getUTCMinutes()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

export function buildTripIcsContent(params: {
  folderTitle: string;
  countryName?: string;
  items?: JourneyItemDoc[];
  reservations?: ReservationDoc[];
  cityNameById?: Record<string, string>;
}): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AMARO.VOYAGE//Programme de Sejour//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(params.folderTitle || 'Séjour AMARO.VOYAGE')}`,
  ];

  const addedKeys = new Set<string>();

  for (const res of params.reservations || []) {
    if (res.status === 'cancelled' || res.status === 'rejected' || res.status === 'refunded') continue;
    const city = params.cityNameById?.[res.cityId] || res.cityId;
    const dtStart =
      res.category === 'accommodation'
        ? toIcsDateTime(res.scheduledDate, '14:00')
        : toIcsDateTime(res.scheduledDate, res.scheduledTime || '09:00');
    const dtEnd =
      res.category === 'accommodation' && res.checkOutDate
        ? toIcsDateTime(res.checkOutDate, '11:00')
        : addMinutesToIcs(res.scheduledDate, res.scheduledTime || '09:00', 120);

    const key = `${res.serviceId}|${res.scheduledDate}|${res.scheduledTime}`;
    addedKeys.add(key);

    lines.push(
      'BEGIN:VEVENT',
      `UID:amaro-res-${res.id}@amaro.voyage`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`${res.serviceTitle} (${res.status === 'confirmed' ? 'Confirmé' : 'En suivi'})`)}`,
      `LOCATION:${escapeIcsText(`${city}${params.countryName ? `, ${params.countryName}` : ''}`)}`,
      `DESCRIPTION:${escapeIcsText(
        `Réservation AMARO #${res.id} · ${res.participants} voyageur(s)${
          res.pickupLocation ? ` · Départ : ${res.pickupLocation}` : ''
        }${res.dropoffLocation ? ` → ${res.dropoffLocation}` : ''}`
      )}`,
      'END:VEVENT'
    );
  }

  for (const item of params.items || []) {
    const key = `${item.serviceId}|${item.date}|${item.startTime}`;
    if (addedKeys.has(key)) continue;
    const city = params.cityNameById?.[item.cityId] || item.cityId;
    const dtStart =
      item.category === 'accommodation'
        ? toIcsDateTime(item.date, '14:00')
        : toIcsDateTime(item.date, item.startTime || '09:00');
    const dtEnd =
      item.category === 'accommodation' && item.checkOutDate
        ? toIcsDateTime(item.checkOutDate, '11:00')
        : addMinutesToIcs(item.date, item.startTime || '09:00', item.durationMinutes || 90);

    lines.push(
      'BEGIN:VEVENT',
      `UID:amaro-item-${item.id}@amaro.voyage`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(item.serviceTitle)}`,
      `LOCATION:${escapeIcsText(`${city}${params.countryName ? `, ${params.countryName}` : ''}`)}`,
      `DESCRIPTION:${escapeIcsText(item.notes || 'Étape planifiée avec AMARO.VOYAGE')}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  if (typeof document === 'undefined') return;
  const safeName = filename.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'sejour-amaro';
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildVoucherQrPayload(res: ReservationDoc, verificationCode?: string): string {
  return JSON.stringify({
    issuer: 'AMARO.VOYAGE',
    type: 'PASS_VOYAGEUR',
    resId: res.id,
    folderId: res.folderId,
    service: res.serviceTitle.slice(0, 80),
    date: res.scheduledDate,
    time: res.scheduledTime,
    guests: res.participants,
    status: res.status,
    paid: res.paymentStatus === 'succeeded',
    code: verificationCode || res.onlinePaymentRef || res.id.slice(-10).toUpperCase(),
  });
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0B192C',
      light: '#FFFFFF',
    },
  });
}

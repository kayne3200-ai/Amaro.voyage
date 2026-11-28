import type { JourneyItemDoc, ServiceCategory, TransportScope } from '../types/amaro';

export function toMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 540;
  return h * 60 + m;
}

export function fromMinutes(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMins)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

const INTER_CITY_MINUTES: Record<string, number> = {
  'abidjan|grand-bassam': 60,
  'abidjan|assinie': 105,
  'grand-bassam|assinie': 75,
  'abidjan|yamoussoukro': 180,
  'grand-bassam|yamoussoukro': 210,
  'assinie|yamoussoukro': 255,
  'abidjan|bouake': 270,
  'yamoussoukro|bouake': 105,
  'bouake|korhogo': 210,
  'yamoussoukro|korhogo': 300,
  'abidjan|korhogo': 450,
  'abidjan|san-pedro': 300,
  'abidjan|sassandra': 240,
  'sassandra|san-pedro': 90,
  'san-pedro|grand-bereby': 60,
  'abidjan|grand-bereby': 360,
  'abidjan|man': 420,
  'yamoussoukro|man': 240,
  'bouake|man': 270,
  'san-pedro|man': 300,
  'korhogo|man': 330,
  'cotonou|abomey-calavi': 45,
  'cotonou|ouidah': 60,
  'abomey-calavi|ouidah': 50,
  'cotonou|porto-novo': 60,
  'cotonou|grand-popo': 90,
  'ouidah|grand-popo': 45,
};

export function getInterCityMinutesClient(cityA: string, cityB: string): number {
  const a = String(cityA || '').trim().toLowerCase();
  const b = String(cityB || '').trim().toLowerCase();
  if (!a || !b || a === b) return 30;
  return INTER_CITY_MINUTES[`${a}|${b}`] ?? INTER_CITY_MINUTES[`${b}|${a}`] ?? 180;
}

/**
 * B2: Infers whether a transport slot covers a single punctual trip, multi-day rental, or daily-paid service.
 */
export function inferTransportScope(input: {
  transportScope?: TransportScope;
  serviceId?: string;
  serviceTitle?: string;
  date?: string;
  checkOutDate?: string;
  priceUnit?: string;
}): TransportScope {
  if (input.transportScope === 'single_day' || input.transportScope === 'multi_day' || input.transportScope === 'daily') {
    return input.transportScope;
  }
  const checkOut = String(input.checkOutDate || '').trim();
  const start = String(input.date || '').trim();
  if (checkOut && start && checkOut > start) {
    return 'multi_day';
  }
  const text = `${input.serviceId || ''} ${input.serviceTitle || ''} ${input.priceUnit || ''}`.toLowerCase();
  if (
    text.includes('par jour') ||
    text.includes('/ jour') ||
    text.includes('journée') ||
    text.includes('journalier')
  ) {
    return 'daily';
  }
  if (
    text.includes('multi-jour') ||
    text.includes('location longue') ||
    text.includes('séjour complet')
  ) {
    return 'multi_day';
  }
  return 'single_day';
}

export function isDateCoveredByTransport(
  slot: { date: string; checkOutDate?: string; transportScope?: TransportScope; serviceId?: string; serviceTitle?: string },
  targetDate: string
): boolean {
  if (!slot.date || !targetDate) return false;
  const scope = inferTransportScope(slot);
  if (scope === 'multi_day') {
    const end = slot.checkOutDate && slot.checkOutDate >= slot.date ? slot.checkOutDate : slot.date;
    return targetDate >= slot.date && targetDate <= end;
  }
  return slot.date === targetDate;
}

export function checkTransportCoverageConflict(
  existingItems: Array<{
    id?: string;
    category: ServiceCategory;
    date: string;
    checkOutDate?: string;
    transportScope?: TransportScope;
    serviceId?: string;
    serviceTitle: string;
    startTime?: string;
  }>,
  candidate: {
    id?: string;
    date: string;
    checkOutDate?: string;
    transportScope?: TransportScope;
    serviceId?: string;
    serviceTitle?: string;
    startTime?: string;
  }
): string | null {
  const existingTransports = existingItems.filter(
    (it) => it.category === 'transport' && (!candidate.id || it.id !== candidate.id)
  );
  if (existingTransports.length === 0) return null;

  const candScope = inferTransportScope(candidate);
  const candStart = candidate.date;
  const candEnd =
    candScope === 'multi_day' && candidate.checkOutDate && candidate.checkOutDate >= candStart
      ? candidate.checkOutDate
      : candStart;

  const candText = `${candidate.serviceId || ''} ${candidate.serviceTitle || ''}`.toLowerCase();
  const candIsAirportTransfer =
    candText.includes('aeroport') ||
    candText.includes('aéroport') ||
    candText.includes('transfert arrivée') ||
    candText.includes('transfert retour');

  for (const ex of existingTransports) {
    const exScope = inferTransportScope(ex);
    const exStart = ex.date;
    const exEnd =
      exScope === 'multi_day' && ex.checkOutDate && ex.checkOutDate >= exStart
        ? ex.checkOutDate
        : exStart;

    const overlapsDateRange = candStart <= exEnd && candEnd >= exStart;
    if (!overlapsDateRange) continue;

    if (exScope === 'multi_day') {
      return `Un transport multi-jours (« ${ex.serviceTitle} », du ${exStart} au ${exEnd}) couvre déjà cette date. Modifiez-le depuis votre dossier au lieu d’en ajouter un autre.`;
    }
    if (candScope === 'multi_day') {
      return `Une location multi-jours du ${candStart} au ${candEnd} chevauche un transport déjà prévu (« ${ex.serviceTitle} » le ${exStart}).`;
    }
    if (exScope === 'daily' || candScope === 'daily') {
      if (candIsAirportTransfer && exStart === candStart) {
        continue;
      }
      return `Un transport journalier (« ${ex.serviceTitle} ») est déjà prévu pour le ${candStart}. Vous pouvez le modifier tant qu’il n’est pas payé.`;
    }
    // Both single_day on the same day: allow distinct arrival/departure times, block duplicate same-type transfer
    const exText = `${ex.serviceId || ''} ${ex.serviceTitle || ''}`.toLowerCase();
    const exIsAirport = exText.includes('aeroport') || exText.includes('aéroport');
    if (candIsAirportTransfer && exIsAirport && candStart === exStart) {
      return `Un transfert aéroport (« ${ex.serviceTitle} ») est déjà choisi pour le ${candStart}. Utilisez « Modifier » pour le remplacer.`;
    }
  }
  return null;
}

export interface AvailableTimeSlotOption {
  startTime: string;
  endTime: string;
  label: string;
}

/**
 * B3: Returns discrete non-overlapping 30-minute candidate slots on `date`
 * honoring existing day items, inter-city travel buffers, flight arrival/departure margins,
 * and optional opening hours ("HH:MM - HH:MM").
 */
export function getAvailableTimeSlotsForDay(params: {
  existingItems: JourneyItemDoc[];
  date: string;
  cityId: string;
  category: ServiceCategory;
  durationMinutes: number;
  folderStartDate?: string;
  folderEndDate?: string;
  arrivalFlightTime?: string;
  returnFlightTime?: string;
  openingHours?: string;
  excludeItemId?: string;
}): AvailableTimeSlotOption[] {
  const {
    existingItems,
    date,
    cityId,
    category,
    durationMinutes,
    folderStartDate,
    folderEndDate,
    arrivalFlightTime,
    returnFlightTime,
    openingHours,
    excludeItemId,
  } = params;

  if (category === 'accommodation') {
    return [{ startTime: '14:00', endTime: '12:00', label: '14:00 → Check-out 12:00' }];
  }

  const dur = Math.max(30, Math.round(Number(durationMinutes || 90)));
  const sameDayActive = existingItems
    .filter(
      (it) =>
        it.date === date &&
        it.category !== 'accommodation' &&
        !it.isFreeTimeBlock &&
        (!excludeItemId || it.id !== excludeItemId)
    )
    .map((it) => {
      const s = toMinutes(it.startTime);
      const d = Math.max(30, Number(it.durationMinutes || 60));
      return { start: s, end: s + d, cityId: it.cityId };
    });

  let openMin = 6 * 60; // 06:00
  let closeMin = 22 * 60; // 22:00
  const cleanHours = String(openingHours || '').trim();
  if (/^\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/.test(cleanHours)) {
    const [rawS, rawE] = cleanHours.split('-').map((s) => s.trim());
    openMin = Math.max(openMin, toMinutes(rawS));
    closeMin = Math.min(23 * 60, toMinutes(rawE));
  }

  const isAirportTransfer = category === 'transport' && (date === folderStartDate || date === folderEndDate);

  if (folderStartDate && date === folderStartDate && arrivalFlightTime && !isAirportTransfer) {
    openMin = Math.max(openMin, toMinutes(arrivalFlightTime) + 180);
  }
  if (folderEndDate && date === folderEndDate && returnFlightTime) {
    const latestStart = toMinutes(returnFlightTime) - 240 - (category === 'transport' ? 0 : dur);
    closeMin = Math.min(closeMin, latestStart + dur);
  }

  const out: AvailableTimeSlotOption[] = [];
  for (let start = openMin; start <= closeMin; start += 30) {
    const end = start + dur;
    if (end > 23 * 60) continue;
    if (/^\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/.test(cleanHours) && start > closeMin) continue;

    const fitsExisting = sameDayActive.every((slot) => {
      const buffer =
        slot.cityId && cityId && slot.cityId.toLowerCase() !== cityId.toLowerCase()
          ? getInterCityMinutesClient(slot.cityId, cityId)
          : 30;
      return start >= slot.end + buffer || end + buffer <= slot.start;
    });
    if (!fitsExisting) continue;

    const sStr = fromMinutes(start);
    const eStr = fromMinutes(end);
    out.push({
      startTime: sStr,
      endTime: eStr,
      label: `${sStr} → ${eStr}`,
    });
  }

  return out;
}

/**
 * Computes a realistic non-overlapping default start time on `date` for a candidate
 * category & duration given existing planned items on that day.
 */
export function computeSmartSlotTime(
  existingItems: JourneyItemDoc[],
  date: string,
  category: ServiceCategory,
  durationMinutes = 90,
  cityId = ''
): string {
  if (category === 'accommodation') {
    return '14:00';
  }

  const sameDayActive = existingItems
    .filter((it) => it.date === date && it.category !== 'accommodation')
    .map((it) => {
      const start = toMinutes(it.startTime);
      const dur = Math.max(15, Number(it.durationMinutes || 60));
      return { start, end: start + dur, cityId: it.cityId };
    })
    .sort((a, b) => a.start - b.start);

  if (sameDayActive.length === 0) {
    if (category === 'restaurant') return '12:30';
    if (category === 'transport') return '09:00';
    return '09:30';
  }

  const dur = Math.max(30, Number(durationMinutes || 90));
  const candidateStarts =
    category === 'restaurant'
      ? [12 * 60 + 30, 19 * 60 + 30, 13 * 60 + 30, 20 * 60 + 30, 10 * 60, 15 * 60 + 30]
      : [
          9 * 60 + 30,
          11 * 60 + 30,
          14 * 60,
          16 * 60,
          17 * 60 + 30,
          8 * 60,
          19 * 60,
        ];

  const isFree = (startM: number) => {
    const endM = startM + dur;
    if (endM > 22 * 60 + 30) return false;
    return sameDayActive.every((slot) => {
      const buffer =
        cityId && slot.cityId && cityId.toLowerCase() !== slot.cityId.toLowerCase()
          ? getInterCityMinutesClient(slot.cityId, cityId)
          : 30;
      return startM >= slot.end + buffer || endM + buffer <= slot.start;
    });
  };

  for (const cand of candidateStarts) {
    if (isFree(cand)) {
      return fromMinutes(cand);
    }
  }

  const available = getAvailableTimeSlotsForDay({
    existingItems,
    date,
    cityId,
    category,
    durationMinutes: dur,
  });
  if (available.length > 0) {
    return available[0].startTime;
  }

  const latestEnd = Math.max(...sameDayActive.map((s) => s.end));
  return fromMinutes(Math.min(21 * 60, latestEnd + 30));
}

/**
 * D3: Strips personally identifiable information (emails, phone numbers,
 * payment/transaction references) before creating an anonymized public Carnet post.
 */
export function stripPiiForPublicCarnet(rawText: string, authorDisplayName = ''): {
  sanitizedText: string;
  anonymizedAuthorName: string;
} {
  let text = String(rawText || '');
  // Emails
  text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email masqué]');
  // Phone numbers (+225..., 07..., 8+ digits with optional spaces/dashes/dots)
  text = text.replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){3,5}\d{2,4}/g, (match) => {
    const digits = match.replace(/\D/g, '');
    return digits.length >= 8 ? '[téléphone masqué]' : match;
  });
  // Transaction / voucher references
  text = text.replace(/\b(?:TXN|PAY|WAVE|OM|MTN|RES|REF)[-_: ]?[A-Z0-9]{4,20}\b/gi, '[réf. masquée]');

  const trimmedName = String(authorDisplayName || '').trim();
  const parts = trimmedName.split(/\s+/).filter(Boolean);
  const anonymizedAuthorName =
    parts.length > 0
      ? `${parts[0].slice(0, 18)}${parts.length > 1 ? ` ${parts[1][0].toUpperCase()}.` : ''}`
      : 'Voyageur AMARO';

  return {
    sanitizedText: text.trim(),
    anonymizedAuthorName,
  };
}

import type {
  JourneyItemDoc,
  ReservationDoc,
  ServiceCategory,
  TransportScope,
} from '../types/amaro';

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

export function isSimpleAirportTransfer(slot: {
  serviceId?: string;
  serviceTitle?: string;
  transportScope?: TransportScope;
  date?: string;
  checkOutDate?: string;
}): boolean {
  const scope = slot.transportScope || inferTransportScope(slot);
  if (scope === 'multi_day') return false;
  if (slot.checkOutDate && slot.date && slot.checkOutDate > slot.date) return false;
  const text = `${slot.serviceId || ''} ${slot.serviceTitle || ''}`.toLowerCase();
  return (
    text.includes('aeroport') ||
    text.includes('aéroport') ||
    text.includes('airport') ||
    text.includes('transfert') ||
    text.includes('navette')
  );
}

export function isDateCoveredByTransport(
  slot: { date: string; checkOutDate?: string; transportScope?: TransportScope; serviceId?: string; serviceTitle?: string },
  targetDate: string
): boolean {
  if (!slot.date || !targetDate) return false;
  const scope = inferTransportScope(slot);
  if (scope === 'multi_day' || (slot.checkOutDate && slot.checkOutDate > slot.date)) {
    const end = slot.checkOutDate && slot.checkOutDate >= slot.date ? slot.checkOutDate : slot.date;
    return targetDate >= slot.date && targetDate <= end;
  }
  return slot.date === targetDate;
}

export function getBlockingTransportForDate<
  T extends {
    id?: string;
    category: ServiceCategory;
    date: string;
    checkOutDate?: string;
    transportScope?: TransportScope;
    serviceId?: string;
    serviceTitle: string;
  }
>(slots: T[], targetDate: string): T | null {
  if (!targetDate) return null;
  for (const s of slots) {
    if (s.category !== 'transport') continue;
    if (isDateCoveredByTransport(s, targetDate)) {
      return s;
    }
  }
  return slots.find((s) => s.category === 'transport') || null;
}

/**
 * Règle Amaro : Un seul transport est autorisé pour tout le séjour (aller/retour aéroport inclus).
 */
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
  const existing = existingTransports[0];
  return `Un seul transport est prévu pour tout votre séjour (« ${existing.serviceTitle} »). Cliquez sur « Modifier » depuis votre dossier pour en changer.`;
}

export interface AvailableTimeSlotOption {
  startTime: string;
  endTime: string;
  label: string;
}

export interface TimeSlotMatrixEntry extends AvailableTimeSlotOption {
  available: boolean;
  reason?: string;
}

function getSlotBoundsAndSameDay(params: {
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
  isReturnTransport?: boolean;
  serviceId?: string;
  serviceTitle?: string;
}) {
  const dur = Math.max(30, Math.round(Number(params.durationMinutes || 90)));
  const candidateIsFullStayTransport =
    params.category === 'transport' &&
    Boolean(params.folderEndDate && params.folderStartDate && params.folderEndDate > params.folderStartDate && params.date === params.folderStartDate);
  const sameDayActive = params.existingItems
    .filter(
      (it) =>
        it.date === params.date &&
        it.category !== 'accommodation' &&
        !(
          it.category === 'transport' &&
          params.category !== 'transport' &&
          (it.transportScope === 'multi_day' || (it.checkOutDate && it.checkOutDate > it.date))
        ) &&
        !(candidateIsFullStayTransport && it.category !== 'transport') &&
        !it.isFreeTimeBlock &&
        (!params.excludeItemId || it.id !== params.excludeItemId)
    )
    .map((it) => {
      const s = toMinutes(it.startTime);
      const d = Math.max(30, Number(it.durationMinutes || 60));
      return {
        start: s,
        end: s + d,
        cityId: it.cityId,
        serviceTitle: it.serviceTitle || 'Prestation',
      };
    });

  const cleanHours = String(params.openingHours || '').trim();
  const hasExplicitHours = /^\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/.test(cleanHours);
  let hoursOpen = 6 * 60;
  let hoursClose = 22 * 60 + 30;
  if (hasExplicitHours) {
    const [rawS, rawE] = cleanHours.split('-').map((s) => s.trim());
    hoursOpen = Math.max(6 * 60, toMinutes(rawS));
    hoursClose = Math.min(23 * 60 + 30, toMinutes(rawE));
  }

  const isArrivalDay = Boolean(params.folderStartDate && params.date === params.folderStartDate);
  const isDepartureDay = Boolean(params.folderEndDate && params.date === params.folderEndDate);
  const isAirportTransfer =
    params.category === 'transport' && (isArrivalDay || isDepartureDay || params.isReturnTransport);

  // Point 4 : Le jour d'arrivée, le transport démarre au plus tôt 1 h à 2 h après l'atterrissage.
  const arrivalEarliestStart =
    isArrivalDay && params.arrivalFlightTime
      ? params.category === 'transport' && !params.isReturnTransport
        ? toMinutes(params.arrivalFlightTime) + 60
        : params.category !== 'transport'
        ? toMinutes(params.arrivalFlightTime) + 180
        : null
      : null;

  const returnLatestCutoff =
    isDepartureDay && params.returnFlightTime
      ? toMinutes(params.returnFlightTime) - 240
      : null;

  return {
    dur,
    sameDayActive,
    hasExplicitHours,
    hoursOpen,
    hoursClose,
    isArrivalDay,
    isAirportTransfer,
    isDepartureDay,
    arrivalEarliestStart,
    returnLatestCutoff,
  };
}

/**
 * B3: Validates a specific candidate time HH:MM against flight margins, opening hours,
 * and same-day schedule / inter-city road buffers.
 */
export function validateCandidateSlotTime(params: {
  existingItems: JourneyItemDoc[];
  date: string;
  startTime: string;
  cityId: string;
  category: ServiceCategory;
  durationMinutes: number;
  folderStartDate?: string;
  folderEndDate?: string;
  arrivalFlightTime?: string;
  returnFlightTime?: string;
  openingHours?: string;
  excludeItemId?: string;
  isReturnTransport?: boolean;
  serviceId?: string;
  serviceTitle?: string;
}): { valid: boolean; reason?: string } {
  if (params.category === 'accommodation') {
    return { valid: true };
  }
  if (!/^\d{2}:\d{2}$/.test(String(params.startTime || '').trim())) {
    return { valid: false, reason: 'Indiquez une heure valide au format HH:MM.' };
  }

  const bounds = getSlotBoundsAndSameDay(params);
  const start = toMinutes(params.startTime);
  const end = start + bounds.dur;

  if (bounds.arrivalEarliestStart !== null && start < bounds.arrivalEarliestStart) {
    if (params.category === 'transport') {
      return {
        valid: false,
        reason: `Votre vol arrive à ${params.arrivalFlightTime} : le transport commence à partir de ${fromMinutes(bounds.arrivalEarliestStart)}. Choisissez un horaire à partir de ${fromMinutes(bounds.arrivalEarliestStart)}.`,
      };
    }
    return {
      valid: false,
      reason: `Votre vol arrive à ${params.arrivalFlightTime} : la première activité est possible à partir de ${fromMinutes(bounds.arrivalEarliestStart)}. Choisissez un horaire à partir de ${fromMinutes(bounds.arrivalEarliestStart)}.`,
    };
  }
  if (bounds.returnLatestCutoff !== null) {
    if (params.category !== 'transport' && end > bounds.returnLatestCutoff) {
      return {
        valid: false,
        reason: `Trop tard le jour du départ : terminez au moins 4 h avant votre vol (${params.returnFlightTime}).`,
      };
    }
    if (
      params.category === 'transport' &&
      (bounds.isAirportTransfer || params.isReturnTransport) &&
      bounds.isDepartureDay &&
      start > bounds.returnLatestCutoff
    ) {
      return {
        valid: false,
        reason: `Départ trop tardif : prévoyez votre transport retour au moins 4 h avant le vol (${params.returnFlightTime}).`,
      };
    }
  }
  if (bounds.hasExplicitHours && (start < bounds.hoursOpen || end > bounds.hoursClose)) {
    return {
      valid: false,
      reason: `Hors horaires d’ouverture (${params.openingHours}).`,
    };
  }
  const isEveningArrivalTransport =
    params.category === 'transport' && bounds.isArrivalDay && Boolean(params.arrivalFlightTime);
  if (!isEveningArrivalTransport && end > 23 * 60) {
    return {
      valid: false,
      reason: 'Horaire trop tardif pour finir avant 23:00.',
    };
  }
  if (isEveningArrivalTransport && start > 23 * 60 + 30) {
    return {
      valid: false,
      reason: 'Horaire trop tardif après 23:30.',
    };
  }

  for (const slot of bounds.sameDayActive) {
    const isDiffCity =
      Boolean(slot.cityId && params.cityId) &&
      slot.cityId.toLowerCase() !== params.cityId.toLowerCase();
    const buffer = isDiffCity ? getInterCityMinutesClient(slot.cityId, params.cityId) : 30;
    if (!(start >= slot.end + buffer || end + buffer <= slot.start)) {
      return {
        valid: false,
        reason: isDiffCity
          ? `Trajet trop serré (${buffer} min entre ${slot.cityId} et ${params.cityId}) avec « ${slot.serviceTitle} ».`
          : `Chevauchement avec « ${slot.serviceTitle} » (${fromMinutes(slot.start)}–${fromMinutes(slot.end)}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * B3: Full 30-minute slot matrix marking unavailable slots and why they are blocked.
 */
export function getDayTimeSlotMatrix(params: {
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
  isReturnTransport?: boolean;
  serviceId?: string;
  serviceTitle?: string;
}): TimeSlotMatrixEntry[] {
  if (params.category === 'accommodation') {
    return [
      {
        startTime: '14:00',
        endTime: '12:00',
        label: '14:00 → Check-out 12:00',
        available: true,
      },
    ];
  }

  const bounds = getSlotBoundsAndSameDay(params);
  const startGridMin = bounds.hasExplicitHours ? Math.min(bounds.hoursOpen, 6 * 60) : 6 * 60;
  const arrivalTransportMax =
    params.category === 'transport' && bounds.isArrivalDay && params.arrivalFlightTime
      ? Math.min(23 * 60, Math.max(21 * 60 + 30, toMinutes(params.arrivalFlightTime) + 180))
      : 21 * 60 + 30;
  const endGridMax = arrivalTransportMax;
  const matrix: TimeSlotMatrixEntry[] = [];

  for (let start = Math.max(6 * 60, startGridMin); start <= endGridMax; start += 30) {
    const sStr = fromMinutes(start);
    const eStr = fromMinutes(start + bounds.dur);
    const check = validateCandidateSlotTime({
      ...params,
      startTime: sStr,
    });
    const isEveningArrivalTransport =
      params.category === 'transport' && bounds.isArrivalDay && Boolean(params.arrivalFlightTime);
    if (!bounds.hasExplicitHours && !isEveningArrivalTransport && start + bounds.dur > 22 * 60 + 30 && check.valid) {
      matrix.push({
        startTime: sStr,
        endTime: eStr,
        label: `${sStr} → ${eStr} (trop tardif)`,
        available: false,
        reason: 'Fin après 22:30.',
      });
      continue;
    }
    matrix.push({
      startTime: sStr,
      endTime: eStr,
      label: check.valid ? `${sStr} → ${eStr}` : `${sStr} → ${eStr} (indisponible)`,
      available: check.valid,
      ...(check.reason ? { reason: check.reason } : {}),
    });
  }

  return matrix;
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
  isReturnTransport?: boolean;
  serviceId?: string;
  serviceTitle?: string;
}): AvailableTimeSlotOption[] {
  return getDayTimeSlotMatrix(params)
    .filter((slot) => slot.available)
    .map(({ startTime, endTime, label }) => ({ startTime, endTime, label }));
}

export function mergeOccupiedReservationsIntoItems(
  existingItems: JourneyItemDoc[],
  reservations: ReservationDoc[] = [],
  folderId?: string,
  excludeReservationId?: string
): JourneyItemDoc[] {
  if (!reservations || reservations.length === 0) return existingItems;
  const merged = [...existingItems];
  for (const r of reservations) {
    if (excludeReservationId && r.id === excludeReservationId) continue;
    if (folderId && r.folderId && r.folderId !== folderId) continue;
    if (['cancelled', 'refunded', 'rejected'].includes(r.status)) continue;
    const alreadyInItems = merged.some(
      (it) =>
        it.serviceId === r.serviceId &&
        it.date === r.scheduledDate &&
        it.startTime === r.scheduledTime
    );
    if (alreadyInItems) continue;
    const dur = r.category === 'accommodation' ? 120 : 60;
    merged.push({
      id: `occ-res-${r.id}`,
      folderId: r.folderId || folderId || '',
      ownerId: r.clientId || '',
      serviceId: r.serviceId,
      serviceTitle: r.serviceTitle,
      providerId: r.providerId,
      category: r.category,
      cityId: r.cityId,
      date: r.scheduledDate,
      startTime: r.scheduledTime,
      endTime: fromMinutes(toMinutes(r.scheduledTime) + dur),
      durationMinutes: dur,
      estimatedCost: Number(r.totalAmount || 0),
      currency: r.currency || 'XOF',
      stage: 'requested',
      notes: '',
      ...(r.checkOutDate ? { checkOutDate: r.checkOutDate } : {}),
      ...(r.transportScope ? { transportScope: r.transportScope } : {}),
      ...(r.pickupLocation ? { pickupLocation: r.pickupLocation } : {}),
      ...(r.dropoffLocation ? { dropoffLocation: r.dropoffLocation } : {}),
    });
  }
  return merged;
}

/**
 * B4: Checks bidirectional geographic feasibility for adding a candidate service on `date`
 * (or lodging range `[date, checkOutDate)`) against existing planned items and lodging.
 */
export function checkDayGeographicCompatibility(params: {
  existingItems: JourneyItemDoc[];
  date: string;
  checkOutDate?: string;
  candidateCityId: string;
  candidateCategory: ServiceCategory;
  candidateDurationMinutes?: number;
  folderStartDate?: string;
  folderEndDate?: string;
  arrivalFlightTime?: string;
  returnFlightTime?: string;
  excludeItemId?: string;
}): { compatible: boolean; roadMinutes: number; conflictingCityId?: string; reason?: string } {
  const cityId = String(params.candidateCityId || '').trim();
  if (!cityId || !params.date || params.candidateCategory === 'transport') {
    return { compatible: true, roadMinutes: 0 };
  }

  const activeItems = params.existingItems.filter(
    (it) => !it.isFreeTimeBlock && (!params.excludeItemId || it.id !== params.excludeItemId)
  );

  if (params.candidateCategory === 'accommodation') {
    const checkOut =
      params.checkOutDate && params.checkOutDate > params.date ? params.checkOutDate : '';
    const coveredActs = activeItems.filter((it) => {
      if (it.category === 'accommodation' || it.category === 'transport') return false;
      return checkOut ? it.date >= params.date && it.date < checkOut : it.date === params.date;
    });
    for (const act of coveredActs) {
      if (!act.cityId || act.cityId.toLowerCase() === cityId.toLowerCase()) continue;
      const roadMins = getInterCityMinutesClient(act.cityId, cityId);
      const actStart = toMinutes(act.startTime);
      const actEnd = actStart + Math.max(30, Number(act.durationMinutes || 60));
      if (roadMins >= 240 || actStart < 6 * 60 + roadMins || actEnd + roadMins > 22 * 60 + 30) {
        return {
          compatible: false,
          roadMinutes: roadMins,
          conflictingCityId: act.cityId,
          reason: `Impossible avec votre étape prévue à ${act.cityId} le ${act.date} (~${Math.round((roadMins / 60) * 10) / 10} h de route depuis ${cityId}).`,
        };
      }
    }
    return { compatible: true, roadMinutes: 0 };
  }

  const sameDayItems = activeItems.filter((it) => it.date === params.date);
  if (params.candidateCategory === 'site') {
    const otherCitySite = sameDayItems.find(
      (it) =>
        it.category === 'site' &&
        it.cityId &&
        it.cityId.toLowerCase() !== cityId.toLowerCase()
    );
    if (otherCitySite) {
      const roadMins = getInterCityMinutesClient(otherCitySite.cityId, cityId);
      return {
        compatible: false,
        roadMinutes: roadMins,
        conflictingCityId: otherCitySite.cityId,
        reason: `Une visite est déjà prévue à ${otherCitySite.cityId} le ${params.date} : une seule ville de visite par jour.`,
      };
    }
  }

  const activeLodging = activeItems.find((it) => {
    if (it.category !== 'accommodation') return false;
    if (it.date === params.date) return true;
    if (it.checkOutDate && it.checkOutDate > it.date) {
      return params.date >= it.date && params.date < it.checkOutDate;
    }
    return false;
  });

  if (
    activeLodging &&
    activeLodging.cityId &&
    activeLodging.cityId.toLowerCase() !== cityId.toLowerCase()
  ) {
    const roadMins = getInterCityMinutesClient(activeLodging.cityId, cityId);
    const dur = Math.max(30, Number(params.candidateDurationMinutes || 90));
    const availableSlots = getAvailableTimeSlotsForDay({
      existingItems: activeItems,
      date: params.date,
      cityId,
      category: params.candidateCategory,
      durationMinutes: dur,
      folderStartDate: params.folderStartDate,
      folderEndDate: params.folderEndDate,
      arrivalFlightTime: params.arrivalFlightTime,
      returnFlightTime: params.returnFlightTime,
      excludeItemId: params.excludeItemId,
    });
    const hasRoundTripSlot = availableSlots.some((s) => {
      const st = toMinutes(s.startTime);
      const en = toMinutes(s.endTime);
      return st >= 6 * 60 + roadMins && en + roadMins <= 22 * 60 + 30;
    });
    if (roadMins >= 240 || !hasRoundTripSlot) {
      return {
        compatible: false,
        roadMinutes: roadMins,
        conflictingCityId: activeLodging.cityId,
        reason: `Vous dormez à ${activeLodging.cityId} le ${params.date} (~${Math.round((roadMins / 60) * 10) / 10} h de route vers ${cityId}). Choisissez une activité plus proche ou changez d’hébergement.`,
      };
    }
  }

  for (const dayAct of sameDayItems) {
    if (dayAct.category === 'accommodation' || dayAct.category === 'transport') continue;
    if (!dayAct.cityId || dayAct.cityId.toLowerCase() === cityId.toLowerCase()) continue;
    const roadMins = getInterCityMinutesClient(dayAct.cityId, cityId);
    if (roadMins >= 240) {
      const avail = getAvailableTimeSlotsForDay({
        existingItems: activeItems,
        date: params.date,
        cityId,
        category: params.candidateCategory,
        durationMinutes: Math.max(30, Number(params.candidateDurationMinutes || 90)),
        folderStartDate: params.folderStartDate,
        folderEndDate: params.folderEndDate,
        arrivalFlightTime: params.arrivalFlightTime,
        returnFlightTime: params.returnFlightTime,
        excludeItemId: params.excludeItemId,
      });
      if (avail.length === 0) {
        return {
          compatible: false,
          roadMinutes: roadMins,
          conflictingCityId: dayAct.cityId,
          reason: `Aucun créneau disponible le ${params.date} avec ~${Math.round((roadMins / 60) * 10) / 10} h de route depuis ${dayAct.cityId}.`,
        };
      }
    }
  }

  return { compatible: true, roadMinutes: 0 };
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

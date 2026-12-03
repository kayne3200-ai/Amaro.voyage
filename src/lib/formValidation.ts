import type { CurrencyCode } from '../types/amaro';

export interface FieldValidationResult<T = string> {
  valid: boolean;
  value?: T;
  error?: string;
}

export interface StayBudgetPolicy {
  minPerTravelerDayXof: number;
  maxPerTravelerDayXof: number;
  maxStayNights: number;
  maxTravelers: number;
  minAdvanceDays: number;
}

export const DEFAULT_CI_VALIDATION_POLICY: StayBudgetPolicy = {
  minPerTravelerDayXof: 15_000,
  maxPerTravelerDayXof: 1_500_000,
  maxStayNights: 60,
  maxTravelers: 30,
  minAdvanceDays: 1,
};

export function getTodayIso(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const baseMs = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) {
    return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  }
  return new Date(baseMs + days * 86_400_000).toISOString().slice(0, 10);
}

export function getDefaultStayDates(
  minAdvanceDays: number = DEFAULT_CI_VALIDATION_POLICY.minAdvanceDays,
  defaultNights: number = 5,
  nowMs: number = Date.now()
): { arrivalDate: string; departureDate: string } {
  const today = getTodayIso(nowMs);
  const startOffset = Math.max(Math.max(1, Math.round(minAdvanceDays)), 3);
  const arrivalDate = addDaysIso(today, startOffset);
  const departureDate = addDaysIso(arrivalDate, Math.max(1, Math.round(defaultNights)));
  return { arrivalDate, departureDate };
}

export function isRealCalendarIsoDate(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function computeStayNights(arrivalDate: string, departureDate: string): number {
  if (!isRealCalendarIsoDate(arrivalDate) || !isRealCalendarIsoDate(departureDate)) return 0;
  const startMs = Date.parse(`${arrivalDate}T00:00:00Z`);
  const endMs = Date.parse(`${departureDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
  return Math.round((endMs - startMs) / 86_400_000);
}

export function computeStayInclusiveDays(arrivalDate: string, departureDate: string): number {
  const nights = computeStayNights(arrivalDate, departureDate);
  return nights > 0 ? nights + 1 : 0;
}

const DANGEROUS_HTML_RE =
  /<\s*\/?\s*[a-z!][^>]*>|javascript\s*:|data\s*:\s*text\/html|on(?:click|error|load|mouseover|focus)\s*=/i;

export function sanitizePlainText(
  raw: unknown,
  options: {
    fieldLabel: string;
    minLength?: number;
    maxLength?: number;
    required?: boolean;
    example?: string;
    rejectUnsafeMarkup?: boolean;
  }
): FieldValidationResult<string> {
  const maxLength = Math.max(1, options.maxLength ?? 500);
  const minLength = Math.max(0, options.minLength ?? 0);
  const strRaw = String(raw ?? '');
  // Strip invisible ASCII control chars except newline/tab
  const noCtrl = strRaw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();

  if (options.rejectUnsafeMarkup !== false && DANGEROUS_HTML_RE.test(noCtrl)) {
    return {
      valid: false,
      error: `Les balises HTML ou scripts sont interdits dans « ${options.fieldLabel} ». Saisissez uniquement du texte simple${options.example ? ` (${options.example})` : ''}.`,
    };
  }

  // Defensive angle-bracket stripping for plain-text storage
  const cleaned = noCtrl.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

  if (options.required && cleaned.length === 0) {
    return {
      valid: false,
      error: `Le champ « ${options.fieldLabel} » est obligatoire${options.example ? ` (${options.example})` : ''}.`,
    };
  }

  if (cleaned.length > 0 && minLength > 0 && cleaned.length < minLength) {
    return {
      valid: false,
      error: `« ${options.fieldLabel} » doit contenir au moins ${minLength} caractères${options.example ? ` (${options.example})` : ''}.`,
    };
  }

  if (cleaned.length > maxLength) {
    return {
      valid: false,
      error: `« ${options.fieldLabel} » ne doit pas dépasser ${maxLength} caractères (actuellement ${cleaned.length}).`,
    };
  }

  return { valid: true, value: cleaned };
}

export function validateHumanName(
  raw: unknown,
  fieldLabel = 'Nom et prénom',
  required = true
): FieldValidationResult<string> {
  const base = sanitizePlainText(raw, {
    fieldLabel,
    minLength: required ? 2 : 0,
    maxLength: 80,
    required,
    example: 'Ex. : Koné Awa',
  });
  if (!base.valid) return base;
  const val = base.value || '';
  if (!val && !required) return { valid: true, value: '' };

  if (/\d/.test(val)) {
    return {
      valid: false,
      error: `« ${fieldLabel} » ne doit pas contenir de chiffres. Saisissez uniquement des lettres (ex. : Koné Awa).`,
    };
  }

  // Allow Unicode letters, spaces, apostrophes (straight/curly), hyphens, periods after initials
  if (!/^[\p{L}\s''’.\-]{2,80}$/u.test(val)) {
    return {
      valid: false,
      error: `« ${fieldLabel} » contient des symboles non autorisés. Utilisez uniquement des lettres, espaces ou tirets (ex. : Koné Awa).`,
    };
  }

  return { valid: true, value: val };
}

export function validateEmailAddress(
  raw: unknown,
  required = true
): FieldValidationResult<string> {
  const base = sanitizePlainText(raw, {
    fieldLabel: 'Adresse e-mail',
    maxLength: 190,
    required,
    example: 'Ex. : awa.kone@exemple.ci',
  });
  if (!base.valid) return base;
  const val = (base.value || '').toLowerCase();
  if (!val && !required) return { valid: true, value: '' };

  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(val) || val.includes('..')) {
    return {
      valid: false,
      error:
        'Adresse e-mail invalide. Vérifiez la présence du « @ » et du domaine (ex. : awa.kone@exemple.ci).',
    };
  }

  return { valid: true, value: val };
}

export function validatePhoneCiOrIntl(
  raw: unknown,
  required = false
): FieldValidationResult<string> {
  const textRes = sanitizePlainText(raw, {
    fieldLabel: 'Numéro de téléphone',
    maxLength: 32,
    required,
    example: 'Ex. : +225 07 01 02 03 04',
  });
  if (!textRes.valid) return textRes;
  const rawStr = textRes.value || '';
  if (!rawStr && !required) return { valid: true, value: '' };

  let normalized = rawStr.replace(/[\s\-().]/g, '');
  if (normalized.startsWith('00')) {
    normalized = `+${normalized.slice(2)}`;
  }

  if (normalized.startsWith('+225')) {
    const national = normalized.slice(4);
    if (!/^\d{10}$/.test(national)) {
      return {
        valid: false,
        error:
          'Numéro ivoirien invalide : indiquez 10 chiffres après +225 (ex. : +225 07 01 02 03 04).',
      };
    }
    return { valid: true, value: normalized };
  }

  // Reject local 10-digit CI mobile without +225 explicitly so user enters +225
  if (/^\d+$/.test(normalized)) {
    return {
      valid: false,
      error:
        'Indiquez l’indicatif du pays devant le numéro (ex. : +225 07 01 02 03 04 pour la Côte d’Ivoire, ou +33 6 12 34 56 78).',
    };
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return {
      valid: false,
      error:
        'Numéro de téléphone invalide. Utilisez le format international avec indicatif (ex. : +225 07 01 02 03 04 ou +33 6 12 34 56 78).',
    };
  }

  return { valid: true, value: normalized };
}

export function validateTransactionRef(raw: unknown): FieldValidationResult<string> {
  const base = sanitizePlainText(raw, {
    fieldLabel: 'Référence de transaction',
    minLength: 4,
    maxLength: 60,
    required: true,
    example: 'Ex. : WAVE-CI-849201',
  });
  if (!base.valid) return base;
  const val = base.value || '';
  if (!/^[a-zA-Z0-9._\-\/]{4,60}$/.test(val)) {
    return {
      valid: false,
      error:
        'La référence ne doit contenir que des lettres, chiffres, tirets ou points, sans espaces ni symboles spéciaux (ex. : WAVE-CI-849201).',
    };
  }
  return { valid: true, value: val };
}

export function validateTimeHhMm(
  raw: unknown,
  fieldLabel = 'Heure'
): FieldValidationResult<string> {
  const clean = String(raw ?? '').trim();
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(clean)) {
    return {
      valid: false,
      error: `Heure invalide pour « ${fieldLabel} ». Utilisez le sélecteur au format HH:MM (ex. : 14:30).`,
    };
  }
  return { valid: true, value: clean };
}

export function validateStayDates(params: {
  arrivalDate: string;
  departureDate: string;
  minAdvanceDays?: number;
  maxStayNights?: number;
  nowMs?: number;
}): {
  valid: boolean;
  nights: number;
  days: number;
  errors: { arrivalDate?: string; departureDate?: string };
} {
  const nowMs = params.nowMs ?? Date.now();
  const todayIso = getTodayIso(nowMs);
  const minAdvanceDays = Math.max(
    0,
    Math.round(params.minAdvanceDays ?? DEFAULT_CI_VALIDATION_POLICY.minAdvanceDays)
  );
  const maxStayNights = Math.max(
    1,
    Math.round(params.maxStayNights ?? DEFAULT_CI_VALIDATION_POLICY.maxStayNights)
  );
  const minAllowedIso = addDaysIso(todayIso, minAdvanceDays);
  const exampleStart = addDaysIso(todayIso, Math.max(minAdvanceDays, 3));
  const exampleEnd = addDaysIso(exampleStart, 4);

  const errors: { arrivalDate?: string; departureDate?: string } = {};
  const arr = String(params.arrivalDate || '').trim();
  const dep = String(params.departureDate || '').trim();

  if (!isRealCalendarIsoDate(arr)) {
    errors.arrivalDate = `Choisissez une date d’arrivée valide avec le calendrier (ex. : ${exampleStart}).`;
  } else if (arr < todayIso) {
    errors.arrivalDate = `La date d’arrivée (${arr}) ne peut pas être dans le passé. Choisissez une date à partir du ${minAllowedIso} (ex. : ${exampleStart}).`;
  } else if (arr < minAllowedIso) {
    errors.arrivalDate = `L’arrivée doit respecter le délai minimum de ${minAdvanceDays} jour(s) avant le séjour. Choisissez au plus tôt le ${minAllowedIso} (ex. : ${exampleStart}).`;
  }

  if (!isRealCalendarIsoDate(dep)) {
    errors.departureDate = `Choisissez une date de départ valide avec le calendrier (ex. : ${exampleEnd}).`;
  } else if (!errors.arrivalDate) {
    if (dep <= arr) {
      errors.departureDate = `La date de départ doit être après l’arrivée (${arr}) pour compter au moins 1 nuit (ex. : ${addDaysIso(arr, 3)}).`;
    } else {
      const nights = computeStayNights(arr, dep);
      if (nights > maxStayNights) {
        errors.departureDate = `La durée maximale par dossier est de ${maxStayNights} nuits (vous avez saisi ${nights} nuits). Raccourcissez le séjour ou créez un second dossier.`;
      }
    }
  }

  const nights = computeStayNights(arr, dep);
  return {
    valid: !errors.arrivalDate && !errors.departureDate,
    nights,
    days: nights > 0 ? nights + 1 : 0,
    errors,
  };
}

export function validateFlightTimesCoherence(params: {
  arrivalDate: string;
  departureDate: string;
  arrivalTime: string;
  departureTime: string;
}): {
  valid: boolean;
  errors: { arrivalTime?: string; departureTime?: string };
} {
  const errors: { arrivalTime?: string; departureTime?: string } = {};
  const arrRes = validateTimeHhMm(params.arrivalTime, 'Heure d’atterrissage');
  const depRes = validateTimeHhMm(params.departureTime, 'Heure de vol retour');
  if (!arrRes.valid) errors.arrivalTime = arrRes.error;
  if (!depRes.valid) errors.departureTime = depRes.error;

  if (
    !errors.arrivalTime &&
    !errors.departureTime &&
    isRealCalendarIsoDate(params.arrivalDate) &&
    isRealCalendarIsoDate(params.departureDate)
  ) {
    const arrMs = Date.parse(`${params.arrivalDate}T${arrRes.value}:00Z`);
    const depMs = Date.parse(`${params.departureDate}T${depRes.value}:00Z`);
    const diffHours = (depMs - arrMs) / 3_600_000;
    // If departure is the very next day (1 night) and total elapsed time < 6h (e.g. arrive 23:00, depart 02:00 next morning)
    if (diffHours < 6) {
      errors.departureTime =
        'L’heure de vol retour est trop proche de votre heure d’atterrissage (prévoyez au moins 6 h entre l’arrivée et le vol retour, dont 3 h de marge aéroport ; ex. : 18:30).';
    }
  }

  return { valid: !errors.arrivalTime && !errors.departureTime, errors };
}

export function validateTravelersBreakdown(params: {
  travelersCount: number;
  adultsCount?: number;
  childrenCount?: number;
  maxTravelers?: number;
}): {
  valid: boolean;
  travelersCount: number;
  adultsCount: number;
  childrenCount: number;
  errors: { travelersCount?: string; adultsCount?: string; childrenCount?: string };
} {
  const maxTravelers = Math.max(
    1,
    Math.round(params.maxTravelers ?? DEFAULT_CI_VALIDATION_POLICY.maxTravelers)
  );
  const errors: { travelersCount?: string; adultsCount?: string; childrenCount?: string } = {};

  const totalRaw = Number(params.travelersCount);
  const hasSplit = params.adultsCount !== undefined || params.childrenCount !== undefined;

  if (!Number.isInteger(totalRaw) || totalRaw < 1) {
    errors.travelersCount =
      'Indiquez un nombre entier d’au moins 1 voyageur (ex. : 2 voyageurs).';
  } else if (totalRaw > maxTravelers) {
    errors.travelersCount = `Maximum ${maxTravelers} voyageurs par dossier standard. Contactez la conciergerie AMARO pour un groupe plus grand (ex. : 6 voyageurs).`;
  }

  let adults = totalRaw;
  let children = 0;

  if (hasSplit) {
    const aRaw = Number(params.adultsCount ?? 0);
    const cRaw = Number(params.childrenCount ?? 0);
    if (!Number.isInteger(aRaw) || aRaw < 1) {
      errors.adultsCount = 'Il doit y avoir au moins 1 adulte responsable (ex. : 2 adultes).';
    }
    if (!Number.isInteger(cRaw) || cRaw < 0) {
      errors.childrenCount = 'Le nombre d’enfants doit être un entier positif ou nul (ex. : 0 ou 2).';
    }
    if (!errors.adultsCount && !errors.childrenCount) {
      adults = aRaw;
      children = cRaw;
      const sum = aRaw + cRaw;
      if (sum > maxTravelers) {
        errors.travelersCount = `Le total adultes + enfants (${sum}) dépasse le maximum de ${maxTravelers} voyageurs.`;
      } else if (Number.isInteger(totalRaw) && totalRaw >= 1 && sum !== totalRaw) {
        errors.childrenCount = `Incohérence : ${aRaw} adulte(s) + ${cRaw} enfant(s) = ${sum}, ce qui ne correspond pas au total de ${totalRaw} voyageur(s).`;
      }
    }
  }

  return {
    valid: !errors.travelersCount && !errors.adultsCount && !errors.childrenCount,
    travelersCount: Number.isInteger(totalRaw) ? totalRaw : 1,
    adultsCount: adults,
    childrenCount: children,
    errors,
  };
}

export function computeAutoDailyBudget(totalBudget: number, daysCount: number): number {
  const cleanTotal = Math.round(Number(totalBudget || 0));
  const cleanDays = Math.max(1, Math.round(Number(daysCount || 1)));
  if (cleanTotal <= 0) return 0;
  return Math.floor(cleanTotal / cleanDays);
}

export function validateBudgetCoherence(params: {
  totalBudget: number;
  dailyBudget?: number;
  daysCount: number;
  travelersCount: number;
  currency?: CurrencyCode | string;
  minPerTravelerDayXof?: number;
  maxPerTravelerDayXof?: number;
  enforceRealisticRange?: boolean;
}): {
  valid: boolean;
  totalBudget: number;
  dailyBudget: number;
  errors: { totalBudget?: string; dailyBudget?: string };
} {
  const errors: { totalBudget?: string; dailyBudget?: string } = {};
  const days = Math.max(1, Math.round(Number(params.daysCount || 1)));
  const travelers = Math.max(1, Math.round(Number(params.travelersCount || 1)));
  const currency = String(params.currency || 'XOF').toUpperCase();
  const unitLabel = currency === 'XOF' ? 'FCFA' : currency;

  const totalRaw = Number(params.totalBudget);
  if (!Number.isFinite(totalRaw) || !Number.isInteger(totalRaw) || totalRaw <= 0) {
    errors.totalBudget = `Le budget total doit être un montant entier positif supérieur à 0 ${unitLabel} (ex. : 350 000 FCFA).`;
    return { valid: false, totalBudget: 0, dailyBudget: 0, errors };
  }

  const minRateXof = Math.max(
    1_000,
    Math.round(
      params.minPerTravelerDayXof ?? DEFAULT_CI_VALIDATION_POLICY.minPerTravelerDayXof
    )
  );
  const maxRateXof = Math.max(
    minRateXof,
    Math.round(
      params.maxPerTravelerDayXof ?? DEFAULT_CI_VALIDATION_POLICY.maxPerTravelerDayXof
    )
  );

  // Convert indicative bounds when non-XOF currency is selected
  const factor = currency === 'EUR' ? 655.957 : currency === 'USD' ? 605 : 1;
  const totalInXof = Math.round(totalRaw * factor);
  const minAllowedTotalXof = minRateXof * travelers * days;
  const maxAllowedTotalXof = maxRateXof * travelers * days;

  if (params.enforceRealisticRange !== false) {
    if (totalInXof < minAllowedTotalXof) {
      const minInCurrency = Math.ceil(minAllowedTotalXof / factor);
      const exSuggested = Math.ceil((minRateXof * 2 * travelers * days) / factor);
      errors.totalBudget = `Budget trop bas pour ${travelers} voyageur(s) sur ${days} jour(s) en Côte d’Ivoire : minimum réaliste ${minInCurrency.toLocaleString('fr-FR')} ${unitLabel} (${minRateXof.toLocaleString('fr-FR')} FCFA/voyageur/jour). Ex. : ${exSuggested.toLocaleString('fr-FR')} ${unitLabel}.`;
    } else if (totalInXof > maxAllowedTotalXof) {
      const maxInCurrency = Math.floor(maxAllowedTotalXof / factor);
      errors.totalBudget = `Budget total anormalement élevé (${totalRaw.toLocaleString('fr-FR')} ${unitLabel} pour ${days} jour(s)). Plafond standard : ${maxInCurrency.toLocaleString('fr-FR')} ${unitLabel}. Contactez la conciergerie VIP pour un budget sur mesure.`;
    }
  }

  const computedDaily = computeAutoDailyBudget(totalRaw, days);
  let effectiveDaily = computedDaily;

  if (params.dailyBudget !== undefined) {
    const dailyRaw = Number(params.dailyBudget);
    if (!Number.isFinite(dailyRaw) || !Number.isInteger(dailyRaw) || dailyRaw <= 0) {
      errors.dailyBudget = `Le budget par jour doit être un montant entier positif supérieur à 0 ${unitLabel} (ex. : ${computedDaily.toLocaleString('fr-FR')} ${unitLabel}).`;
    } else if (dailyRaw * days > totalRaw) {
      const projectedTotal = dailyRaw * days;
      errors.dailyBudget = `Incohérence budgétaire : ${dailyRaw.toLocaleString('fr-FR')} ${unitLabel}/jour × ${days} jours = ${projectedTotal.toLocaleString('fr-FR')} ${unitLabel}, ce qui dépasse votre budget total de ${totalRaw.toLocaleString('fr-FR')} ${unitLabel}. Pour ce total sur ${days} jours, le budget journalier est de ${computedDaily.toLocaleString('fr-FR')} ${unitLabel}.`;
    } else {
      effectiveDaily = dailyRaw;
    }
  }

  return {
    valid: !errors.totalBudget && !errors.dailyBudget,
    totalBudget: totalRaw,
    dailyBudget: effectiveDaily,
    errors,
  };
}

export function validatePositiveExpenseAmount(
  raw: unknown,
  currency: CurrencyCode | string = 'XOF',
  folderTotalBudget?: number
): FieldValidationResult<number> {
  const num = Number(raw);
  const unit = String(currency || 'XOF').toUpperCase() === 'XOF' ? 'FCFA' : String(currency);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    return {
      valid: false,
      error: `Le montant doit être un entier positif supérieur à 0 ${unit} (ex. : 15 000 ${unit}).`,
    };
  }
  const cleanFolderBudget = Number(folderTotalBudget || 0);
  if (Number.isFinite(cleanFolderBudget) && cleanFolderBudget > 0 && num > cleanFolderBudget) {
    return {
      valid: false,
      error: `Incohérence budgétaire : cette dépense (${num.toLocaleString('fr-FR')} ${unit}) dépasse le budget total de votre dossier (${cleanFolderBudget.toLocaleString('fr-FR')} ${unit}). Augmentez d’abord votre budget total ou saisissez un montant cohérent (ex. : 15 000 ${unit}).`,
    };
  }
  if (num > 50_000_000) {
    return {
      valid: false,
      error: `Montant trop élevé (maximum 50 000 000 ${unit} par dépense).`,
    };
  }
  return { valid: true, value: num };
}

export function validateAccommodationRoomCount(
  travelersCount: number,
  roomsCount: number
): FieldValidationResult<number> {
  const travelers = Math.max(1, Math.round(Number(travelersCount || 1)));
  const rooms = Math.max(0, Math.round(Number(roomsCount || 0)));
  const minRooms = travelers <= 5 ? 1 : Math.ceil(travelers / 5);
  if (rooms < 1) {
    return {
      valid: false,
      error: 'Sélectionnez au moins 1 chambre pour votre hébergement.',
    };
  }
  if (rooms < minRooms) {
    return {
      valid: false,
      error: `Pour ${travelers} voyageurs, il faut au minimum ${minRooms} chambres (1 chambre est acceptée de 1 à 5 personnes ; ex. : ${minRooms} chambres).`,
    };
  }
  return { valid: true, value: rooms };
}

export function validateRoomOrVehicleCapacity(params: {
  travelersCount: number;
  selectedUnitsCapacity: number;
  selectedUnitsCount?: number;
  category: 'accommodation' | 'transport' | string;
}): FieldValidationResult<number> {
  const travelers = Math.max(1, Math.round(params.travelersCount || 1));
  const cap = Math.max(0, Math.round(params.selectedUnitsCapacity || 0));
  if (params.category === 'transport') {
    // Point 1: nombre de voitures libre, aucune règle X personnes par voiture
    return { valid: true, value: Math.max(1, cap) };
  }
  if (params.category === 'accommodation') {
    if (params.selectedUnitsCount !== undefined) {
      return validateAccommodationRoomCount(travelers, params.selectedUnitsCount);
    }
    if (travelers <= 5 && cap >= 1) {
      return { valid: true, value: cap };
    }
    const minRooms = Math.ceil(travelers / 5);
    if (cap < travelers && minRooms >= 2) {
      return {
        valid: false,
        error: `Pour ${travelers} voyageurs, sélectionnez au minimum ${minRooms} chambres (1 chambre est acceptée de 1 à 5 personnes ; ex. : ${minRooms} chambres).`,
      };
    }
    return { valid: true, value: cap };
  }
  if (cap < travelers) {
    return {
      valid: false,
      error: `Capacité insuffisante : vos places sélectionnées couvrent ${cap} personne(s) pour ${travelers} voyageur(s).`,
    };
  }
  return { valid: true, value: cap };
}

export function validateDateWithinStayOrFuture(params: {
  date: string;
  stayStartDate?: string;
  stayEndDate?: string;
  nowMs?: number;
}): FieldValidationResult<string> {
  const d = String(params.date || '').trim();
  const todayIso = getTodayIso(params.nowMs);
  if (!isRealCalendarIsoDate(d)) {
    return {
      valid: false,
      error: `Date invalide. Utilisez le calendrier au format AAAA-MM-JJ (ex. : ${addDaysIso(todayIso, 3)}).`,
    };
  }
  if (d < todayIso) {
    return {
      valid: false,
      error: `La date (${d}) ne peut pas être dans le passé (ex. : ${addDaysIso(todayIso, 3)}).`,
    };
  }
  if (
    params.stayStartDate &&
    isRealCalendarIsoDate(params.stayStartDate) &&
    d < params.stayStartDate
  ) {
    return {
      valid: false,
      error: `La date (${d}) est avant votre arrivée prévue (${params.stayStartDate}). Choisissez une date entre le ${params.stayStartDate} et le ${params.stayEndDate || params.stayStartDate}.`,
    };
  }
  if (
    params.stayEndDate &&
    isRealCalendarIsoDate(params.stayEndDate) &&
    d > params.stayEndDate
  ) {
    return {
      valid: false,
      error: `La date (${d}) dépasse votre départ prévu (${params.stayEndDate}). Choisissez une date entre le ${params.stayStartDate || todayIso} et le ${params.stayEndDate}.`,
    };
  }
  return { valid: true, value: d };
}

export function toSafeExternalUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s || s.length > 2048 || /[\x00-\x1F\x7F]/.test(s)) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function isSafeImageDataUrl(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/i.test(s) && s.length <= 500_000) {
    return true;
  }
  return toSafeExternalUrl(s) !== null;
}


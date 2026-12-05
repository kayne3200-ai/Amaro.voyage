import crypto from 'crypto';
import type {
  CurrencyCode,
  PartnerActivationLevel,
  PhotoIndicatorType,
  ProviderOfferDoc,
  ServiceCategory,
  TransportScope,
} from '../types/amaro';
import { checkTransportCoverageConflict } from '../lib/scheduleSlotHelper';
import { BENIN_ACCOMMODATIONS_DIRECTORY } from '../data/beninAccommodations';
import {
  BENIN_SERVICES_DIRECTORY,
  BENIN_TOURIST_SITES_DIRECTORY,
} from '../data/beninSitesAndServices';
import { COTE_DIVOIRE_PUBLIC_DIRECTORY } from '../data/coteDivoireRegistry';
import {
  EXTENDED_PUBLIC_DIRECTORY,
  LOT1_CATALOGUE_A,
  LOT1_CATALOGUE_B,
  LOT2_CATALOGUE_A,
  LOT2_CATALOGUE_B,
  TOP_AFRICA_PUBLIC_DIRECTORY,
  TOP_EUROPE_PUBLIC_DIRECTORY,
  TOP_EUROPE_PART2_PUBLIC_DIRECTORY,
  TOP_ASIA_PUBLIC_DIRECTORY,
  TOP_ASIA_PART2_PUBLIC_DIRECTORY,
  TOP_AMERICAS_PUBLIC_DIRECTORY,
  TOP_AMERICAS_PART2_PUBLIC_DIRECTORY,
} from '../data/amaroRegistry';
import {
  DEFAULT_CIRCUIT_A_FEE_CONFIG,
  INDICATIVE_RATES_PER_EUR,
  calculateCircuitAFee,
} from '../lib/offerEngine';

export const BCEAO_EUR_TO_XOF = 655.957;

export interface ServerServiceRecord {
  id: string;
  providerId: string;
  ownerId: string;
  title: string;
  category: ServiceCategory;
  countryCode: string;
  cityId: string;
  address?: string;
  priceAmount: number;
  priceKnown?: boolean;
  priceRangeNote?: string;
  currency: CurrencyCode | string;
  durationMinutes: number;
  capacity: number;
  status: 'draft' | 'published' | 'archived';
  dataOrigin: 'verified_partner' | 'pending_verification' | 'public_directory' | 'demo_test';
  activationLevel?: PartnerActivationLevel;
  pilotConventionSigned?: boolean;
  cancellationPolicy?: string;
  coveredCities?: string[];
  blockedDates?: string[];
  providerResponseHours?: number;
  roomTypes?: string[];
  amenities?: string[];
  languagesSpoken?: string[];
  unitTariffs?: Array<{ unitLabel: string; priceAmount: number; capacity?: number }>;
  sourceName?: string;
  sourceUrl?: string;
  verifiedAt?: string;
  websiteUrl?: string;
  contactPhone?: string;
  description?: string;
  customPhotoUrl?: string;
  photoSource?: string;
  photoVerified?: boolean;
  photoIndicator?: PhotoIndicatorType;
  verificationStatus?: 'verified' | 'partially_verified' | 'to_confirm' | 'unverified';
  structuredOffers?: ProviderOfferDoc[];
  closedWeekdays?: number[];
  openSeasons?: string[];
  openingHours?: string;
  availabilityStatus?: 'confirmed' | 'a_confirmer';
}

export interface ServerPilotStockRecord {
  id: string;
  pilotId: string;
  serviceId: string;
  providerId: string;
  providerOwnerId: string;
  category: 'accommodation' | 'transport';
  cityId: string;
  unitCode: string;
  unitLabel: string;
  capacity: number;
  baggageCapacity: number;
  withDriver: boolean;
  pickupAndCoverageZone: string;
  startDate: string;
  endDate: string;
  totalUnits: number;
  bookedUnits: number;
  contractualPrice: number;
  currency: CurrencyCode;
  cancellationRules: string;
  instantBookingAgreed: boolean;
  settlementMode: 'pay_on_arrival_agreed' | 'online_gateway_required';
  confirmationSource: string;
  expiresAt: string;
  status: 'active' | 'paused' | 'expired';
}

export interface ServerSystemSetting {
  countryCode: string;
  commissionPercent: number;
  serviceFeeFlat: number;
  serviceFeeCap?: number;
  taxPercent: number;
  currency: CurrencyCode;
  partnerCommissionPercent?: number;
  attributionWindowDays?: number;
  attributionModel?: 'first_touch' | 'last_touch';
  partnerMarginPercent?: number;
  directoryMarginPercent?: number;
  dossierFeeXof?: number;
  dossierVerificationHours?: number;
  providerResponseHours?: number;
  balancePaymentHours?: number;
  minAdvanceHours?: number;
  minBookingAdvanceDays?: number;
  maxStayNights?: number;
  maxTravelersPerFolder?: number;
  ciBudgetMinPerTravelerDayXof?: number;
  ciBudgetMaxPerTravelerDayXof?: number;
  dossierFeeDeadlineHours?: number;
  maxPendingPaymentFolders?: number;
  abandonmentRiskThreshold?: number;
  alternativeBudgetTolerancePercent?: number;
  maxVisitsCityChangeDay?: number;
  maxVisitsSameCityDay?: number;
  freeTimeBlocksPerDay?: number;
  includeDossierFeeInAffiliateBase?: boolean;
  localContributionPercent?: number;
  localContributionLabel?: string;
  amaroMobileMoneyNumber?: string;
  amaroMobileMoneyHolder?: string;
  amaroWhatsappNumber?: string;
  supportWhatsappNumber?: string;
  legalCompanyName?: string;
  legalRccm?: string;
  legalIfu?: string;
  legalAddress?: string;
  legalContact?: string;
  waveNumber?: string;
  orangeMoneyNumber?: string;
  mtnMoneyNumber?: string;
  vaultKeyConfirmedByOwner?: boolean;
  financialRetentionDuration?: string;
  termsVersion?: string;
  conventionVersion?: string;
  includeDemoData?: boolean;
  amaroFeePercent?: number;
  amaroFeeFixed?: number;
  amaroFeeCap?: number;
  amaroFeeRounding?: number;
  tvaActive?: boolean;
  tvaRate?: number;
  photoRegistryOverrides?: Record<
    string,
    {
      indicator?: PhotoIndicatorType;
      sourceAndLicense?: string;
    }
  >;
  countryOperationalStates?: Record<
    string,
    'ouvert' | 'ouvert_admin_seulement' | 'bientot' | 'cache'
  >;
}

export interface ScheduleSlot {
  id?: string;
  serviceId?: string;
  providerId?: string;
  serviceTitle: string;
  category: ServiceCategory;
  cityId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  checkOutDate?: string;
  transportScope?: TransportScope;
  isFreeTimeBlock?: boolean;
}

export const OFFICIAL_DEMO_SERVICES: Readonly<Record<string, ServerServiceRecord>> = Object.freeze({
  'demo-cotonou-lodging-1': {
    id: 'demo-cotonou-lodging-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Résidence Côtière Haie Vive',
    category: 'accommodation',
    countryCode: 'BJ',
    cityId: 'cotonou',
    priceAmount: 45000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 720,
    capacity: 2,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-calavi-site-1': {
    id: 'demo-calavi-site-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Traversée Culturelle du Lac Nokoué',
    category: 'site',
    countryCode: 'BJ',
    cityId: 'abomey-calavi',
    priceAmount: 18000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 180,
    capacity: 6,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-cotonou-dining-1': {
    id: 'demo-cotonou-dining-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Table Gastronomique Saveurs du Golfe',
    category: 'restaurant',
    countryCode: 'BJ',
    cityId: 'cotonou',
    priceAmount: 15000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 120,
    capacity: 4,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-parakou-craft-1': {
    id: 'demo-parakou-craft-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Atelier Tissage Traditionnel du Borgou',
    category: 'shopping',
    countryCode: 'BJ',
    cityId: 'parakou',
    priceAmount: 12000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 90,
    capacity: 8,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-cotonou-transport-1': {
    id: 'demo-cotonou-transport-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Véhicule Climatisé avec Chauffeur Liaison Sud-Nord',
    category: 'transport',
    countryCode: 'BJ',
    cityId: 'cotonou',
    priceAmount: 35000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 240,
    capacity: 4,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-calavi-translation-1': {
    id: 'demo-calavi-translation-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Interprète Culturel Français · Anglais · Fon',
    category: 'translation',
    countryCode: 'BJ',
    cityId: 'abomey-calavi',
    priceAmount: 20000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 180,
    capacity: 5,
    status: 'published',
    dataOrigin: 'demo_test',
  },
  'demo-cotonou-wellness-1': {
    id: 'demo-cotonou-wellness-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Espace Détente & Soins Karité Atlantique',
    category: 'wellness',
    countryCode: 'BJ',
    cityId: 'cotonou',
    priceAmount: 22000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 90,
    capacity: 2,
    status: 'published',
    dataOrigin: 'demo_test',
  },
});

const SERVER_BENIN_PUBLIC_DIRECTORY = [
  ...BENIN_ACCOMMODATIONS_DIRECTORY,
  ...BENIN_TOURIST_SITES_DIRECTORY,
  ...BENIN_SERVICES_DIRECTORY,
  ...COTE_DIVOIRE_PUBLIC_DIRECTORY,
  ...EXTENDED_PUBLIC_DIRECTORY,
  ...TOP_AFRICA_PUBLIC_DIRECTORY,
  ...TOP_EUROPE_PUBLIC_DIRECTORY,
  ...TOP_EUROPE_PART2_PUBLIC_DIRECTORY,
  ...TOP_ASIA_PUBLIC_DIRECTORY,
  ...TOP_ASIA_PART2_PUBLIC_DIRECTORY,
  ...TOP_AMERICAS_PUBLIC_DIRECTORY,
  ...TOP_AMERICAS_PART2_PUBLIC_DIRECTORY,
  ...LOT1_CATALOGUE_A,
  ...LOT1_CATALOGUE_B,
  ...LOT2_CATALOGUE_A,
  ...LOT2_CATALOGUE_B,
];

const builtDirectoryServices: Record<string, ServerServiceRecord> = {
  ...OFFICIAL_DEMO_SERVICES,
};
for (const item of SERVER_BENIN_PUBLIC_DIRECTORY) {
  if (!item.id) continue;
  builtDirectoryServices[item.id] = {
    id: item.id,
    providerId: item.providerId,
    ownerId: item.ownerId || 'manual_concierge',
    title: item.title,
    category: item.category,
    countryCode: item.countryCode || 'BJ',
    cityId: item.cityId,
    address: item.address,
    priceAmount: item.priceKnown === false ? 0 : Number(item.priceAmount ?? 0),
    priceKnown: item.priceKnown !== false,
    priceRangeNote: item.priceRangeNote,
    currency: item.currency || 'XOF',
    durationMinutes: Math.max(15, Number(item.durationMinutes || 90)),
    capacity: Math.max(1, Number(item.capacity || 4)),
    status: item.status || 'published',
    dataOrigin: item.dataOrigin || 'public_directory',
    coveredCities: item.coveredCities,
    roomTypes: item.roomTypes,
    amenities: item.amenities,
    languagesSpoken: item.languagesSpoken,
    unitTariffs: item.unitTariffs,
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    verifiedAt: item.verifiedAt,
    websiteUrl: item.websiteUrl,
    contactPhone: item.contactPhone,
    structuredOffers: item.structuredOffers,
  };
}

export const OFFICIAL_PUBLIC_AND_DEMO_SERVICES: Readonly<Record<string, ServerServiceRecord>> =
  Object.freeze(builtDirectoryServices);

export function resolveEffectiveMarginPercent(
  setting: ServerSystemSetting,
  dataOrigin?: ServerServiceRecord['dataOrigin']
): number {
  if (dataOrigin === 'verified_partner') {
    if (typeof setting.partnerMarginPercent === 'number') {
      return setting.partnerMarginPercent;
    }
    return typeof setting.commissionPercent === 'number' ? setting.commissionPercent : 10;
  }
  if (typeof setting.amaroFeePercent === 'number') {
    return setting.amaroFeePercent;
  }
  if (typeof setting.directoryMarginPercent === 'number') {
    return setting.directoryMarginPercent;
  }
  return 6;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  return Number.isFinite(parsed);
}

export function isValidTimeHhMm(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map((n) => Number(n));
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function parseMinutes(hhmm: string): number {
  const [h, m] = String(hhmm || '09:00')
    .split(':')
    .map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

export function formatMinutesHhMm(totalMinutes: number): string {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = String(Math.floor(norm / 60)).padStart(2, '0');
  const m = String(norm % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function roundCurrencyAmount(val: number, cur: CurrencyCode): number {
  const zeroDecimal = new Set(['XOF', 'XAF', 'JPY', 'KRW', 'VND', 'NGN', 'CLP', 'COP', 'PYG', 'IDR', 'UGX', 'TZS', 'RWF', 'MGA', 'GNF']);
  return zeroDecimal.has(String(cur).toUpperCase()) ? Math.round(val) : Math.round(val * 100) / 100;
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: Record<'EUR' | 'XOF' | 'USD', number>
): number {
  if (from === to) return roundCurrencyAmount(amount, to);
  const merged: Record<string, number> = {
    ...INDICATIVE_RATES_PER_EUR,
    ...rates,
  };
  const fromRate = merged[String(from).toUpperCase()] || 1;
  const toRate = merged[String(to).toUpperCase()] || 1;
  const inEur = amount / fromRate;
  const converted = inEur * toRate;
  return roundCurrencyAmount(converted, to);
}

export function computeAuthoritativeQuote(params: {
  unitPrice: number;
  priceKnown?: boolean;
  participants: number;
  currency: CurrencyCode;
  displayCurrency: CurrencyCode;
  setting: ServerSystemSetting;
  dataOrigin?: ServerServiceRecord['dataOrigin'];
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
  rateSource: string;
  rateStatus: string;
  quotedAt?: string;
  overrideProviderSubtotal?: number;
  hasPriceToVerify?: boolean;
  selectedOffersCount?: number;
}) {
  const {
    unitPrice,
    participants,
    currency,
    displayCurrency,
    setting,
    dataOrigin,
    rates,
    rateSource,
    rateStatus,
  } = params;
  const hasOverride = typeof params.overrideProviderSubtotal === 'number';
  const priceKnown = hasOverride
    ? params.priceKnown !== false && (params.overrideProviderSubtotal || 0) > 0
    : params.priceKnown !== false && unitPrice > 0;
  const effectiveUnitPrice = params.priceKnown === false ? 0 : unitPrice;
  const quotedAt = params.quotedAt || new Date().toISOString();
  const effectiveMarginPercent = resolveEffectiveMarginPercent(setting, dataOrigin);
  const circuitType =
    dataOrigin === 'verified_partner' ? 'circuit_b_partner' : 'circuit_a_directory';

  const rawSubtotal = hasOverride
    ? Math.max(0, Number(params.overrideProviderSubtotal || 0))
    : effectiveUnitPrice * participants;
  const providerPrice = roundCurrencyAmount(rawSubtotal, currency);

  let amaroFee = 0;
  if (circuitType === 'circuit_a_directory') {
    const fixedFee =
      typeof setting.amaroFeeFixed === 'number'
        ? setting.amaroFeeFixed
        : typeof setting.serviceFeeFlat === 'number'
        ? setting.serviceFeeFlat
        : DEFAULT_CIRCUIT_A_FEE_CONFIG.fixedAmount;
    const capAmount =
      typeof setting.amaroFeeCap === 'number'
        ? setting.amaroFeeCap
        : typeof setting.serviceFeeCap === 'number'
        ? setting.serviceFeeCap
        : DEFAULT_CIRCUIT_A_FEE_CONFIG.capAmount;
    const roundingStep =
      typeof setting.amaroFeeRounding === 'number'
        ? setting.amaroFeeRounding
        : DEFAULT_CIRCUIT_A_FEE_CONFIG.roundingStep;
    amaroFee = calculateCircuitAFee(providerPrice, {
      percentRate: effectiveMarginPercent / 100,
      fixedAmount: fixedFee,
      capAmount,
      roundingStep,
    });
  } else {
    const rawCommission =
      (providerPrice * effectiveMarginPercent) / 100 + setting.serviceFeeFlat;
    amaroFee = roundCurrencyAmount(rawCommission, currency);
  }
  const rawTax = ((providerPrice + amaroFee) * setting.taxPercent) / 100;
  const taxAmount = roundCurrencyAmount(rawTax, currency);
  const totalAmount = roundCurrencyAmount(providerPrice + amaroFee + taxAmount, currency);

  const localContribPct = Math.max(0, Number(setting.localContributionPercent || 0));
  const localContributionAmount =
    localContribPct > 0
      ? roundCurrencyAmount((amaroFee * localContribPct) / 100, currency)
      : 0;

  const hasPriceToVerify = Boolean(params.hasPriceToVerify || !priceKnown);

  const pricingSnapshotObj = {
    verifiedByServer: true,
    priceKnown,
    hasPriceToVerify,
    ...(typeof params.selectedOffersCount === 'number'
      ? { selectedOffersCount: params.selectedOffersCount }
      : {}),
    circuitType,
    unitPrice: roundCurrencyAmount(effectiveUnitPrice, currency),
    participants,
    commissionPercent: effectiveMarginPercent,
    serviceFeeFlat: setting.serviceFeeFlat,
    taxPercent: setting.taxPercent,
    localContributionPercent: localContribPct,
    localContributionAmount,
    currency,
    rateStatus,
    quotedAt,
  };

  return {
    verifiedByServer: true,
    priceKnown,
    hasPriceToVerify,
    circuitType,
    effectiveMarginPercent,
    localContributionAmount,
    calculatedAt: quotedAt,
    sourceCurrency: currency,
    displayCurrency,
    pricingSnapshot: JSON.stringify(pricingSnapshotObj),
    rateMetadata: {
      source: rateSource,
      status: rateStatus,
      updatedAt: quotedAt,
    },
    breakdown: {
      providerPrice,
      amaroFee,
      taxAmount,
      totalAmount,
    },
    convertedBreakdown: {
      providerPrice: convertCurrencyAmount(providerPrice, currency, displayCurrency, rates),
      amaroFee: convertCurrencyAmount(amaroFee, currency, displayCurrency, rates),
      taxAmount: convertCurrencyAmount(taxAmount, currency, displayCurrency, rates),
      totalAmount: convertCurrencyAmount(totalAmount, currency, displayCurrency, rates),
    },
  };
}

export function detectClientPriceTampering(
  clientBody: Record<string, unknown>,
  expectedBreakdown: {
    providerPrice: number;
    amaroFee: number;
    taxAmount: number;
    totalAmount: number;
  },
  expectedSetting: ServerSystemSetting,
  unitPrice: number,
  effectiveMarginPercent?: number
): { tampered: boolean; reason?: string } {
  const expectedComm =
    typeof effectiveMarginPercent === 'number'
      ? effectiveMarginPercent
      : expectedSetting.commissionPercent;
  const checks: Array<{ key: string; expected: number }> = [
    { key: 'unitPrice', expected: unitPrice },
    { key: 'priceAmount', expected: unitPrice },
    { key: 'providerPrice', expected: expectedBreakdown.providerPrice },
    { key: 'amaroFee', expected: expectedBreakdown.amaroFee },
    { key: 'taxAmount', expected: expectedBreakdown.taxAmount },
    { key: 'totalAmount', expected: expectedBreakdown.totalAmount },
    { key: 'commissionPercent', expected: expectedComm },
    { key: 'serviceFeeFlat', expected: expectedSetting.serviceFeeFlat },
    { key: 'taxPercent', expected: expectedSetting.taxPercent },
  ];

  for (const { key, expected } of checks) {
    if (clientBody[key] !== undefined && clientBody[key] !== null) {
      const provided = Number(clientBody[key]);
      if (!Number.isFinite(provided) || Math.abs(provided - expected) > 0.01) {
        return {
          tampered: true,
          reason: `Tentative de modification client détectée sur « ${key} » (rejetée par le serveur).`,
        };
      }
    }
  }

  return { tampered: false };
}

export function resolveTransportProviderId(slot: {
  providerId?: string;
  serviceId?: string;
}): string {
  const explicit = String(slot.providerId || '').trim();
  if (explicit) return explicit;
  const svcId = String(slot.serviceId || '').trim();
  if (svcId && OFFICIAL_PUBLIC_AND_DEMO_SERVICES[svcId]) {
    return OFFICIAL_PUBLIC_AND_DEMO_SERVICES[svcId].providerId;
  }
  return '';
}

const PUNCTUAL_URBAN_TRANSPORT_PROVIDERS = new Set<string>([
  'dir-trans-gozem-benin',
  'dir-trans-yango-benin',
  'dir-trans-benin-taxis-vtc',
  'dir-trans-zemidjan-urbain',
]);

export function isPunctualUrbanOrDeliveryTransport(slot: {
  providerId?: string;
  serviceId?: string;
  serviceTitle?: string;
}): boolean {
  const providerId = resolveTransportProviderId(slot).toLowerCase();
  if (PUNCTUAL_URBAN_TRANSPORT_PROVIDERS.has(providerId)) return true;
  const svcId = String(slot.serviceId || '').toLowerCase();
  if (
    svcId.startsWith('trans-gozem') ||
    svcId.startsWith('trans-yango') ||
    svcId.includes('ponctuel') ||
    svcId.includes('livraison') ||
    svcId.includes('zemidjan')
  ) {
    return true;
  }
  const title = String(slot.serviceTitle || '').toLowerCase();
  return (
    title.includes('course ponctuelle') ||
    title.includes('livraison') ||
    title.includes('vtc urbain') ||
    title.includes('moto-taxi')
  );
}

export interface JourneyBrainRulesConfig {
  countryCode?: string;
  enforceSingleRoomPerNight?: boolean;
  maxVisitsCityChangeDay?: number;
  maxVisitsSameCityDay?: number;
  freeTimeBlocksPerDay?: number;
  travelersCount?: number;
  serviceCapacity?: number;
  blockedDates?: string[];
  closedWeekdays?: number[];
  openSeasons?: string[];
  openingHours?: string;
  folderStartDate?: string;
  folderEndDate?: string;
  arrivalFlightTime?: string;
  returnFlightTime?: string;
  minAdvanceHours?: number;
  nowIso?: string;
  isReturnTransport?: boolean;
  checkOutDate?: string;
  candidateTransportScope?: TransportScope;
  excludeItemId?: string;
  candidateId?: string;
}

const CI_INTER_CITY_MINUTES: Record<string, number> = {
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

export function getInterCityTravelMinutes(cityA: string, cityB: string): number {
  const a = String(cityA || '').trim().toLowerCase();
  const b = String(cityB || '').trim().toLowerCase();
  if (!a || !b || a === b) return 30;
  return (
    CI_INTER_CITY_MINUTES[`${a}|${b}`] ??
    CI_INTER_CITY_MINUTES[`${b}|${a}`] ??
    180
  );
}

export function checkServiceAvailabilityForDateTime(params: {
  blockedDates?: string[];
  closedWeekdays?: number[];
  openSeasons?: string[];
  openingHours?: string;
  date: string;
  startTime?: string;
  checkOutDate?: string;
}): {
  available: boolean;
  conflict?: string;
  availabilityStatus: 'confirmed' | 'a_confirmer';
  warning?: string;
} {
  const { blockedDates, closedWeekdays, openSeasons, openingHours, date, startTime, checkOutDate } = params;
  const datesToCheck: string[] = [date];
  if (checkOutDate && isValidIsoDate(checkOutDate) && checkOutDate > date) {
    let cursor = Date.parse(`${date}T00:00:00Z`);
    const endMs = Date.parse(`${checkOutDate}T00:00:00Z`);
    while (Number.isFinite(cursor) && cursor < endMs && datesToCheck.length < 30) {
      const iso = new Date(cursor).toISOString().slice(0, 10);
      if (!datesToCheck.includes(iso)) datesToCheck.push(iso);
      cursor += 86_400_000;
    }
  }

  if (Array.isArray(blockedDates) && blockedDates.length > 0) {
    const blocked = datesToCheck.find((d) => blockedDates.includes(d));
    if (blocked) {
      return {
        available: false,
        availabilityStatus: 'confirmed',
        conflict: `Date indisponible : cette fiche est fermée ou bloquée le ${blocked}.`,
      };
    }
  }

  const hasClosedDays = Array.isArray(closedWeekdays) && closedWeekdays.length > 0;
  const hasSeasons = Array.isArray(openSeasons) && openSeasons.length > 0;
  const cleanHours = String(openingHours || '').trim();
  const hasHours = /^\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/.test(cleanHours);

  if (hasClosedDays && isValidIsoDate(date)) {
    const dayIdx = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (closedWeekdays!.includes(dayIdx)) {
      const dayNames = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
      return {
        available: false,
        availabilityStatus: 'confirmed',
        conflict: `Établissement fermé le ${dayNames[dayIdx]} (${date}). Choisissez un autre jour.`,
      };
    }
  }

  if (hasSeasons && isValidIsoDate(date)) {
    const monthNum = Number(date.slice(5, 7));
    const monthStr = date.slice(5, 7);
    const normalized = openSeasons!.map((s) => String(s).trim().toLowerCase());
    const matchesMonth = normalized.some((s) => {
      if (s === monthStr || Number(s) === monthNum) return true;
      if (
        s === 'all' ||
        s === 'toute_l_annee' ||
        s === 'toute l’année' ||
        s === "toute l'annee" ||
        s === 'janvier - décembre' ||
        s === 'janvier - decembre'
      ) {
        return true;
      }
      if (s === 'haute_saison' || s === 'saison_seche') return [11, 12, 1, 2, 3, 4].includes(monthNum);
      if (s === 'saison_pluies') return [5, 6, 7, 8, 9, 10].includes(monthNum);
      return false;
    });
    if (!matchesMonth) {
      return {
        available: false,
        availabilityStatus: 'confirmed',
        conflict: `Prestation fermée sur cette saison (${date}). Consultez les mois d’ouverture déclarés.`,
      };
    }
  }

  if (hasHours && startTime && isValidTimeHhMm(startTime)) {
    const [rawStart, rawEnd] = cleanHours.split('-').map((s) => s.trim());
    const openMin = parseMinutes(rawStart);
    const closeMin = parseMinutes(rawEnd);
    const reqMin = parseMinutes(startTime);
    if (reqMin < openMin || reqMin > closeMin) {
      return {
        available: false,
        availabilityStatus: 'confirmed',
        conflict: `Horaire refusé : l’établissement est ouvert uniquement de ${rawStart} à ${rawEnd}.`,
      };
    }
  }

  if (!hasClosedDays && !hasSeasons && !hasHours) {
    return {
      available: true,
      availabilityStatus: 'a_confirmer',
      warning: 'Horaires ou jours de fermeture non précisés sur la fiche : statut marqué « à confirmer ».',
    };
  }

  return {
    available: true,
    availabilityStatus: 'confirmed',
  };
}

export function checkFolderNightsCoverage(
  startDate: string,
  endDate: string,
  accommodationSlots: Array<{ date: string; checkOutDate?: string }>
): { covered: boolean; missingNights: string[] } {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || endDate <= startDate) {
    return { covered: true, missingNights: [] };
  }
  const missingNights: string[] = [];
  let cursor = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  let guard = 0;
  while (cursor < endMs && guard < 60) {
    const night = new Date(cursor).toISOString().slice(0, 10);
    const hasLodging = accommodationSlots.some((s) => {
      if (s.date === night) return true;
      if (s.checkOutDate && s.checkOutDate > s.date) {
        return night >= s.date && night < s.checkOutDate;
      }
      return false;
    });
    if (!hasLodging) {
      missingNights.push(night);
    }
    cursor += 86_400_000;
    guard += 1;
  }
  return {
    covered: missingNights.length === 0,
    missingNights,
  };
}

export function evaluateJourneyBrain(
  existingItems: ScheduleSlot[],
  candidate: {
    serviceId?: string;
    providerId?: string;
    serviceTitle?: string;
    category: ServiceCategory;
    cityId: string;
    date: string;
    startTime: string;
    durationMinutes: number;
    isFreeTimeBlock?: boolean;
  },
  rulesConfig?: JourneyBrainRulesConfig
) {
  const conflicts: string[] = [];
  const warnings: string[] = [];
  const filteredExistingItems = rulesConfig?.excludeItemId
    ? existingItems.filter((it) => it.id !== rulesConfig.excludeItemId)
    : existingItems;

  const maxVisitsCityChange =
    typeof rulesConfig?.maxVisitsCityChangeDay === 'number'
      ? rulesConfig.maxVisitsCityChangeDay
      : 1;
  const maxVisitsSameCity =
    typeof rulesConfig?.maxVisitsSameCityDay === 'number'
      ? rulesConfig.maxVisitsSameCityDay
      : 2;

  if (!isValidIsoDate(candidate.date) || !isValidTimeHhMm(candidate.startTime)) {
    return {
      valid: false,
      involvesCityChange: false,
      computedEndTime: '00:00',
      conflicts: ['Format de date (AAAA-MM-JJ) ou d’heure (HH:MM) invalide.'],
      warnings: [] as string[],
      availabilityStatus: 'a_confirmer' as const,
      isUrgent: false,
    };
  }

  // Règle d'ordre 1 : Pas d'hébergement sans date d'arrivée du dossier (lorsque vérifié avec le dossier)
  if (
    candidate.category === 'accommodation' &&
    rulesConfig &&
    'folderStartDate' in rulesConfig &&
    !isValidIsoDate(String(rulesConfig.folderStartDate || ''))
  ) {
    conflicts.push('Indiquez d’abord votre date d’arrivée dans le dossier avant de réserver un hébergement.');
  }
  if (
    candidate.category === 'accommodation' &&
    rulesConfig?.folderStartDate &&
    isValidIsoDate(rulesConfig.folderStartDate) &&
    candidate.date < rulesConfig.folderStartDate
  ) {
    conflicts.push(
      `Date d’hébergement (${candidate.date}) antérieure à votre date d’arrivée (${rulesConfig.folderStartDate}).`
    );
  }

  const candidateStart = parseMinutes(candidate.startTime);
  const candidateDuration = Math.max(15, Number(candidate.durationMinutes || 90));
  const candidateEnd = candidateStart + candidateDuration;

  if (candidate.category !== 'accommodation' && candidateStart % 30 !== 0) {
    conflicts.push(
      'Créneau invalide : sélectionnez uniquement un horaire disponible proposé dans la liste (tranches de 30 minutes).'
    );
  }

  const isAirportOrReturnKeyword = (slot: { serviceId?: string; serviceTitle?: string }) => {
    const raw = `${slot.serviceId || ''} ${slot.serviceTitle || ''}`.toLowerCase();
    return raw.includes('aeroport') || raw.includes('aéroport') || raw.includes('retour') || raw.includes('airport');
  };

  // Règle d'ordre 2 & marge avant vol retour : Pas de transport retour sans heure de vol retour, et marge >= 240 min (4 h)
  const looksLikeReturnTransport =
    candidate.category === 'transport' &&
    (rulesConfig?.isReturnTransport === true ||
      (Boolean(rulesConfig?.folderEndDate) &&
        candidate.date === rulesConfig?.folderEndDate &&
        isAirportOrReturnKeyword(candidate)));

  if (looksLikeReturnTransport) {
    if (!rulesConfig?.returnFlightTime || !isValidTimeHhMm(rulesConfig.returnFlightTime)) {
      conflicts.push('Renseignez d’abord votre heure de vol retour avant de réserver le transport de retour.');
    } else {
      const returnFlightMin = parseMinutes(rulesConfig.returnFlightTime);
      if (candidateStart > returnFlightMin - 240) {
        conflicts.push(
          `Marge avant vol retour insuffisante : prévoyez le départ du transport retour au moins 4 h avant votre vol (${rulesConfig.returnFlightTime}).`
        );
      }
    }
  }

  // Marge après atterrissage : pas d'activité avant +3 h (180 min) après l'atterrissage le jour d'arrivée
  const isAirportTransferOrUrban = (slot: {
    category?: string;
    serviceId?: string;
    serviceTitle?: string;
    providerId?: string;
  }) => {
    if (slot.category !== 'transport') return false;
    if (isPunctualUrbanOrDeliveryTransport(slot)) return true;
    const svc = `${slot.serviceId || ''} ${slot.serviceTitle || ''}`.toLowerCase();
    return svc.includes('aeroport') || svc.includes('aéroport');
  };

  if (
    rulesConfig?.folderStartDate &&
    isValidIsoDate(rulesConfig.folderStartDate) &&
    candidate.date === rulesConfig.folderStartDate &&
    candidate.category !== 'accommodation' &&
    rulesConfig.arrivalFlightTime &&
    isValidTimeHhMm(rulesConfig.arrivalFlightTime)
  ) {
    const arrivalMin = parseMinutes(rulesConfig.arrivalFlightTime);
    if (candidate.category === 'transport' && !looksLikeReturnTransport) {
      // Point 4 : le transport démarre au plus tôt 1 h à 2 h après l'atterrissage.
      if (candidateStart < arrivalMin + 60) {
        conflicts.push(
          `Marge après atterrissage insuffisante : votre transport démarre au plus tôt 1 h à 2 h après votre atterrissage (${rulesConfig.arrivalFlightTime}), soit à partir de ${formatMinutesHhMm(arrivalMin + 60)}.`
        );
      }
    } else if (candidate.category !== 'transport' && candidateStart < arrivalMin + 180) {
      conflicts.push(
        `Marge après atterrissage insuffisante : attendez au moins 3 h après votre atterrissage (${rulesConfig.arrivalFlightTime}) avant la première activité.`
      );
    }
  }

  // Marge de sécurité avant vol retour pour activités le dernier jour
  if (
    rulesConfig?.folderEndDate &&
    isValidIsoDate(rulesConfig.folderEndDate) &&
    candidate.date === rulesConfig.folderEndDate &&
    candidate.category !== 'accommodation' &&
    candidate.category !== 'transport' &&
    rulesConfig.returnFlightTime &&
    isValidTimeHhMm(rulesConfig.returnFlightTime)
  ) {
    const returnFlightMin = parseMinutes(rulesConfig.returnFlightTime);
    if (candidateEnd > returnFlightMin - 240) {
      conflicts.push(
        `Activité trop tardive le jour du départ : terminez au moins 4 h avant votre vol retour (${rulesConfig.returnFlightTime}).`
      );
    }
  }

  // Point 1 (Transport) : nombre de voitures libre (pas de blocage X personnes par voiture).
  // Point 2 (Hébergement) : 1 à 5 personnes acceptées dans 1 chambre ; 6+ => 2+ chambres gérées via selectedOffers.
  if (
    candidate.category !== 'transport' &&
    candidate.category !== 'accommodation' &&
    typeof rulesConfig?.travelersCount === 'number' &&
    typeof rulesConfig?.serviceCapacity === 'number' &&
    rulesConfig.serviceCapacity > 0 &&
    rulesConfig.travelersCount > rulesConfig.serviceCapacity
  ) {
    conflicts.push(
      `Capacité insuffisante : ce choix accueille au maximum ${rulesConfig.serviceCapacity} personne(s), vous êtes ${rulesConfig.travelersCount} voyageur(s).`
    );
  }

  // Règle disponibilités : jours de fermeture, saisons, horaires déclarés (ou "à confirmer" si non déclarés)
  const availCheck = checkServiceAvailabilityForDateTime({
    blockedDates: rulesConfig?.blockedDates,
    closedWeekdays: rulesConfig?.closedWeekdays,
    openSeasons: rulesConfig?.openSeasons,
    openingHours: rulesConfig?.openingHours,
    date: candidate.date,
    startTime: candidate.startTime,
    checkOutDate: rulesConfig?.checkOutDate,
  });
  if (!availCheck.available && availCheck.conflict) {
    conflicts.push(availCheck.conflict);
  } else if (availCheck.warning) {
    warnings.push(availCheck.warning);
  }

  // Règle délai minimum (défaut 72h, réglable par l'admin) : marque "urgente" en dessous du seuil
  const minAdvHours = Math.max(0, Number(rulesConfig?.minAdvanceHours ?? 72));
  const nowMs = rulesConfig?.nowIso ? Date.parse(rulesConfig.nowIso) : Date.now();
  const targetMs = Date.parse(`${candidate.date}T${candidate.startTime}:00Z`);
  let isUrgent = false;
  let urgentReason: string | undefined;
  if (Number.isFinite(nowMs) && Number.isFinite(targetMs) && minAdvHours > 0) {
    const diffHours = (targetMs - nowMs) / 3_600_000;
    if (diffHours < minAdvHours) {
      isUrgent = true;
      urgentReason = `Demande urgente : prévue dans moins de ${minAdvHours} h avant le début du séjour.`;
      warnings.push(urgentReason);
    }
  }

  // A1 & B2 : Couverture transport (ponctuel 1 jour / multi-jours / journalier) et transfert aéroport unique
  if (candidate.category === 'transport') {
    const scopeConflict = checkTransportCoverageConflict(
      filteredExistingItems.map((it) => ({
        id: it.id,
        category: it.category,
        date: it.date,
        checkOutDate: it.checkOutDate,
        transportScope: it.transportScope,
        serviceId: it.serviceId,
        serviceTitle: it.serviceTitle,
        startTime: it.startTime,
      })),
      {
        id: rulesConfig?.candidateId || rulesConfig?.excludeItemId,
        date: candidate.date,
        checkOutDate: rulesConfig?.checkOutDate,
        transportScope: rulesConfig?.candidateTransportScope,
        serviceId: candidate.serviceId,
        serviceTitle: candidate.serviceTitle,
        startTime: candidate.startTime,
      }
    );
    if (scopeConflict) {
      conflicts.push(scopeConflict);
    }
  }

  // Partie 8 — Transport Principal Exclusivity Rule across the itinerary
  if (
    candidate.category === 'transport' &&
    !isPunctualUrbanOrDeliveryTransport(candidate)
  ) {
    const candidateProviderId = resolveTransportProviderId(candidate);
    if (candidateProviderId) {
      const conflictingTransport = filteredExistingItems.find((it) => {
        if (it.category !== 'transport') return false;
        if (isPunctualUrbanOrDeliveryTransport(it)) return false;
        const existingProviderId = resolveTransportProviderId(it);
        return Boolean(existingProviderId && existingProviderId !== candidateProviderId);
      });
      if (conflictingTransport) {
        conflicts.push(
          `Règle Transport Amaro : Un même itinéraire conserve un seul prestataire de transport principal (plusieurs véhicules chez le même loueur sont possibles), mais ne peut pas mélanger plusieurs prestataires de transport distincts (« ${conflictingTransport.serviceTitle} » est déjà retenu).`
        );
      }
    }
  }

  const sameDayItems = filteredExistingItems.filter((it) => it.date === candidate.date);

  const citiesForRelocationCheck = new Set<string>(
    sameDayItems
      .filter((it) => !isAirportTransferOrUrban(it))
      .map((it) => String(it.cityId))
  );
  if (!isAirportTransferOrUrban(candidate)) {
    citiesForRelocationCheck.add(String(candidate.cityId));
  }
  const involvesCityChange = citiesForRelocationCheck.size > 1;

  const allDaySiteCities = new Set<string>(
    sameDayItems
      .filter((it) => it.category === 'site' && !it.isFreeTimeBlock)
      .map((it) => String(it.cityId))
  );
  if (candidate.category === 'site' && !candidate.isFreeTimeBlock) {
    allDaySiteCities.add(String(candidate.cityId));
  }

  const existingSiteVisits = sameDayItems.filter(
    (it) => it.category === 'site' && !it.isFreeTimeBlock
  ).length;
  const totalSiteVisits =
    existingSiteVisits +
    (candidate.category === 'site' && !candidate.isFreeTimeBlock ? 1 : 0);

  if (allDaySiteCities.size > 1) {
    conflicts.push(
      'Règle Journey Brain : Les visites touristiques dans deux villes différentes le même jour (changement de ville) sont interdites afin de préserver un rythme réaliste.'
    );
  } else if (involvesCityChange && totalSiteVisits > maxVisitsCityChange) {
    conflicts.push(
      `Règle Journey Brain : Le jour d’un changement de ville, maximum ${maxVisitsCityChange} visite(s) de site touristique autorisée(s) en plus du trajet et de l’installation.`
    );
  } else if (!involvesCityChange && totalSiteVisits > maxVisitsSameCity) {
    conflicts.push(
      `Règle Journey Brain : Maximum ${maxVisitsSameCity} visite(s) de sites touristiques autorisée(s) par jour dans une même ville.`
    );
  } else if (!involvesCityChange && totalSiteVisits === maxVisitsSameCity && maxVisitsSameCity > 0) {
    warnings.push(
      `Rythme complet (${maxVisitsSameCity} visites dans la même ville sur la journée) : pensez à conserver une plage de temps libre.`
    );
  }

  // Point 9.3 — Mandatory Free-Time Breathing Room Alert
  const activeDaySlots = sameDayItems.filter(
    (it) => it.category !== 'accommodation' && !it.isFreeTimeBlock
  );
  const hasFreeBlock =
    sameDayItems.some((it) => it.isFreeTimeBlock) || Boolean(candidate.isFreeTimeBlock);
  const totalScheduledActiveMinutes =
    activeDaySlots.reduce((acc, it) => acc + Math.max(15, Number(it.durationMinutes || 60)), 0) +
    (candidate.category !== 'accommodation' && !candidate.isFreeTimeBlock
      ? candidateDuration
      : 0);

  if (!hasFreeBlock && (activeDaySlots.length >= 2 || totalScheduledActiveMinutes > 360)) {
    warnings.push(
      'Respiration du séjour : aucune plage de temps libre n’est encore réservée sur cette journée. Nous vous conseillons de préserver un temps calme (sans obligation).'
    );
  }

  // Règle Hébergement :
  // En Côte d'Ivoire (strict 1 chambre / hébergement par nuit et par groupe) vs mode multi-chambres historique
  if (candidate.category === 'accommodation') {
    const strictSingleRoom =
      rulesConfig?.countryCode === 'CI' || rulesConfig?.enforceSingleRoomPerNight === true;
    const otherLodging = filteredExistingItems.find((it) => {
      if (it.category !== 'accommodation') return false;
      if (!strictSingleRoom && candidate.serviceId && it.serviceId === candidate.serviceId) {
        return false;
      }
      if (it.date === candidate.date) return true;
      if (it.checkOutDate && it.checkOutDate > it.date) {
        return candidate.date >= it.date && candidate.date < it.checkOutDate;
      }
      return false;
    });
    if (otherLodging) {
      conflicts.push(
        strictSingleRoom
          ? `Une seule chambre / un seul hébergement par nuit et par groupe est autorisé : « ${otherLodging.serviceTitle} » couvre déjà la nuit du ${candidate.date}.`
          : `Règle Hébergement : Un autre établissement (« ${otherLodging.serviceTitle} ») est déjà prévu pour la même nuit (${candidate.date}). Vous pouvez réserver plusieurs chambres dans le même établissement, mais pas deux hébergements différents la même nuit.`
      );
    }

    // B4 (Sens Hébergement -> Activités sur toutes les nuits couvertes) : vérifier la faisabilité routière si des activités sont déjà prévues dans une autre ville
    const coveredCheckOut =
      rulesConfig?.checkOutDate &&
      isValidIsoDate(rulesConfig.checkOutDate) &&
      rulesConfig.checkOutDate > candidate.date
        ? rulesConfig.checkOutDate
        : '';
    const coveredActivities = filteredExistingItems.filter((act) => {
      if (act.category === 'accommodation' || act.category === 'transport' || act.isFreeTimeBlock) {
        return false;
      }
      return coveredCheckOut
        ? act.date >= candidate.date && act.date < coveredCheckOut
        : act.date === candidate.date;
    });
    for (const dayAct of coveredActivities) {
      if (dayAct.cityId && candidate.cityId && dayAct.cityId.toLowerCase() !== candidate.cityId.toLowerCase()) {
        const roadMins = getInterCityTravelMinutes(dayAct.cityId, candidate.cityId);
        const actStart = parseMinutes(dayAct.startTime);
        const actEnd = actStart + Math.max(15, Number(dayAct.durationMinutes || 60));
        if (roadMins >= 240 || actStart < 6 * 60 + roadMins || actEnd + roadMins > 22 * 60 + 30) {
          conflicts.push(
            `Cohérence géographique impossible : « ${dayAct.serviceTitle} » est prévu à ${dayAct.cityId} le ${dayAct.date} (${dayAct.startTime}–${dayAct.endTime}), avec ~${Math.round((roadMins / 60) * 10) / 10} h de route depuis votre hébergement à ${candidate.cityId}.`
          );
        }
      }
    }
  }

  // B4 (Sens Activités -> Hébergement couvrant la date) : faisabilité géographique aller/retour dans la journée
  if (candidate.category !== 'accommodation' && candidate.category !== 'transport' && !candidate.isFreeTimeBlock) {
    const activeLodgingForDate = filteredExistingItems.find((it) => {
      if (it.category !== 'accommodation') return false;
      if (it.date === candidate.date) return true;
      if (it.checkOutDate && it.checkOutDate > it.date) {
        return candidate.date >= it.date && candidate.date < it.checkOutDate;
      }
      return false;
    });
    if (
      activeLodgingForDate &&
      activeLodgingForDate.cityId &&
      candidate.cityId &&
      activeLodgingForDate.cityId.toLowerCase() !== candidate.cityId.toLowerCase()
    ) {
      const roadMins = getInterCityTravelMinutes(activeLodgingForDate.cityId, candidate.cityId);
      const impossibleSameDay =
        roadMins >= 240 ||
        candidateStart < 6 * 60 + roadMins ||
        candidateEnd + roadMins > 22 * 60 + 30;
      if (impossibleSameDay) {
        conflicts.push(
          `Cohérence géographique : vous dormez à ${activeLodgingForDate.cityId} le ${candidate.date} (~${Math.round((roadMins / 60) * 10) / 10} h de route vers ${candidate.cityId}). Prévoyez un hébergement à ${candidate.cityId} ou avancez l’horaire.`
        );
      }
    }
  }

  for (const item of sameDayItems) {
    if (item.category === 'accommodation' || candidate.category === 'accommodation') {
      continue;
    }
    const itemStart = parseMinutes(item.startTime);
    const itemEnd = itemStart + Math.max(15, Number(item.durationMinutes || 60));
    const isDifferentCity = item.cityId !== candidate.cityId;
    const travelBuffer = isDifferentCity
      ? getInterCityTravelMinutes(item.cityId, candidate.cityId)
      : 30;

    if (
      candidateStart < itemEnd + travelBuffer &&
      candidateEnd + travelBuffer > itemStart
    ) {
      if (candidateStart < itemEnd && candidateEnd > itemStart) {
        conflicts.push(
          `Chevauchement horaire direct avec « ${item.serviceTitle} » (${item.startTime}–${item.endTime}).`
        );
      } else if (isDifferentCity) {
        conflicts.push(
          `Trajet entre villes trop serré : prévoyez au moins ${travelBuffer} min de route entre ${item.cityId} et ${candidate.cityId} autour de « ${item.serviceTitle} ».`
        );
      } else {
        conflicts.push(
          `Créneau indisponible : prévoyez au moins ${travelBuffer} min d’écart avec « ${item.serviceTitle} » (${item.startTime}–${item.endTime}).`
        );
      }
    }
  }

  const endH = String(Math.floor((candidateEnd % 1440) / 60)).padStart(2, '0');
  const endM = String(candidateEnd % 60).padStart(2, '0');

  return {
    valid: conflicts.length === 0,
    involvesCityChange,
    computedEndTime: `${endH}:${endM}`,
    conflicts,
    warnings,
    availabilityStatus: availCheck.availabilityStatus,
    isUrgent,
    urgentReason,
  };
}

export interface SmartAlternativeCandidate {
  id: string;
  providerId: string;
  title: string;
  category: ServiceCategory;
  cityId: string;
  dataOrigin: ServerServiceRecord['dataOrigin'];
  badgeLabel: 'Partenaire AMARO' | 'Recensé, non vérifié';
  priceKnown: boolean;
  priceAmount: number;
  currency: CurrencyCode;
  capacity: number;
  durationMinutes: number;
  replacesAllPrincipalTransport: boolean;
  suggestedDate: string;
  suggestedTime: string;
}

export function findSmartAlternatives(params: {
  allServices: ServerServiceRecord[];
  failedService: ServerServiceRecord;
  scheduledDate: string;
  scheduledTime: string;
  participants: number;
  existingSchedule: ScheduleSlot[];
  budgetTolerancePercent?: number;
  widenSearch?: boolean;
  includeDemoData?: boolean;
}) {
  const {
    allServices,
    failedService,
    scheduledDate,
    scheduledTime,
    participants,
    existingSchedule,
    widenSearch = false,
    includeDemoData = false,
  } = params;
  const tolerancePct =
    typeof params.budgetTolerancePercent === 'number'
      ? params.budgetTolerancePercent
      : 25;

  const isPrincipalTransport =
    failedService.category === 'transport' &&
    !isPunctualUrbanOrDeliveryTransport({
      providerId: failedService.providerId,
      serviceId: failedService.id,
      serviceTitle: failedService.title,
    });

  const maxAllowedPrice =
    failedService.priceKnown !== false && failedService.priceAmount > 0 && !widenSearch
      ? failedService.priceAmount * (1 + tolerancePct / 100)
      : Number.POSITIVE_INFINITY;

  const pool = allServices.filter((svc) => {
    if (svc.status !== 'published') return false;
    if (!includeDemoData && svc.dataOrigin === 'demo_test') return false;
    if (svc.id === failedService.id) return false;
    if (svc.category !== failedService.category) return false;
    if (svc.activationLevel === 'level_a_verified') return false;
    if (svc.blockedDates && svc.blockedDates.includes(scheduledDate)) return false;

    const cityMatch =
      widenSearch ||
      svc.cityId === failedService.cityId ||
      Boolean(svc.coveredCities && svc.coveredCities.includes(failedService.cityId));
    if (!cityMatch) return false;

    if (svc.category !== 'accommodation' && svc.capacity < participants) {
      return false;
    }

    if (
      svc.priceKnown !== false &&
      svc.priceAmount > 0 &&
      Number.isFinite(maxAllowedPrice) &&
      svc.priceAmount > maxAllowedPrice
    ) {
      return false;
    }

    return true;
  });

  // Sort: 1) Partenaire AMARO (verified_partner) strictly before Recensé, non vérifié
  //       2) Same transport provider first if available, otherwise full replacement
  //       3) Closest known price
  const sorted = [...pool].sort((a, b) => {
    const aPartner = a.dataOrigin === 'verified_partner' ? 1 : 0;
    const bPartner = b.dataOrigin === 'verified_partner' ? 1 : 0;
    if (aPartner !== bPartner) return bPartner - aPartner;

    if (isPrincipalTransport) {
      const aSameProv = a.providerId === failedService.providerId ? 1 : 0;
      const bSameProv = b.providerId === failedService.providerId ? 1 : 0;
      if (aSameProv !== bSameProv) return bSameProv - aSameProv;
    }

    const aKnown = a.priceKnown !== false ? 1 : 0;
    const bKnown = b.priceKnown !== false ? 1 : 0;
    if (aKnown !== bKnown) return bKnown - aKnown;

    return (
      Math.abs(a.priceAmount - failedService.priceAmount) -
      Math.abs(b.priceAmount - failedService.priceAmount)
    );
  });

  const alternatives: SmartAlternativeCandidate[] = sorted.slice(0, 3).map((svc) => ({
    id: svc.id,
    providerId: svc.providerId,
    title: svc.title,
    category: svc.category,
    cityId: svc.cityId,
    dataOrigin: svc.dataOrigin,
    badgeLabel:
      svc.dataOrigin === 'verified_partner'
        ? 'Partenaire AMARO'
        : 'Recensé, non vérifié',
    priceKnown: svc.priceKnown !== false,
    priceAmount: svc.priceAmount,
    currency: svc.currency,
    capacity: svc.capacity,
    durationMinutes: svc.durationMinutes,
    replacesAllPrincipalTransport:
      isPrincipalTransport && svc.providerId !== failedService.providerId,
    suggestedDate: scheduledDate,
    suggestedTime: scheduledTime,
  }));

  // For visits (site) and restaurants, also propose alternative non-conflicting slots
  const alternativeTimeSlots: Array<{ date: string; time: string; label: string }> = [];
  if (failedService.category === 'site' || failedService.category === 'restaurant') {
    const candidateTimes =
      failedService.category === 'restaurant'
        ? ['12:30', '13:30', '19:30', '20:30']
        : ['09:00', '11:00', '15:00', '16:30'];
    const filteredExisting = existingSchedule.filter(
      (s) => !(s.serviceId === failedService.id && s.date === scheduledDate)
    );
    for (const t of candidateTimes) {
      if (t === scheduledTime) continue;
      const check = evaluateJourneyBrain(filteredExisting, {
        serviceId: failedService.id,
        providerId: failedService.providerId,
        serviceTitle: failedService.title,
        category: failedService.category,
        cityId: failedService.cityId,
        date: scheduledDate,
        startTime: t,
        durationMinutes: failedService.durationMinutes,
      });
      if (check.valid) {
        alternativeTimeSlots.push({
          date: scheduledDate,
          time: t,
          label: `Même jour (${scheduledDate}) à ${t}`,
        });
      }
      if (alternativeTimeSlots.length >= 2) break;
    }
  }

  return {
    alternatives,
    alternativeTimeSlots,
    canWidenSearch: !widenSearch,
    honestEmptyMessage:
      alternatives.length === 0
        ? widenSearch
          ? 'Aucune alternative disponible ne correspond actuellement à ces critères dans notre catalogue publié. Notre équipe peut effectuer une recherche manuelle sur mesure.'
          : `Aucune alternative directe dans la même ville (${failedService.cityId}) et la même enveloppe budgétaire. Vous pouvez élargir la recherche aux villes voisines ou à un budget supérieur.`
        : null,
  };
}

export function computeScheduleAndDependenciesRevalidation(params: {
  existingSchedule: ScheduleSlot[];
  replacedSlotPredicate: (slot: ScheduleSlot) => boolean;
  replacementService: ServerServiceRecord;
  scheduledDate: string;
  scheduledTime: string;
  participants: number;
  setting: ServerSystemSetting;
  oldTotalAmountXof: number;
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
}) {
  const {
    existingSchedule,
    replacedSlotPredicate,
    replacementService,
    scheduledDate,
    scheduledTime,
    participants,
    setting,
    oldTotalAmountXof,
    rates,
  } = params;

  const replacesAllTransport =
    replacementService.category === 'transport' &&
    !isPunctualUrbanOrDeliveryTransport({
      providerId: replacementService.providerId,
      serviceId: replacementService.id,
      serviceTitle: replacementService.title,
    });

  const retainedSlots = existingSchedule.filter((slot) => {
    if (replacedSlotPredicate(slot)) return false;
    if (
      replacesAllTransport &&
      slot.category === 'transport' &&
      !isPunctualUrbanOrDeliveryTransport(slot)
    ) {
      return false;
    }
    return true;
  });

  const newSlotCheck = evaluateJourneyBrain(
    retainedSlots,
    {
      serviceId: replacementService.id,
      providerId: replacementService.providerId,
      serviceTitle: replacementService.title,
      category: replacementService.category,
      cityId: replacementService.cityId,
      date: scheduledDate,
      startTime: scheduledTime,
      durationMinutes: replacementService.durationMinutes,
    },
    {
      maxVisitsCityChangeDay: setting.maxVisitsCityChangeDay ?? 1,
      maxVisitsSameCityDay: setting.maxVisitsSameCityDay ?? 2,
      freeTimeBlocksPerDay: setting.freeTimeBlocksPerDay ?? 1,
    }
  );

  const newQuote = computeAuthoritativeQuote({
    unitPrice: replacementService.priceAmount,
    priceKnown: replacementService.priceKnown !== false,
    participants,
    currency: replacementService.currency,
    displayCurrency: 'XOF',
    setting,
    dataOrigin: replacementService.dataOrigin,
    rates,
    rateSource: 'AMARO Recalcul',
    rateStatus: 'verified',
  });

  const deltaXof = newQuote.convertedBreakdown.totalAmount - oldTotalAmountXof;

  const afterSlots: ScheduleSlot[] = [
    ...retainedSlots,
    {
      serviceId: replacementService.id,
      providerId: replacementService.providerId,
      serviceTitle: replacementService.title,
      category: replacementService.category,
      cityId: replacementService.cityId,
      date: scheduledDate,
      startTime: scheduledTime,
      endTime: newSlotCheck.computedEndTime,
      durationMinutes: replacementService.durationMinutes,
    },
  ];

  return {
    valid: newSlotCheck.valid,
    conflicts: newSlotCheck.conflicts,
    warnings: newSlotCheck.warnings,
    replacesAllPrincipalTransport: replacesAllTransport,
    beforeCount: existingSchedule.length,
    afterCount: afterSlots.length,
    oldTotalAmountXof,
    newTotalAmountXof: newQuote.convertedBreakdown.totalAmount,
    deltaAmountXof: deltaXof,
    newBreakdown: newQuote.breakdown,
    pricingSnapshot: newQuote.pricingSnapshot,
    afterSlots,
  };
}


export function buildDeterministicReservationId(
  clientId: string,
  folderId: string,
  serviceId: string,
  scheduledDate: string,
  scheduledTime: string,
  attemptIndex = 0
): string {
  const suffix = attemptIndex > 0 ? `|retry:${attemptIndex}` : '';
  const digest = crypto
    .createHash('sha256')
    .update(`${clientId}|${folderId}|${serviceId}|${scheduledDate}|${scheduledTime}${suffix}`)
    .digest('hex')
    .slice(0, 24);
  return `res-${digest}`;
}

export function buildDeterministicItemId(reservationId: string): string {
  return `step-${reservationId.replace(/^res-/, '')}`;
}

export interface EffectiveBookingModeDecision {
  allowed: boolean;
  blockedReason?: string;
  effectiveMode: 'directory_concierge' | 'level_b_validation' | 'level_c_instant';
  fallbackReason?: string;
  matchedStock?: ServerPilotStockRecord;
  unitsNeeded: number;
}

/**
 * Sections 7, 8 & 10 — Server-authoritative 3-level activation & anti-double-booking gate:
 * - Level A (`level_a_verified`): Consultation only; blocks online reservation (`409`).
 * - Level C (`level_c_instant`): Allowed ONLY when ALL cumulative conditions hold:
 *   1) `dataOrigin === 'verified_partner'` and `pilotConventionSigned === true`
 *   2) Active stock record covering `scheduledDate`, non-expired (`expiresAt >= today`)
 *   3) Explicit partner agreement (`instantBookingAgreed === true`)
 *   4) Contractual price > 0 and cancellation rules defined
 *   5) Honest settlement mode (`pay_on_arrival_agreed` while online gateway is unconfigured)
 *   6) Available units >= `unitsNeeded` (if active stock exists for that date and is 100% booked, blocks double-booking with `allowed: false` / `409`).
 *   If any non-exhaustion prerequisite is missing, falls back cleanly to `level_b_validation`.
 */
export function resolveEffectiveBookingMode(params: {
  service: ServerServiceRecord;
  candidateStocks: ServerPilotStockRecord[];
  scheduledDate: string;
  participants: number;
  requestedStockId?: string;
  nowIsoDate?: string;
}): EffectiveBookingModeDecision {
  const { service, candidateStocks, scheduledDate, participants, requestedStockId } = params;
  const todayIso = (params.nowIsoDate || new Date().toISOString()).slice(0, 10);

  if (service.activationLevel === 'level_a_verified') {
    return {
      allowed: false,
      blockedReason:
        'Niveau A — Catalogue vérifié (consultation seule) : cette offre est documentée pour préparer votre itinéraire, mais la réservation en ligne n’est pas activée.',
      effectiveMode: 'level_b_validation',
      unitsNeeded: 1,
    };
  }

  const defaultMode: 'directory_concierge' | 'level_b_validation' =
    service.dataOrigin === 'verified_partner' || service.activationLevel === 'level_b_validation'
      ? 'level_b_validation'
      : 'directory_concierge';

  if (service.activationLevel !== 'level_c_instant') {
    return {
      allowed: true,
      effectiveMode: defaultMode,
      unitsNeeded: 1,
    };
  }

  // Evaluate cumulative conditions for Level C Instant Booking (Section 10)
  if (service.dataOrigin !== 'verified_partner' || service.pilotConventionSigned !== true) {
    return {
      allowed: true,
      effectiveMode: 'level_b_validation',
      fallbackReason:
        'Bascule automatique vers Niveau B (validation prestataire) : convention partenaire non marquée signée ou statut partenaire non vérifié.',
      unitsNeeded: 1,
    };
  }

  const dateMatchingActiveStocks = candidateStocks.filter(
    (st) =>
      st.serviceId === service.id &&
      st.status === 'active' &&
      (!requestedStockId || st.id === requestedStockId) &&
      scheduledDate >= st.startDate &&
      scheduledDate <= st.endDate
  );

  if (dateMatchingActiveStocks.length === 0) {
    return {
      allowed: true,
      effectiveMode: 'level_b_validation',
      fallbackReason:
        'Bascule automatique vers Niveau B (validation prestataire) : aucun stock confirmé actif ne couvre la date demandée.',
      unitsNeeded: 1,
    };
  }

  const nonExpiredStocks = dateMatchingActiveStocks.filter(
    (st) => st.expiresAt.slice(0, 10) >= todayIso
  );
  if (nonExpiredStocks.length === 0) {
    return {
      allowed: true,
      effectiveMode: 'level_b_validation',
      fallbackReason:
        'Bascule automatique vers Niveau B (validation prestataire) : la date de confirmation du stock pilote a expiré.',
      unitsNeeded: 1,
    };
  }

  const fullyQualifiedStocks = nonExpiredStocks.filter(
    (st) =>
      st.instantBookingAgreed === true &&
      st.contractualPrice > 0 &&
      st.cancellationRules.trim().length >= 5 &&
      st.settlementMode === 'pay_on_arrival_agreed'
  );

  if (fullyQualifiedStocks.length === 0) {
    return {
      allowed: true,
      effectiveMode: 'level_b_validation',
      fallbackReason:
        'Bascule automatique vers Niveau B (validation prestataire) : accord instantané, règles d’annulation ou modalité de règlement sur place non réunis.',
      unitsNeeded: 1,
    };
  }

  // Check unit availability on qualified stocks (Anti-Double-Booking Gate)
  for (const st of fullyQualifiedStocks) {
    const unitCap = Math.max(1, st.capacity || service.capacity || 1);
    const unitsNeeded = Math.max(1, Math.ceil(participants / unitCap));
    const remaining = st.totalUnits - st.bookedUnits;
    if (remaining >= unitsNeeded) {
      return {
        allowed: true,
        effectiveMode: 'level_c_instant',
        matchedStock: st,
        unitsNeeded,
      };
    }
  }

  // All qualified stocks for this date are already fully booked -> strictly block double-booking!
  return {
    allowed: false,
    blockedReason:
      'Indisponibilité confirmée (protection anti-double réservation) : toutes les chambres ou tous les véhicules confirmés sur ce créneau sont déjà réservés.',
    effectiveMode: 'level_c_instant',
    unitsNeeded: 1,
  };
}


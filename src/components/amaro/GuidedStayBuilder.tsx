import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Edit3,
  FileText,
  Landmark,
  Lock,
  Luggage,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import type {
  CatalogueItem,
  CurrencyCode,
  DossierFeeStatus,
  JourneyFolderDoc,
  JourneyItemDoc,
  LocaleCode,
  ReservationDoc,
  ServiceCategory,
  SystemSettingDoc,
} from '../../types/amaro';
import {
  getCountriesRegistrySnapshot,
  useCountriesRegistry,
} from '../../data/lightCountriesRegistry';
import { TRANSLATIONS } from '../../i18n/translations';
import {
  CLIENT_TAXES_AND_FEES_LABEL,
  convertCurrencyIndicative,
} from '../../lib/offerEngine';
import {
  getBlockingTransportForDate,
  getDayTimeSlotMatrix,
} from '../../lib/scheduleSlotHelper';
import {
  addDaysIso,
  getDefaultStayDates,
  getTodayIso,
  sanitizePlainText,
  toSafeExternalUrl,
  validateFlightTimesCoherence,
  validateStayDates,
  validateTravelersBreakdown,
} from '../../lib/formValidation';
import { ContactAmaroBlock } from './ContactAmaroBlock';
import { NumericField } from './NumericField';

export const GUEST_GUIDED_DRAFT_KEY = 'amaro_guided_journey_draft_v1';

export function getGuestGuidedDraftKey(uid?: string | null): string {
  const clean = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `amaro_guided_journey_draft_v2_${clean}`;
}

export function getGuidedMetaStorageKey(
  uid: string | null | undefined,
  folderId: string
): string {
  const cleanUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `amaro_guided_meta_v2_${cleanUid}_${folderId}`;
}

export type GuidedStepNumber = 1 | 2 | 3 | 4 | 5;

export interface GuidedExplorerJumpOptions {
  date?: string;
  targetStep?: GuidedStepNumber;
  targetDayLabel?: string;
}

export interface GuestGuidedStayDraft {
  countryCode: string;
  title: string;
  arrivalDate: string;
  arrivalTime: string;
  arrivalAirport: string;
  lodgingCityId: string;
  departureDate: string;
  departureTime: string;
  departureAirport: string;
  travelersCount: number;
  adultsCount: number;
  childrenCount: number;
  luggageCount: number;
  needAirportTransfer: boolean;
  dayCities: Record<string, string>;
  currentStep: GuidedStepNumber;
  items: JourneyItemDoc[];
}

export interface GuidedStayMeta {
  arrivalTime: string;
  arrivalAirport: string;
  departureTime: string;
  departureAirport: string;
  adultsCount?: number;
  childrenCount?: number;
  luggageCount: number;
  needAirportTransfer: boolean;
  dayCities: Record<string, string>;
  currentStep: GuidedStepNumber;
}

export function createDefaultGuestGuidedDraft(countryCode = 'CI'): GuestGuidedStayDraft {
  const snapshot = getCountriesRegistrySnapshot();
  const country =
    snapshot.find((c) => c.code === countryCode) ||
    snapshot.find((c) => c.code === 'CI') ||
    snapshot[0];
  const defaultCity = country.cities[0]?.id || 'abidjan';
  const { arrivalDate: start, departureDate: end } = getDefaultStayDates(1, 5);
  return {
    countryCode: country.code,
    title: `Mon Séjour — ${country.nameFr}`,
    arrivalDate: start,
    arrivalTime: '14:30',
    arrivalAirport:
      country.code === 'CI'
        ? 'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)'
        : `Aéroport international (${country.nameFr})`,
    lodgingCityId: defaultCity,
    departureDate: end,
    departureTime: '18:30',
    departureAirport:
      country.code === 'CI'
        ? 'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)'
        : `Aéroport international (${country.nameFr})`,
    travelersCount: 2,
    adultsCount: 2,
    childrenCount: 0,
    luggageCount: 2,
    needAirportTransfer: true,
    dayCities: {},
    currentStep: 1,
    items: [],
  };
}

interface RateInfo {
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
  source: string;
  status: string;
  updatedAt: string;
}

interface GuidedStayBuilderProps {
  locale: LocaleCode;
  displayCurrency: CurrencyCode;
  rateInfo: RateInfo | null;
  countryCode: string;
  countrySetting?: SystemSettingDoc | null;
  isSignedIn: boolean;
  authUserUid?: string | null;
  onRequireSignIn: () => void;
  activeFolder: JourneyFolderDoc | null;
  items: JourneyItemDoc[];
  clientReservations: ReservationDoc[];
  catalogue: CatalogueItem[];
  effectiveFeeStatus: DossierFeeStatus;
  dossierFeeAmountXof: number;
  guestDraft: GuestGuidedStayDraft;
  onUpdateGuestDraft: (
    updater:
      | GuestGuidedStayDraft
      | ((prev: GuestGuidedStayDraft) => GuestGuidedStayDraft)
  ) => void;
  onOpenExplorer: (
    cityId?: string,
    category?: ServiceCategory,
    serviceId?: string,
    options?: GuidedExplorerJumpOptions
  ) => void;
  onDeleteItem: (itemId: string) => Promise<void>;
  onUpdateItem?: (
    item: JourneyItemDoc,
    nextDate: string,
    nextStartTime: string,
    nextNotes: string,
    extras?: {
      checkOutDate?: string;
      pickupLocation?: string;
      dropoffLocation?: string;
    }
  ) => Promise<void>;
  onUpdateFolderDatesOrCity?: (payload: {
    startDate: string;
    endDate: string;
    primaryCityId: string;
    travelersCount: number;
    adultsCount?: number;
    childrenCount?: number;
    arrivalFlightTime?: string;
    returnFlightTime?: string;
  }) => Promise<void>;
  onConfirmFolderRecap?: (folderId: string) => Promise<{ ok: boolean; error?: string }>;
  onSubmitPlannedItems?: (items: JourneyItemDoc[]) => Promise<void>;
  onOpenReservationsTab?: () => void;
  onOpenJournalTab?: () => void;
  onExportPdf?: () => void;
  dossierFeeSection?: React.ReactNode;
  forcedStepRequest?: { step: GuidedStepNumber; nonce: number } | null;
  lastValidatedStage?: { category: ServiceCategory; nonce: number } | null;
  onRequestConciergeInterpreter?: (payload: {
    requestType: 'custom_interpreter' | 'interpreter_change';
    language?: string;
    date?: string;
    cityId?: string;
    reason?: string;
    reservationId?: string;
  }) => Promise<{ ok: boolean; message?: string; whatsappUrl?: string | null }>;
}

const CITY_AIRPORT_TRANSFER_MINUTES: Record<string, { label: string; minutes: number }> = {
  abidjan: { label: 'Abidjan → Aéroport ABJ', minutes: 50 },
  'grand-bassam': { label: 'Grand-Bassam → Aéroport ABJ', minutes: 75 },
  assinie: { label: 'Assinie → Aéroport ABJ', minutes: 120 },
  yamoussoukro: { label: 'Yamoussoukro → Aéroport ABJ', minutes: 210 },
  bouake: { label: 'Bouaké → Aéroport ABJ', minutes: 300 },
  'san-pedro': { label: 'San-Pédro → Aéroport ABJ', minutes: 330 },
  korhogo: { label: 'Korhogo → Aéroport ABJ', minutes: 450 },
  man: { label: 'Man → Aéroport ABJ', minutes: 450 },
  cotonou: { label: 'Cotonou → Aéroport COO', minutes: 40 },
  ouidah: { label: 'Ouidah → Aéroport COO', minutes: 75 },
  portonovo: { label: 'Porto-Novo → Aéroport COO', minutes: 75 },
};

function enumerateStayDates(startDate: string, endDate: string): string[] {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return startDate ? [startDate] : [];
  }
  const days = Math.min(30, Math.round((endMs - startMs) / 86_400_000) + 1);
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    out.push(new Date(startMs + i * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

function formatMoney(amount: number, cur: CurrencyCode | string): string {
  const zeroDecCurrencies = new Set([
    'XOF',
    'XAF',
    'JPY',
    'KRW',
    'NGN',
    'GNF',
    'RWF',
    'UGX',
    'TZS',
    'COP',
    'CLP',
    'VND',
    'IDR',
    'KHR',
  ]);
  const code = String(cur || 'XOF').toUpperCase();
  const label = code === 'XOF' ? 'FCFA' : code;
  if (zeroDecCurrencies.has(code)) {
    return `${Math.round(amount).toLocaleString('fr-FR')} ${label}`;
  }
  return `${amount.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${label}`;
}

function formatDayHuman(isoDate: string): string {
  const ms = Date.parse(`${isoDate}T12:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  return new Date(ms).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function computeRecommendedHotelDeparture(
  flightTime: string,
  lastCityId: string
): {
  recommendedTime: string;
  dayBefore: boolean;
  roadMinutes: number;
  checkinMinutes: number;
  routeLabel: string;
} {
  const [hh, mm] = (flightTime || '18:30').split(':').map(Number);
  const flightMinutes = (Number.isFinite(hh) ? hh : 18) * 60 + (Number.isFinite(mm) ? mm : 30);
  const transfer = CITY_AIRPORT_TRANSFER_MINUTES[lastCityId] || {
    label: `${lastCityId} → Aéroport`,
    minutes: 90,
  };
  const checkinMinutes = 180; // 3 h avant vol international
  const totalMargin = transfer.minutes + checkinMinutes;
  const diff = flightMinutes - totalMargin;
  const dayBefore = diff < 0;
  const normalized = ((diff % 1440) + 1440) % 1440;
  const outH = String(Math.floor(normalized / 60)).padStart(2, '0');
  const outM = String(normalized % 60).padStart(2, '0');
  return {
    recommendedTime: `${outH}:${outM}`,
    dayBefore,
    roadMinutes: transfer.minutes,
    checkinMinutes,
    routeLabel: transfer.label,
  };
}

const handledTransportAutoAdvanceNonces = new Set<number>();

export const GuidedStayBuilder: React.FC<GuidedStayBuilderProps> = ({
  locale,
  displayCurrency,
  rateInfo,
  countryCode,
  countrySetting,
  isSignedIn,
  authUserUid = null,
  onRequireSignIn,
  activeFolder,
  items,
  clientReservations,
  catalogue = [],
  effectiveFeeStatus,
  dossierFeeAmountXof,
  guestDraft,
  onUpdateGuestDraft,
  onOpenExplorer,
  onDeleteItem,
  onUpdateItem,
  onUpdateFolderDatesOrCity,
  onConfirmFolderRecap,
  onSubmitPlannedItems,
  onOpenReservationsTab,
  onOpenJournalTab,
  onExportPdf,
  dossierFeeSection,
  forcedStepRequest = null,
  lastValidatedStage = null,
  onRequestConciergeInterpreter,
}) => {
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;
  const countriesRegistry = useCountriesRegistry(activeFolder?.countryCode || countryCode);
  const country =
    countriesRegistry.find((c) => c.code === (activeFolder?.countryCode || countryCode)) ||
    countriesRegistry.find((c) => c.code === 'CI') ||
    countriesRegistry[0];

  const defaultMetaFromDraft = (): GuidedStayMeta => ({
    arrivalTime: guestDraft.arrivalTime || '14:30',
    arrivalAirport: guestDraft.arrivalAirport,
    departureTime: guestDraft.departureTime || '18:30',
    departureAirport: guestDraft.departureAirport,
    adultsCount: guestDraft.adultsCount ?? Math.max(1, guestDraft.travelersCount || 2),
    childrenCount: guestDraft.childrenCount ?? 0,
    luggageCount: guestDraft.luggageCount ?? 2,
    needAirportTransfer: guestDraft.needAirportTransfer !== false,
    dayCities: guestDraft.dayCities || {},
    currentStep: 1,
  });

  const metaStorageKey =
    authUserUid && activeFolder
      ? getGuidedMetaStorageKey(authUserUid, activeFolder.id)
      : null;

  const readMetaFromKey = (key: string | null): GuidedStayMeta => {
    if (key) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<GuidedStayMeta>;
          return {
            arrivalTime: parsed.arrivalTime || activeFolder?.arrivalFlightTime || '14:30',
            arrivalAirport:
              parsed.arrivalAirport ||
              'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)',
            departureTime: parsed.departureTime || activeFolder?.returnFlightTime || '18:30',
            departureAirport:
              parsed.departureAirport ||
              'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)',
            adultsCount:
              typeof parsed.adultsCount === 'number'
                ? parsed.adultsCount
                : activeFolder?.adultsCount ?? Math.max(1, activeFolder?.travelersCount || 2),
            childrenCount:
              typeof parsed.childrenCount === 'number'
                ? parsed.childrenCount
                : activeFolder?.childrenCount ?? 0,
            luggageCount: Number(parsed.luggageCount ?? 2),
            needAirportTransfer: parsed.needAirportTransfer !== false,
            dayCities: parsed.dayCities || {},
            currentStep: (parsed.currentStep as GuidedStepNumber) || 1,
          };
        }
      } catch {
        // ignore storage errors
      }
    }
    return {
      arrivalTime: activeFolder?.arrivalFlightTime || '14:30',
      arrivalAirport: 'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)',
      departureTime: activeFolder?.returnFlightTime || '18:30',
      departureAirport: 'ABJ — Aéroport International Félix-Houphouët-Boigny (Abidjan)',
      adultsCount: activeFolder?.adultsCount ?? Math.max(1, activeFolder?.travelersCount || 2),
      childrenCount: activeFolder?.childrenCount ?? 0,
      luggageCount: 2,
      needAirportTransfer: true,
      dayCities: {},
      currentStep: 1,
    };
  };

  const [signedMeta, setSignedMeta] = useState<GuidedStayMeta>(() =>
    metaStorageKey ? readMetaFromKey(metaStorageKey) : defaultMetaFromDraft()
  );

  // Strict account/folder isolation: reset guided meta whenever account UID or folder changes
  useEffect(() => {
    if (authUserUid && activeFolder) {
      setSignedMeta(readMetaFromKey(getGuidedMetaStorageKey(authUserUid, activeFolder.id)));
    } else {
      setSignedMeta(defaultMetaFromDraft());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUserUid, activeFolder?.id]);

  const updateMeta = (patch: Partial<GuidedStayMeta>) => {
    if (isSignedIn && activeFolder) {
      setSignedMeta((prev) => {
        const next = { ...prev, ...patch };
        if (metaStorageKey) {
          try {
            localStorage.setItem(metaStorageKey, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    } else {
      onUpdateGuestDraft((prev) => ({
        ...prev,
        ...patch,
      }));
    }
  };

  const [stepGateError, setStepGateError] = useState<string>('');
  const [confirmingRecap, setConfirmingRecap] = useState<boolean>(false);
  const [recapConfirmError, setRecapConfirmError] = useState<string>('');

  const currentStep: GuidedStepNumber = isSignedIn
    ? signedMeta.currentStep
    : guestDraft.currentStep;

  useEffect(() => {
    if (forcedStepRequest && forcedStepRequest.nonce > 0) {
      updateMeta({ currentStep: forcedStepRequest.step });
    }
  }, [forcedStepRequest?.nonce]);

  useEffect(() => {
    if (
      lastValidatedStage &&
      lastValidatedStage.category === 'transport' &&
      lastValidatedStage.nonce > 0 &&
      !handledTransportAutoAdvanceNonces.has(lastValidatedStage.nonce)
    ) {
      handledTransportAutoAdvanceNonces.add(lastValidatedStage.nonce);
      setStepGateError('');
      updateMeta({ currentStep: 2 });
    }
  }, [lastValidatedStage?.nonce, lastValidatedStage?.category]);

  const skipTopScrollRef = useRef(false);

  useEffect(() => {
    if (skipTopScrollRef.current) {
      skipTopScrollRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [currentStep]);

  const [translationLang, setTranslationLang] = useState<string>('Anglais');
  const [translationScope, setTranslationScope] = useState<'full_stay' | 'specific_days'>('full_stay');
  const [dismissedStageNonce, setDismissedStageNonce] = useState<number>(0);
  const [showCustomInterpreterForm, setShowCustomInterpreterForm] = useState<boolean>(false);
  const [customInterpreterNote, setCustomInterpreterNote] = useState<string>('');
  const [customInterpreterBusy, setCustomInterpreterBusy] = useState<boolean>(false);
  const [customInterpreterFeedback, setCustomInterpreterFeedback] = useState<{
    ok: boolean;
    message: string;
    whatsappUrl?: string | null;
  } | null>(null);
  const [showChangeInterpreterForm, setShowChangeInterpreterForm] = useState<boolean>(false);
  const [changeInterpreterNote, setChangeInterpreterNote] = useState<string>('');
  const [changeInterpreterBusy, setChangeInterpreterBusy] = useState<boolean>(false);
  const [changeInterpreterFeedback, setChangeInterpreterFeedback] = useState<{
    ok: boolean;
    message: string;
    whatsappUrl?: string | null;
  } | null>(null);

  // Unified stay properties (works identically for signed-in folder & guest draft)
  const [signedStartDate, setSignedStartDate] = useState<string>(
    activeFolder?.startDate || guestDraft.arrivalDate
  );
  const [signedEndDate, setSignedEndDate] = useState<string>(
    activeFolder?.endDate || guestDraft.departureDate
  );
  const [signedCityId, setSignedCityId] = useState<string>(
    activeFolder?.primaryCityId || guestDraft.lodgingCityId || country.cities[0]?.id || 'abidjan'
  );
  const [signedTravelers, setSignedTravelers] = useState<number>(
    activeFolder?.travelersCount || guestDraft.travelersCount || 2
  );
  const [signedAdults, setSignedAdults] = useState<number>(
    activeFolder?.adultsCount ?? Math.max(1, activeFolder?.travelersCount || guestDraft.adultsCount || 2)
  );
  const [signedChildren, setSignedChildren] = useState<number>(
    activeFolder?.childrenCount ?? guestDraft.childrenCount ?? 0
  );

  useEffect(() => {
    if (!activeFolder) {
      setSignedStartDate(guestDraft.arrivalDate);
      setSignedEndDate(guestDraft.departureDate);
      setSignedCityId(guestDraft.lodgingCityId || country.cities[0]?.id || 'abidjan');
      setSignedTravelers(guestDraft.travelersCount || 2);
      setSignedAdults(guestDraft.adultsCount ?? Math.max(1, guestDraft.travelersCount || 2));
      setSignedChildren(guestDraft.childrenCount ?? 0);
      return;
    }
    setSignedStartDate(activeFolder.startDate);
    setSignedEndDate(activeFolder.endDate);
    setSignedCityId(activeFolder.primaryCityId);
    setSignedTravelers(activeFolder.travelersCount);
    setSignedAdults(activeFolder.adultsCount ?? Math.max(1, activeFolder.travelersCount));
    setSignedChildren(activeFolder.childrenCount ?? 0);
  }, [
    activeFolder?.id,
    activeFolder?.startDate,
    activeFolder?.endDate,
    activeFolder?.primaryCityId,
    activeFolder?.travelersCount,
    activeFolder?.adultsCount,
    activeFolder?.childrenCount,
  ]);

  const arrivalDate = isSignedIn && activeFolder ? signedStartDate : guestDraft.arrivalDate;
  const departureDate = isSignedIn && activeFolder ? signedEndDate : guestDraft.departureDate;
  const lodgingCityId = isSignedIn && activeFolder ? signedCityId : guestDraft.lodgingCityId;
  const travelersCount = isSignedIn && activeFolder ? signedTravelers : guestDraft.travelersCount;
  const adultsCount = isSignedIn && activeFolder ? signedAdults : (guestDraft.adultsCount ?? Math.max(1, guestDraft.travelersCount || 2));
  const childrenCount = isSignedIn && activeFolder ? signedChildren : (guestDraft.childrenCount ?? 0);

  const arrivalTime = isSignedIn && activeFolder ? signedMeta.arrivalTime : guestDraft.arrivalTime;
  const arrivalAirport = isSignedIn && activeFolder ? signedMeta.arrivalAirport : guestDraft.arrivalAirport;
  const departureTime = isSignedIn && activeFolder ? signedMeta.departureTime : guestDraft.departureTime;
  const departureAirport = isSignedIn && activeFolder ? signedMeta.departureAirport : guestDraft.departureAirport;
  const luggageCount = isSignedIn && activeFolder ? signedMeta.luggageCount : guestDraft.luggageCount;
  const dayCities = isSignedIn && activeFolder ? signedMeta.dayCities : guestDraft.dayCities;

  const minAllowedIso = useMemo(
    () => addDaysIso(getTodayIso(), Math.max(0, Number(countrySetting?.minBookingAdvanceDays ?? 1))),
    [countrySetting?.minBookingAdvanceDays]
  );

  const stayDatesValidation = useMemo(
    () =>
      validateStayDates({
        arrivalDate,
        departureDate,
        minAdvanceDays: countrySetting?.minBookingAdvanceDays,
        maxStayNights: countrySetting?.maxStayNights,
      }),
    [arrivalDate, departureDate, countrySetting?.minBookingAdvanceDays, countrySetting?.maxStayNights]
  );

  const flightTimesValidation = useMemo(
    () =>
      validateFlightTimesCoherence({
        arrivalDate,
        arrivalTime,
        departureDate,
        departureTime,
      }),
    [arrivalDate, arrivalTime, departureDate, departureTime]
  );

  const travelersValidation = useMemo(
    () =>
      validateTravelersBreakdown({
        travelersCount,
        adultsCount,
        childrenCount,
        maxTravelers: countrySetting?.maxTravelersPerFolder,
      }),
    [travelersCount, adultsCount, childrenCount, countrySetting?.maxTravelersPerFolder]
  );

  const arrivalAirportValidation = useMemo(
    () =>
      sanitizePlainText(arrivalAirport, {
        fieldLabel: 'Aéroport ou point d’entrée',
        required: true,
        minLength: 3,
        maxLength: 140,
      }),
    [arrivalAirport]
  );

  const departureAirportValidation = useMemo(
    () =>
      sanitizePlainText(departureAirport, {
        fieldLabel: 'Aéroport de départ',
        required: true,
        minLength: 3,
        maxLength: 140,
      }),
    [departureAirport]
  );

  const isStep1Coherent = Boolean(
    stayDatesValidation.valid &&
      flightTimesValidation.valid &&
      travelersValidation.valid &&
      arrivalAirportValidation.valid &&
      departureAirportValidation.valid
  );

  const step1ErrorSummary =
    stayDatesValidation.errors.arrivalDate ||
    stayDatesValidation.errors.departureDate ||
    flightTimesValidation.errors.arrivalTime ||
    flightTimesValidation.errors.departureTime ||
    travelersValidation.errors.travelersCount ||
    travelersValidation.errors.adultsCount ||
    travelersValidation.errors.childrenCount ||
    arrivalAirportValidation.error ||
    departureAirportValidation.error ||
    '';

  const updateStayField = (patch: {
    arrivalDate?: string;
    departureDate?: string;
    lodgingCityId?: string;
    travelersCount?: number;
    adultsCount?: number;
    childrenCount?: number;
  }) => {
    setStepGateError('');
    if (isSignedIn && activeFolder) {
      const nextStart = patch.arrivalDate ?? signedStartDate;
      const nextEnd = patch.departureDate ?? signedEndDate;
      const nextCity = patch.lodgingCityId ?? signedCityId;
      const nextTravelers = patch.travelersCount ?? signedTravelers;
      const nextAdults = patch.adultsCount ?? signedAdults;
      const nextChildren = patch.childrenCount ?? signedChildren;
      if (patch.arrivalDate !== undefined) setSignedStartDate(patch.arrivalDate);
      if (patch.departureDate !== undefined) setSignedEndDate(patch.departureDate);
      if (patch.lodgingCityId !== undefined) setSignedCityId(patch.lodgingCityId);
      if (patch.travelersCount !== undefined) setSignedTravelers(patch.travelersCount);
      if (patch.adultsCount !== undefined) setSignedAdults(patch.adultsCount);
      if (patch.childrenCount !== undefined) setSignedChildren(patch.childrenCount);

      const dCheck = validateStayDates({
        arrivalDate: nextStart,
        departureDate: nextEnd,
        minAdvanceDays: countrySetting?.minBookingAdvanceDays,
        maxStayNights: countrySetting?.maxStayNights,
      });
      const tCheck = validateTravelersBreakdown({
        travelersCount: nextTravelers,
        adultsCount: nextAdults,
        childrenCount: nextChildren,
        maxTravelers: countrySetting?.maxTravelersPerFolder,
      });
      if (onUpdateFolderDatesOrCity && dCheck.valid && tCheck.valid) {
        void onUpdateFolderDatesOrCity({
          startDate: nextStart,
          endDate: nextEnd,
          primaryCityId: nextCity,
          travelersCount: nextTravelers,
          adultsCount: nextAdults,
          childrenCount: nextChildren,
          arrivalFlightTime: arrivalTime,
          returnFlightTime: departureTime,
        });
      }
    } else {
      onUpdateGuestDraft((prev) => ({
        ...prev,
        ...patch,
      }));
    }
  };

  const getCityName = (cityId: string) =>
    country.cities.find((c) => c.id === cityId)?.name || cityId;

  const stayDates = useMemo(
    () => enumerateStayDates(arrivalDate, departureDate),
    [arrivalDate, departureDate]
  );

  const nightsCount = Math.max(1, stayDates.length - 1);

  const resolvedDayCities = useMemo(() => {
    const out: Record<string, string> = {};
    let current = lodgingCityId || country.cities[0]?.id || 'abidjan';
    for (const d of stayDates) {
      if (dayCities[d]) {
        current = dayCities[d];
      } else {
        const dayAccom = items.find((it) => it.date === d && it.category === 'accommodation');
        if (dayAccom?.cityId) current = dayAccom.cityId;
      }
      out[d] = current;
    }
    return out;
  }, [stayDates, dayCities, lodgingCityId, country.cities, items]);

  const lastNightCityId =
    stayDates.length > 0
      ? resolvedDayCities[stayDates[stayDates.length - 1]] || lodgingCityId
      : lodgingCityId;

  const departureMargin = useMemo(
    () => computeRecommendedHotelDeparture(departureTime, lastNightCityId),
    [departureTime, lastNightCityId]
  );

  // Items partitioned cleanly for each step
  const sortedItems = useMemo(
    () =>
      [...items].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.startTime.localeCompare(b.startTime);
      }),
    [items]
  );

  const arrivalTransports = useMemo(
    () =>
      sortedItems.filter(
        (it) => it.category === 'transport' && it.date === arrivalDate
      ),
    [sortedItems, arrivalDate]
  );

  const lodgingItems = useMemo(
    () => sortedItems.filter((it) => it.category === 'accommodation'),
    [sortedItems]
  );

  const departureTransports = useMemo(
    () =>
      sortedItems.filter(
        (it) => it.category === 'transport' && it.date === departureDate
      ),
    [sortedItems, departureDate]
  );

  const principalCarrier = useMemo(
    () =>
      sortedItems.find(
        (it) =>
          it.category === 'transport' &&
          !it.serviceId?.includes('vtc') &&
          !it.serviceTitle.toLowerCase().includes('taxi')
      ) || null,
    [sortedItems]
  );

  const isFolderPaid = useMemo(() => {
    if (!activeFolder) return false;
    return (
      activeFolder.status === 'paid' ||
      activeFolder.status === 'active' ||
      clientReservations.some(
        (r) => r.folderId === activeFolder.id && r.paymentStatus === 'succeeded'
      )
    );
  }, [activeFolder, clientReservations]);

  const isFolderReadOnly = useMemo(() => {
    if (isFolderPaid) return true;
    return ['completed', 'archived', 'abandoned', 'expired'].includes(
      activeFolder?.status || ''
    );
  }, [isFolderPaid, activeFolder?.status]);

  const activeTranslationReservation = useMemo(() => {
    return (
      clientReservations.find(
        (r) =>
          (!activeFolder || r.folderId === activeFolder.id) &&
          r.category === 'translation' &&
          !['cancelled', 'refunded', 'rejected'].includes(r.status)
      ) || null
    );
  }, [clientReservations, activeFolder]);

  const hasTranslationSelected = useMemo(
    () =>
      Boolean(activeTranslationReservation) ||
      sortedItems.some((it) => it.category === 'translation'),
    [activeTranslationReservation, sortedItems]
  );

  const matchingTranslationCount = useMemo(() => {
    const langLower = translationLang.toLowerCase();
    return catalogue.filter(
      (c) =>
        c.category === 'translation' &&
        (c.countryCode || 'CI') === country.code &&
        c.status === 'published' &&
        (!c.languagesSpoken ||
          c.languagesSpoken.length === 0 ||
          c.languagesSpoken.some((l) => {
            const v = l.toLowerCase();
            if (langLower.includes('mandarin') || langLower.includes('chinois')) {
              return v.includes('mandarin') || v.includes('chinois');
            }
            return v.includes(langLower);
          }))
    ).length;
  }, [catalogue, country.code, translationLang]);

  const stageProgress = useMemo(() => {
    const hasTransport = sortedItems.some((it) => it.category === 'transport');
    const hasAccommodation = sortedItems.some((it) => it.category === 'accommodation');
    const hasSites = sortedItems.some((it) => it.category === 'site');
    const hasRestaurants = sortedItems.some((it) => it.category === 'restaurant');
    const hasServices = sortedItems.some((it) =>
      ['translation', 'shopping', 'wellness', 'guide'].includes(it.category)
    );
    return [
      { key: 'transport' as const, label: 'Transport', done: hasTransport },
      { key: 'accommodation' as const, label: 'Hébergement', done: hasAccommodation },
      { key: 'site' as const, label: 'Visites', done: hasSites },
      { key: 'restaurant' as const, label: 'Restauration', done: hasRestaurants },
      { key: 'services' as const, label: 'Services', done: hasServices },
    ];
  }, [sortedItems]);

  const setStep = (step: GuidedStepNumber) => {
    if (step > 1 && !isStep1Coherent) {
      setStepGateError(
        step1ErrorSummary ||
          'Corrigez les informations d’arrivée (dates, heures ou voyageurs) avant de passer à l’étape suivante.'
      );
      return;
    }
    if (step === 5 && lodgingItems.length === 0) {
      setStepGateError(
        'Ajoutez au moins un hébergement à l’étape 2 avant d’accéder au récapitulatif et au paiement.'
      );
      updateMeta({ currentStep: 2 });
      return;
    }
    setStepGateError('');
    updateMeta({ currentStep: step });
  };

  const lastValidatedBanner = useMemo(() => {
    if (!lastValidatedStage || lastValidatedStage.nonce <= dismissedStageNonce) return null;
    const cat = lastValidatedStage.category;
    if (cat === 'transport') {
      return {
        validatedText: 'Transport validé',
        nextLabel: 'Étape suivante : hébergement',
        onNext: () => setStep(2),
      };
    }
    if (cat === 'accommodation') {
      return {
        validatedText: 'Hébergement validé',
        nextLabel: 'Étape suivante : visites',
        onNext: () => setStep(3),
      };
    }
    if (cat === 'site') {
      return {
        validatedText: 'Visites validées',
        nextLabel: 'Étape suivante : restauration',
        onNext: () => {
          setStep(3);
          onOpenExplorer(lodgingCityId, 'restaurant', undefined, {
            date: arrivalDate,
            targetStep: 3,
            targetDayLabel: 'Restauration',
          });
        },
      };
    }
    if (cat === 'restaurant') {
      return {
        validatedText: 'Restauration validée',
        nextLabel: 'Étape suivante : services complémentaires',
        onNext: () => {
          skipTopScrollRef.current = true;
          setStep(3);
          requestAnimationFrame(() => {
            document
              .getElementById('complementary-services-section')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        },
      };
    }
    return {
      validatedText: 'Service validé',
      nextLabel: 'Étape suivante : récapitulatif & paiement',
      onNext: () => setStep(5),
    };
  }, [lastValidatedStage, dismissedStageNonce, lodgingCityId, arrivalDate, onOpenExplorer]);

  // Step 3 inline item edit
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState<string>('');
  const [editCheckOutDate, setEditCheckOutDate] = useState<string>('');
  const [editTime, setEditTime] = useState<string>('');
  const [editPickupLocation, setEditPickupLocation] = useState<string>('');
  const [editDropoffLocation, setEditDropoffLocation] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [submittingBatch, setSubmittingBatch] = useState<boolean>(false);

  const openInlineItemEditor = (it: JourneyItemDoc) => {
    setEditingItemId(it.id);
    setEditDate(it.date);
    setEditCheckOutDate(it.checkOutDate || addDaysIso(it.date, 1));
    setEditPickupLocation(it.pickupLocation || '');
    setEditDropoffLocation(it.dropoffLocation || '');
    setEditNotes(it.notes || '');
    if (it.category === 'accommodation') {
      setEditTime(it.startTime || '14:00');
      return;
    }
    const svc = catalogue.find((c) => c.id === it.serviceId);
    const matrix = getDayTimeSlotMatrix({
      existingItems: items,
      excludeItemId: it.id,
      date: it.date,
      cityId: it.cityId,
      category: it.category,
      durationMinutes: it.durationMinutes,
      folderStartDate: arrivalDate,
      folderEndDate: departureDate,
      arrivalFlightTime: arrivalTime,
      returnFlightTime: departureTime,
      openingHours: svc?.openingHours,
      serviceId: it.serviceId,
      serviceTitle: it.serviceTitle,
    });
    const available = matrix.filter((s) => s.available);
    const matchesCurrent = available.some((s) => s.startTime === it.startTime);
    setEditTime(matchesCurrent ? it.startTime : available[0]?.startTime || '');
  };

  // Two separated totals computed from active reservations (if any) + planned envisaged items
  const separatedTotals = useMemo(() => {
    const rates = rateInfo?.rates;
    const targetCur = displayCurrency || 'XOF';

    let hotelXof = 0;
    let transportXof = 0;
    let visitOnSiteXof = 0;
    let hasPriceToVerify = false;

    const folderRes = activeFolder
      ? clientReservations.filter(
          (r) =>
            r.folderId === activeFolder.id &&
            !['cancelled', 'rejected'].includes(r.status)
        )
      : [];

    const reservedServiceDates = new Set(
      folderRes.map((r) => `${r.serviceId}::${r.scheduledDate}`)
    );

    // 1. Add real reservations (Online: transport + hébergement only; restaurant/visits: on-site)
    for (const r of folderRes) {
      const provXof = Math.round(
        convertCurrencyIndicative(r.providerPrice || 0, r.currency || 'XOF', 'XOF', rates)
      );
      if (r.hasPriceToVerify) hasPriceToVerify = true;

      if (r.category === 'transport') transportXof += provXof;
      else if (r.category === 'accommodation') hotelXof += provXof;
      else if (r.category === 'site' || r.category === 'translation') {
        visitOnSiteXof += provXof;
      }
    }

    // 2. Add planned items not yet converted to reservations
    for (const it of items) {
      if (it.stage !== 'envisaged') continue;
      if (reservedServiceDates.has(`${it.serviceId}::${it.date}`)) continue;
      if (it.hasPriceToVerify || it.estimatedCost <= 0) {
        if (it.category !== 'restaurant') hasPriceToVerify = true;
      }
      const provXof = Math.round(
        convertCurrencyIndicative(it.estimatedCost || 0, it.currency || 'XOF', 'XOF', rates)
      );

      if (it.category === 'transport') transportXof += provXof;
      else if (it.category === 'accommodation') hotelXof += provXof;
      else if (it.category === 'site' || it.category === 'translation') {
        visitOnSiteXof += provXof;
      }
    }

    const feeAlreadyValidated = effectiveFeeStatus === 'validated';
    const dossierFeeToPayXof = feeAlreadyValidated ? 0 : dossierFeeAmountXof;

    const payNowXof = hotelXof + transportXof + dossierFeeToPayXof;
    const payOnSiteXof = visitOnSiteXof;

    return {
      targetCur,
      hotel: convertCurrencyIndicative(hotelXof, 'XOF', targetCur, rates),
      transport: convertCurrencyIndicative(transportXof, 'XOF', targetCur, rates),
      visitOnSite: convertCurrencyIndicative(visitOnSiteXof, 'XOF', targetCur, rates),
      dossierFeeToPay: convertCurrencyIndicative(dossierFeeToPayXof, 'XOF', targetCur, rates),
      feeAlreadyValidated,
      payNowTotal: convertCurrencyIndicative(payNowXof, 'XOF', targetCur, rates),
      payOnSiteTotal: convertCurrencyIndicative(payOnSiteXof, 'XOF', targetCur, rates),
      hasPriceToVerify,
    };
  }, [
    activeFolder,
    clientReservations,
    items,
    displayCurrency,
    rateInfo?.rates,
    effectiveFeeStatus,
    dossierFeeAmountXof,
  ]);

  const plannedEnvisagedItems = useMemo(
    () => sortedItems.filter((it) => it.stage === 'envisaged' && !it.isFreeTimeBlock),
    [sortedItems]
  );

  // Context for the persistent "+ Ajouter une prestation" button
  const globalAddContext = useMemo(() => {
    if (currentStep === 1) {
      return {
        cityId: lodgingCityId,
        category: 'transport' as ServiceCategory,
        date: arrivalDate,
        label: 'Étape 1 · Arrivée',
      };
    }
    if (currentStep === 2) {
      return {
        cityId: lodgingCityId,
        category: 'accommodation' as ServiceCategory,
        date: arrivalDate,
        label: 'Étape 2 · Hébergement',
      };
    }
    if (currentStep === 4) {
      return {
        cityId: lastNightCityId,
        category: 'transport' as ServiceCategory,
        date: departureDate,
        label: 'Étape 4 · Départ',
      };
    }
    return {
      cityId: lodgingCityId,
      category: undefined,
      date: arrivalDate,
      label: `Étape ${currentStep} · Mon séjour`,
    };
  }, [currentStep, lodgingCityId, arrivalDate, lastNightCityId, departureDate]);

  const stepsMeta: Array<{
    num: GuidedStepNumber;
    short: string;
    title: string;
  }> = [
    { num: 1, short: '1. Arrivée', title: 'Arrivée & Transfert aéroport' },
    { num: 2, short: '2. Hébergement', title: 'Hébergement principal' },
    { num: 3, short: '3. Séjour', title: 'Programme jour par jour' },
    { num: 4, short: '4. Départ', title: 'Départ & Marge avant le vol' },
    { num: 5, short: '5. Paiement', title: 'Récapitulatif & Paiement' },
  ];

  const renderItemCard = (it: JourneyItemDoc) => {
    const isEditing = editingItemId === it.id;
    const isItemLocked =
      isFolderReadOnly || it.stage === 'accepted' || it.stage === 'confirmed';
    const svcForEdit = isEditing ? catalogue.find((c) => c.id === it.serviceId) : undefined;
    const editAvailableSlots =
      isEditing && it.category !== 'accommodation'
        ? getDayTimeSlotMatrix({
            existingItems: items,
            excludeItemId: it.id,
            date: editDate || it.date,
            cityId: it.cityId,
            category: it.category,
            durationMinutes: it.durationMinutes,
            folderStartDate: arrivalDate,
            folderEndDate: departureDate,
            arrivalFlightTime: arrivalTime,
            returnFlightTime: departureTime,
            openingHours: svcForEdit?.openingHours,
            serviceId: it.serviceId,
            serviceTitle: it.serviceTitle,
          }).filter((s) => s.available)
        : [];
    const canSaveInlineEdit =
      !savingEdit &&
      Boolean(editDate) &&
      (it.category === 'accommodation'
        ? Boolean(editCheckOutDate && editCheckOutDate > editDate)
        : editAvailableSlots.some((s) => s.startTime === editTime));

    return (
      <div
        key={it.id}
        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {it.startTime}–{it.endTime}
              </span>
              <span>·</span>
              <span>{t.categories[it.category]}</span>
              <span>·</span>
              <span className="capitalize inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-400 font-medium">
                <MapPin className="w-3 h-3" />
                {getCityName(it.cityId)}
              </span>
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {it.serviceTitle}
            </h4>
            {it.checkOutDate && (
              <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                Séjour : du {it.date} au {it.checkOutDate}
              </p>
            )}
            {(it.pickupLocation || it.dropoffLocation) && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Trajet : {it.pickupLocation || 'Aéroport'} →{' '}
                {it.dropoffLocation || getCityName(it.cityId)}
              </p>
            )}
            {it.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{it.notes}</p>
            )}
            <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
              {it.estimatedCost > 0
                ? formatMoney(it.estimatedCost, it.currency)
                : 'Tarif à confirmer'}
              {' · '}
              <span className="font-sans text-slate-500">
                {it.stage === 'envisaged'
                  ? 'Dans mon séjour'
                  : it.stage === 'requested'
                  ? 'Demande envoyée'
                  : it.stage === 'accepted'
                  ? 'Acceptée'
                  : 'Confirmée'}
              </span>
            </p>
          </div>

          {!isItemLocked && (
            <div className="flex items-center gap-1 shrink-0">
              {onUpdateItem && (
                <button
                  type="button"
                  onClick={() => {
                    if (isEditing) {
                      setEditingItemId(null);
                    } else {
                      openInlineItemEditor(it);
                    }
                  }}
                  className="min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isEditing ? 'Fermer' : 'Modifier'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onDeleteItem(it.id)}
                aria-label="Retirer de mon séjour"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {!isItemLocked && isEditing && onUpdateItem && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!canSaveInlineEdit) return;
              setSavingEdit(true);
              try {
                await onUpdateItem(
                  it,
                  editDate,
                  it.category === 'accommodation' ? it.startTime || '14:00' : editTime,
                  editNotes.trim(),
                  {
                    ...(it.category === 'accommodation'
                      ? { checkOutDate: editCheckOutDate }
                      : {}),
                    ...(it.category === 'transport'
                      ? {
                          pickupLocation: editPickupLocation.trim(),
                          dropoffLocation: editDropoffLocation.trim(),
                        }
                      : {}),
                  }
                );
                setEditingItemId(null);
              } finally {
                setSavingEdit(false);
              }
            }}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {it.category === 'accommodation' ? 'Date d’arrivée' : 'Date'}
                </label>
                <input
                  type="date"
                  min={arrivalDate || minAllowedIso}
                  max={departureDate || undefined}
                  value={editDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setEditDate(nextDate);
                    if (it.category === 'accommodation') {
                      if (!editCheckOutDate || editCheckOutDate <= nextDate) {
                        setEditCheckOutDate(addDaysIso(nextDate, 1));
                      }
                      return;
                    }
                    const nextSlots = getDayTimeSlotMatrix({
                      existingItems: items,
                      excludeItemId: it.id,
                      date: nextDate,
                      cityId: it.cityId,
                      category: it.category,
                      durationMinutes: it.durationMinutes,
                      folderStartDate: arrivalDate,
                      folderEndDate: departureDate,
                      arrivalFlightTime: arrivalTime,
                      returnFlightTime: departureTime,
                      openingHours: svcForEdit?.openingHours,
                      serviceId: it.serviceId,
                      serviceTitle: it.serviceTitle,
                    }).filter((s) => s.available);
                    if (!nextSlots.some((s) => s.startTime === editTime)) {
                      setEditTime(nextSlots[0]?.startTime || '');
                    }
                  }}
                  required
                  className="w-full min-h-[40px] px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              {it.category === 'accommodation' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Date de départ
                  </label>
                  <input
                    type="date"
                    min={editDate ? addDaysIso(editDate, 1) : minAllowedIso}
                    value={editCheckOutDate}
                    onChange={(e) => setEditCheckOutDate(e.target.value)}
                    required
                    className="w-full min-h-[40px] px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Créneau ({editAvailableSlots.length} disponible{editAvailableSlots.length > 1 ? 's' : ''})
                  </label>
                  {editAvailableSlots.length > 0 ? (
                    <select
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      required
                      className="w-full min-h-[40px] px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {editAvailableSlots.map((slot) => (
                        <option key={slot.startTime} value={slot.startTime}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 py-2">
                      Aucun créneau libre ce jour.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Note / précision
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Note / précision..."
                  className="w-full min-h-[40px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {it.category === 'transport' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Lieu de prise en charge
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editPickupLocation}
                    onChange={(e) => setEditPickupLocation(e.target.value)}
                    placeholder="Ex : Aéroport FHB Abidjan ou hôtel"
                    className="w-full min-h-[40px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Lieu de dépose / destination
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editDropoffLocation}
                    onChange={(e) => setEditDropoffLocation(e.target.value)}
                    placeholder="Ex : Cocody, Plateau, Grand-Bassam..."
                    className="w-full min-h-[40px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="submit"
                disabled={!canSaveInlineEdit}
                className="min-h-[40px] px-3.5 text-xs font-bold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-lg disabled:opacity-45"
              >
                {savingEdit ? 'Enregistrement...' : 'Valider la modification'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-5">
      {/* Guided Header + Persistent "+ Ajouter une prestation" CTA */}
      <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              Parcours guidé · {country.nameFr} · {items.length} étape{items.length > 1 ? 's' : ''}
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {stepsMeta.find((s) => s.num === currentStep)?.title}
            </h2>
          </div>

          {isFolderReadOnly ? (
            <span className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
              <Lock className="w-4 h-4 text-emerald-600" />
              <span>Dossier payé / clôturé — lecture seule</span>
            </span>
          ) : currentStep !== 5 ? (
            <button
              type="button"
              onClick={() =>
                onOpenExplorer(globalAddContext.cityId, globalAddContext.category, undefined, {
                  date: globalAddContext.date,
                  targetStep: currentStep,
                  targetDayLabel: globalAddContext.label,
                })
              }
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter une prestation</span>
            </button>
          ) : null}
        </div>

        {/* 5-Step Chronological Stepper */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {stepsMeta.map((st) => {
            const active = currentStep === st.num;
            const done = currentStep > st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => setStep(st.num)}
                className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold text-center transition-colors border ${
                  active
                    ? 'bg-[#0B192C] text-white border-[#0B192C] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                    : done
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <span className="block truncate">{st.short}</span>
              </button>
            );
          })}
        </div>

        {/* A2: Chronological Stage Validation Bar (Transport -> Hébergement -> Visites -> Restauration -> Services) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          {stageProgress.map((st) => (
            <span
              key={st.key}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold ${
                st.done
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              {st.done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              <span>{st.label}{st.done ? ' validé' : ''}</span>
            </span>
          ))}
        </div>

        {stepGateError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{stepGateError}</span>
          </div>
        )}
      </div>

      {/* A2: Auto-Return Validated Stage Banner with Next Chronological Action */}
      {lastValidatedBanner && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{lastValidatedBanner.validatedText}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDismissedStageNonce(lastValidatedStage?.nonce || Date.now());
                lastValidatedBanner.onNext();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl transition-colors"
            >
              <span>{lastValidatedBanner.nextLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDismissedStageNonce(lastValidatedStage?.nonce || Date.now())}
              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 1: ARRIVÉE & TRANSFERT AÉROPORT
         ================================================================= */}
      {currentStep === 1 && (
        <div className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <PlaneLanding className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Quand et où arrivez-vous en {country.nameFr} ?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Ces informations organisent votre transfert depuis l’aéroport et calculent automatiquement les dates de votre hébergement.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date d’arrivée
              </label>
              <input
                type="date"
                disabled={isFolderReadOnly}
                min={minAllowedIso}
                value={arrivalDate}
                onChange={(e) => {
                  const next = e.target.value;
                  const patch: { arrivalDate: string; departureDate?: string } = {
                    arrivalDate: next,
                  };
                  if (next && (!departureDate || departureDate <= next)) {
                    patch.departureDate = addDaysIso(next, 3);
                  }
                  updateStayField(patch);
                }}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  stayDatesValidation.errors.arrivalDate
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {stayDatesValidation.errors.arrivalDate && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {stayDatesValidation.errors.arrivalDate}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date de départ prévue
              </label>
              <input
                type="date"
                disabled={isFolderReadOnly}
                min={arrivalDate ? addDaysIso(arrivalDate, 1) : minAllowedIso}
                value={departureDate}
                onChange={(e) => updateStayField({ departureDate: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  stayDatesValidation.errors.departureDate
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {stayDatesValidation.errors.departureDate && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {stayDatesValidation.errors.departureDate}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Heure d’atterrissage prévue
              </label>
              <input
                type="time"
                disabled={isFolderReadOnly}
                value={arrivalTime}
                onChange={(e) => updateMeta({ arrivalTime: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  flightTimesValidation.errors.arrivalTime
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {flightTimesValidation.errors.arrivalTime && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {flightTimesValidation.errors.arrivalTime}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ville d’hébergement à l’arrivée
              </label>
              <select
                disabled={isFolderReadOnly}
                value={lodgingCityId}
                onChange={(e) => updateStayField({ lodgingCityId: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
              >
                {country.cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.region})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Aéroport / point d’entrée
              </label>
              <input
                type="text"
                maxLength={140}
                disabled={isFolderReadOnly}
                value={arrivalAirport}
                onChange={(e) => updateMeta({ arrivalAirport: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  arrivalAirportValidation.error
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {arrivalAirportValidation.error && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {arrivalAirportValidation.error}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  Adultes (18 ans et +)
                </span>
              </label>
              <NumericField
                min={1}
                max={Number(countrySetting?.maxTravelersPerFolder ?? 30)}
                disabled={isFolderReadOnly}
                value={adultsCount}
                onValueChange={(nextAdults) => {
                  const cleanAdults = Math.max(1, Math.round(nextAdults || 1));
                  updateStayField({
                    adultsCount: cleanAdults,
                    childrenCount,
                    travelersCount: cleanAdults + childrenCount,
                  });
                }}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  travelersValidation.errors.adultsCount || travelersValidation.errors.travelersCount
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Enfants (&lt; 18 ans) · Total : {travelersCount} pers.
              </label>
              <NumericField
                min={0}
                max={Math.max(0, Number(countrySetting?.maxTravelersPerFolder ?? 30) - 1)}
                disabled={isFolderReadOnly}
                value={childrenCount}
                onValueChange={(nextChildren) => {
                  const cleanChildren = Math.max(0, Math.round(nextChildren || 0));
                  updateStayField({
                    adultsCount,
                    childrenCount: cleanChildren,
                    travelersCount: adultsCount + cleanChildren,
                  });
                }}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  travelersValidation.errors.childrenCount || travelersValidation.errors.travelersCount
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {(travelersValidation.errors.travelersCount ||
                travelersValidation.errors.adultsCount ||
                travelersValidation.errors.childrenCount) && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {travelersValidation.errors.travelersCount ||
                    travelersValidation.errors.adultsCount ||
                    travelersValidation.errors.childrenCount}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Luggage className="w-3.5 h-3.5" />
                  Bagages en soute
                </span>
              </label>
              <NumericField
                min={0}
                max={30}
                disabled={isFolderReadOnly}
                value={luggageCount}
                onValueChange={(next) => updateMeta({ luggageCount: next })}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-teal-600" />
                  <span>Transfert aéroport vers {getCityName(lodgingCityId)}</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {arrivalTransports.length > 0
                    ? 'Transport d’arrivée validé et scellé dans votre dossier.'
                    : principalCarrier
                    ? `Transporteur principal déjà retenu : ${principalCarrier.serviceTitle}.`
                    : `Choisissez un véhicule vérifié adapté à ${travelersCount} voyageur(s) et ${luggageCount} bagage(s).`}
                </p>
              </div>
              {arrivalTransports.length === 0 ? (
                !isFolderReadOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExplorer(country.cities[0]?.id || lodgingCityId || 'abidjan', 'transport', undefined, {
                        date: arrivalDate,
                        targetStep: 1,
                        targetDayLabel: `Étape 1 · Transfert arrivée (${arrivalDate})`,
                      })
                    }
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-600 rounded-xl transition-colors"
                  >
                    <Car className="w-4 h-4" />
                    <span>Choisir un transfert aéroport</span>
                  </button>
                )
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Choix validé</span>
                  </span>
                  {!isFolderReadOnly && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteItem(arrivalTransports[0].id);
                        onOpenExplorer(country.cities[0]?.id || lodgingCityId || 'abidjan', 'transport', undefined, {
                          date: arrivalDate,
                          targetStep: 1,
                          targetDayLabel: `Étape 1 · Modifier le transfert (${arrivalDate})`,
                        });
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {arrivalTransports.length > 0 && (
              <div className="space-y-2 pt-1">{arrivalTransports.map(renderItemCard)}</div>
            )}
          </div>

          {/* C1 + C2: Optional Translation / Interpreter Service & Custom Request */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  Option : Interprète / Traducteur sur place (Côte d’Ivoire)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {matchingTranslationCount > 0
                    ? `Pour votre accueil à l’aéroport, vos rendez-vous professionnels ou vos déplacements quotidiens (${matchingTranslationCount} profil(s) disponible(s) dans la langue choisie, règlement sur place).`
                    : 'Besoin d’un accompagnement bilingue (aéroport, rendez-vous ou visites) ? Aucun profil listé pour cette langue — envoyez une demande sur mesure à la conciergerie AMARO.'}
                </p>
              </div>
              {!isFolderReadOnly && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenExplorer(lodgingCityId, 'translation', undefined, {
                      date: arrivalDate,
                      targetStep: 1,
                      targetDayLabel: `Interprète ${translationLang} (${translationScope === 'full_stay' ? 'tout le séjour' : 'jours précis'})`,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
                >
                  <span>Choisir un interprète</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select
                disabled={isFolderReadOnly}
                value={translationLang}
                onChange={(e) => setTranslationLang(e.target.value)}
                aria-label="Langue d'interprétariat"
                className="min-h-[44px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-semibold disabled:opacity-60"
              >
                {[
                  'Anglais',
                  'Français',
                  'Espagnol',
                  'Arabe',
                  'Portugais',
                  'Allemand',
                  'Chinois (Mandarin)',
                ].map((lng) => (
                  <option key={lng} value={lng}>
                    Langue : {lng}
                  </option>
                ))}
              </select>
              <select
                disabled={isFolderReadOnly}
                value={translationScope}
                onChange={(e) => setTranslationScope(e.target.value as 'full_stay' | 'specific_days')}
                aria-label="Durée de l'interprète"
                className="min-h-[44px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-semibold disabled:opacity-60"
              >
                <option value="full_stay">Pour tout le séjour</option>
                <option value="specific_days">Pour des jours précis</option>
              </select>
            </div>

            {!isFolderReadOnly && onRequestConciergeInterpreter && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomInterpreterForm((v) => !v)}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border border-teal-600 text-teal-800 dark:text-teal-300 bg-white dark:bg-slate-900 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                  >
                    {matchingTranslationCount === 0
                      ? 'Demander un interprète sur mesure'
                      : 'Besoin d’un interprète sur mesure ?'}
                  </button>

                  {hasTranslationSelected && (
                    <button
                      type="button"
                      onClick={() => setShowChangeInterpreterForm((v) => !v)}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border border-amber-500 text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                    >
                      Demander un changement d’interprète
                    </button>
                  )}
                </div>

                {showCustomInterpreterForm && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Précisez vos besoins ({translationLang},{' '}
                      {translationScope === 'full_stay' ? 'tout le séjour' : 'jours précis'})
                    </label>
                    <textarea
                      rows={2}
                      value={customInterpreterNote}
                      onChange={(e) => setCustomInterpreterNote(e.target.value)}
                      placeholder="Ex : besoin d’un interprète bilingue pour rendez-vous professionnels du 12 au 14..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <button
                      type="button"
                      disabled={customInterpreterBusy}
                      onClick={async () => {
                        if (!isSignedIn) {
                          onRequireSignIn();
                          return;
                        }
                        setCustomInterpreterBusy(true);
                        try {
                          const res = await onRequestConciergeInterpreter({
                            requestType: 'custom_interpreter',
                            language: translationLang,
                            date: arrivalDate,
                            cityId: lodgingCityId,
                            reason:
                              customInterpreterNote.trim() ||
                              `Demande sur mesure (${translationScope === 'full_stay' ? 'tout le séjour' : 'jours précis'})`,
                          });
                          setCustomInterpreterFeedback({
                            ok: res.ok,
                            message:
                              res.message ||
                              (res.ok
                                ? 'Demande transmise à l’équipe AMARO.'
                                : 'Impossible d’envoyer la demande.'),
                            whatsappUrl: res.whatsappUrl,
                          });
                          if (res.ok) {
                            setShowCustomInterpreterForm(false);
                            setCustomInterpreterNote('');
                          }
                        } finally {
                          setCustomInterpreterBusy(false);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-600 rounded-xl disabled:opacity-50"
                    >
                      {customInterpreterBusy
                        ? 'Envoi en cours...'
                        : 'Envoyer la demande à AMARO'}
                    </button>
                  </div>
                )}

                {customInterpreterFeedback && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                      customInterpreterFeedback.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <p className="font-semibold">{customInterpreterFeedback.message}</p>
                    {toSafeExternalUrl(customInterpreterFeedback.whatsappUrl) && (
                      <a
                        href={toSafeExternalUrl(customInterpreterFeedback.whatsappUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                      >
                        Poursuivre sur WhatsApp AMARO
                      </a>
                    )}
                  </div>
                )}

                {showChangeInterpreterForm && hasTranslationSelected && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Motif du changement d’interprète
                    </label>
                    <textarea
                      rows={2}
                      value={changeInterpreterNote}
                      onChange={(e) => setChangeInterpreterNote(e.target.value)}
                      placeholder="Ex : souhait d’un profil spécialisé ou changement d’horaire..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <button
                      type="button"
                      disabled={changeInterpreterBusy}
                      onClick={async () => {
                        if (!isSignedIn) {
                          onRequireSignIn();
                          return;
                        }
                        setChangeInterpreterBusy(true);
                        try {
                          const res = await onRequestConciergeInterpreter({
                            requestType: 'interpreter_change',
                            language: translationLang,
                            date: activeTranslationReservation?.scheduledDate || arrivalDate,
                            cityId: activeTranslationReservation?.cityId || lodgingCityId,
                            reservationId: activeTranslationReservation?.id,
                            reason:
                              changeInterpreterNote.trim() ||
                              'Changement d’interprète demandé par le client.',
                          });
                          setChangeInterpreterFeedback({
                            ok: res.ok,
                            message:
                              res.message ||
                              (res.ok
                                ? 'Demande de changement transmise à AMARO.'
                                : 'Impossible d’envoyer la demande.'),
                            whatsappUrl: res.whatsappUrl,
                          });
                          if (res.ok) {
                            setShowChangeInterpreterForm(false);
                            setChangeInterpreterNote('');
                          }
                        } finally {
                          setChangeInterpreterBusy(false);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl disabled:opacity-50"
                    >
                      {changeInterpreterBusy
                        ? 'Envoi en cours...'
                        : 'Confirmer le changement d’interprète'}
                    </button>
                  </div>
                )}

                {changeInterpreterFeedback && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                      changeInterpreterFeedback.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <p className="font-semibold">{changeInterpreterFeedback.message}</p>
                    {toSafeExternalUrl(changeInterpreterFeedback.whatsappUrl) && (
                      <a
                        href={toSafeExternalUrl(changeInterpreterFeedback.whatsappUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                      >
                        Contacter la conciergerie WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl transition-colors"
            >
              <span>Valider l’arrivée et choisir l’hébergement</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 2: HÉBERGEMENT (DATES AUTO-DÉDUITES)
         ================================================================= */}
      {currentStep === 2 && (
        <div className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
          {/* Résumé du transport sélectionné à l'étape 1 + bouton Modifier */}
          <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                Transport d’arrivée sélectionné
              </p>
              {arrivalTransports.length > 0 ? (
                <>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {arrivalTransports[0].serviceTitle}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                    {arrivalTransports[0].date} · {arrivalTransports[0].startTime}
                    {arrivalTransports[0].pickupLocation || arrivalTransports[0].dropoffLocation
                      ? ` · ${arrivalTransports[0].pickupLocation || 'Aéroport'} → ${
                          arrivalTransports[0].dropoffLocation || getCityName(lodgingCityId)
                        }`
                      : ''}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Aucun transfert d’arrivée sélectionné pour le {arrivalDate} ({travelersCount} voyageur{travelersCount > 1 ? 's' : ''}).
                </p>
              )}
            </div>
            {!isFolderReadOnly && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-teal-600 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier</span>
              </button>
            )}
          </div>

          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Hébergement à {getCityName(lodgingCityId)} ({nightsCount} nuit{nightsCount > 1 ? 's' : ''})
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Dates déduites de votre arrivée : check-in dès <strong>14:00</strong> le{' '}
                <strong className="font-mono">{arrivalDate}</strong>, check-out avant <strong>12:00</strong> le{' '}
                <strong className="font-mono">{departureDate}</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ville d’hébergement
              </label>
              <select
                disabled={isFolderReadOnly}
                value={lodgingCityId}
                onChange={(e) => updateStayField({ lodgingCityId: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
              >
                {country.cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Arrivée hôtel (Check-in 14h)
              </label>
              <input
                type="date"
                disabled={isFolderReadOnly}
                min={minAllowedIso}
                value={arrivalDate}
                onChange={(e) => updateStayField({ arrivalDate: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border rounded-xl disabled:opacity-60 ${
                  stayDatesValidation.errors.arrivalDate
                    ? 'border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {stayDatesValidation.errors.arrivalDate && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {stayDatesValidation.errors.arrivalDate}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Départ fin de séjour (Check-out 12h)
              </label>
              <input
                type="date"
                disabled={isFolderReadOnly}
                min={arrivalDate ? addDaysIso(arrivalDate, 1) : minAllowedIso}
                value={departureDate}
                onChange={(e) => updateStayField({ departureDate: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border rounded-xl disabled:opacity-60 ${
                  stayDatesValidation.errors.departureDate
                    ? 'border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {stayDatesValidation.errors.departureDate && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {stayDatesValidation.errors.departureDate}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                {lodgingItems.length > 0
                  ? `Hébergement validé et scellé (${lodgingItems.length} sélectionné)`
                  : `Sélectionnez un hébergement vérifié à ${getCityName(lodgingCityId)}`}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {lodgingItems.length > 0
                  ? isFolderReadOnly
                    ? 'Dossier réglé ou clôturé : votre hébergement est verrouillé.'
                    : 'Vous pouvez modifier votre choix tant que le dossier n’est pas payé.'
                  : 'Vous pourrez ajouter d’autres villes plus tard à l’étape 3 si vous changez de ville.'}
              </p>
            </div>
            {lodgingItems.length === 0 ? (
              !isFolderReadOnly && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenExplorer(lodgingCityId, 'accommodation', undefined, {
                      date: arrivalDate,
                      targetStep: 2,
                      targetDayLabel: `Étape 2 · Hébergement à ${getCityName(lodgingCityId)}`,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-600 rounded-xl transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  <span>Choisir un hébergement à {getCityName(lodgingCityId)}</span>
                </button>
              )
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Hébergement validé</span>
                </span>
                {!isFolderReadOnly && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteItem(lodgingItems[0].id);
                      onOpenExplorer(lodgingCityId, 'accommodation', undefined, {
                        date: arrivalDate,
                        targetStep: 2,
                        targetDayLabel: `Étape 2 · Modifier l’hébergement`,
                      });
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modifier</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {lodgingItems.length > 0 && (
            <div className="space-y-2">{lodgingItems.map(renderItemCard)}</div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Étape 1 · Arrivée</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl transition-colors"
            >
              <span>Valider l’hébergement et passer au programme</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 3: SÉJOUR JOUR PAR JOUR (+ DÉTECTION CHANGEMENT DE VILLE)
         ================================================================= */}
      {currentStep === 3 && (
        <div className="space-y-4">
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                Organisez chaque journée à votre rythme (repas, visites, temps libre). Si vous changez de ville, les suggestions de transport interurbain et d’hébergement apparaissent automatiquement.
              </span>
            </div>
            <span className="font-mono text-slate-500">
              Max {countrySetting?.maxVisitsSameCityDay ?? 4} visites/jour même ville ·{' '}
              {countrySetting?.maxVisitsCityChangeDay ?? 2} jour de trajet
            </span>
          </div>

          {stayDates.map((date, idx) => {
            const dayCityId = resolvedDayCities[date] || lodgingCityId;
            const prevDayCityId = idx > 0 ? resolvedDayCities[stayDates[idx - 1]] : dayCityId;
            const cityChanged = idx > 0 && dayCityId !== prevDayCityId;
            const dayItems = sortedItems.filter((it) => it.date === date);
            const dayLabel = `Jour ${idx + 1} · ${formatDayHuman(date)}`;

            return (
              <div
                key={date}
                className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="space-y-0.5">
                    <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                      {dayLabel} ({date})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-slate-500">Ville du jour :</label>
                      <select
                        disabled={isFolderReadOnly}
                        value={dayCityId}
                        onChange={(e) => {
                          const nextCity = e.target.value;
                          updateMeta({
                            dayCities: {
                              ...dayCities,
                              [date]: nextCity,
                            },
                          });
                        }}
                        aria-label={`Ville du ${dayLabel}`}
                        className="min-h-[38px] px-2.5 py-1 text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-60"
                      >
                        {country.cities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {!isFolderReadOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenExplorer(dayCityId, undefined, undefined, {
                          date,
                          targetStep: 3,
                          targetDayLabel: dayLabel,
                        })
                      }
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter une prestation</span>
                    </button>
                  )}
                </div>

                {/* Automatic City-Change Intercity Logistics Block */}
                {cityChanged && !isFolderReadOnly && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
                      <Car className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Changement de ville détecté : {getCityName(prevDayCityId)} →{' '}
                          {getCityName(dayCityId)}
                        </p>
                        <p className="text-amber-800 dark:text-amber-300">
                          Prévoyez le trajet interurbain (transporteur unique respecté) et votre hébergement à {getCityName(dayCityId)}.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!getBlockingTransportForDate(sortedItems, date) && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenExplorer(prevDayCityId, 'transport', undefined, {
                              date,
                              targetStep: 3,
                              targetDayLabel: `${dayLabel} · Trajet ${getCityName(prevDayCityId)} → ${getCityName(dayCityId)}`,
                            })
                          }
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0B192C] rounded-lg"
                        >
                          <Car className="w-3.5 h-3.5" />
                          <span>Transport vers {getCityName(dayCityId)}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExplorer(dayCityId, 'accommodation', undefined, {
                            date,
                            targetStep: 3,
                            targetDayLabel: `${dayLabel} · Hôtel à ${getCityName(dayCityId)}`,
                          })
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-teal-700 rounded-lg"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Hébergement à {getCityName(dayCityId)}</span>
                      </button>
                    </div>
                  </div>
                )}

                {dayItems.length > 0 ? (
                  <div className="space-y-2">{dayItems.map(renderItemCard)}</div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                    Journée libre pour le moment à {getCityName(dayCityId)}.
                  </p>
                )}

                {/* Quick single-tap category shortcuts (B1 + Point 3 transport coverage guard) */}
                {!isFolderReadOnly && (() => {
                  const blockingTransport = getBlockingTransportForDate(sortedItems, date);
                  return (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExplorer(dayCityId, 'restaurant', undefined, {
                            date,
                            targetStep: 3,
                            targetDayLabel: `${dayLabel} · Restauration`,
                          })
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <Utensils className="w-3.5 h-3.5 text-amber-600" />
                        <span>Restauration</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExplorer(dayCityId, 'site', undefined, {
                            date,
                            targetStep: 3,
                            targetDayLabel: `${dayLabel} · Site touristique`,
                          })
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <Landmark className="w-3.5 h-3.5 text-teal-600" />
                        <span>Site touristique</span>
                      </button>
                      {blockingTransport ? (
                        <div className="inline-flex flex-wrap items-center gap-2">
                          <span className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Transport déjà couvert ({blockingTransport.serviceTitle})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => openInlineItemEditor(blockingTransport)}
                            className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Modifier mon transport</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenExplorer(dayCityId, 'transport', undefined, {
                              date,
                              targetStep: 3,
                              targetDayLabel: `${dayLabel} · Transport`,
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <Car className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          <span>Réserver un transport</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}

          {/* C2: Additional Complementary Services (Shopping, Translation, Wellness) */}
          <div
            id="complementary-services-section"
            className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
          >
            <div className="space-y-0.5">
              <h4 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Ajouter d’autres services
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Complétez votre séjour : interprète / traducteur (rendez-vous ou accompagnement en ville), achats d’artisanat local ou pause bien-être.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={isFolderReadOnly}
                onClick={() =>
                  onOpenExplorer(lodgingCityId, 'shopping', undefined, {
                    date: arrivalDate,
                    targetStep: 3,
                    targetDayLabel: 'Achats & artisanat',
                  })
                }
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-amber-400 disabled:opacity-50"
              >
                + Achats &amp; artisanat
              </button>
              <button
                type="button"
                disabled={isFolderReadOnly}
                onClick={() =>
                  onOpenExplorer(lodgingCityId, 'translation', undefined, {
                    date: arrivalDate,
                    targetStep: 3,
                    targetDayLabel: `Interprète (${translationLang})`,
                  })
                }
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-teal-500 disabled:opacity-50"
              >
                + Traduction / interprète
              </button>
              <button
                type="button"
                disabled={isFolderReadOnly}
                onClick={() =>
                  onOpenExplorer(lodgingCityId, 'wellness', undefined, {
                    date: arrivalDate,
                    targetStep: 3,
                    targetDayLabel: 'Bien-être & détente',
                  })
                }
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-emerald-500 disabled:opacity-50"
              >
                + Bien-être
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Étape 2 · Hébergement</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl transition-colors"
            >
              <span>Valider le programme et organiser le départ</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 4: DÉPART & MARGE AVANT LE VOL
         ================================================================= */}
      {currentStep === 4 && (
        <div className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0B192C] dark:text-amber-400 flex items-center justify-center shrink-0">
              <PlaneTakeoff className="w-5 h-5" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Départ &amp; marge de sécurité avant votre vol
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Calcul automatique incluant 3 h 00 d’enregistrement international et le temps de route depuis {getCityName(lastNightCityId)}.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date de départ
              </label>
              <input
                type="date"
                disabled={isFolderReadOnly}
                min={arrivalDate ? addDaysIso(arrivalDate, 1) : minAllowedIso}
                value={departureDate}
                onChange={(e) => updateStayField({ departureDate: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  stayDatesValidation.errors.departureDate
                    ? 'border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {stayDatesValidation.errors.departureDate && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {stayDatesValidation.errors.departureDate}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Heure du vol retour
              </label>
              <input
                type="time"
                disabled={isFolderReadOnly}
                value={departureTime}
                onChange={(e) => updateMeta({ departureTime: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  flightTimesValidation.errors.departureTime
                    ? 'border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {flightTimesValidation.errors.departureTime && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {flightTimesValidation.errors.departureTime}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Aéroport de départ
              </label>
              <input
                type="text"
                maxLength={140}
                disabled={isFolderReadOnly}
                value={departureAirport}
                onChange={(e) => updateMeta({ departureAirport: e.target.value })}
                className={`w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-60 ${
                  departureAirportValidation.error
                    ? 'border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {departureAirportValidation.error && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {departureAirportValidation.error}
                </p>
              )}
            </div>
          </div>

          {/* Real Margin Calculation Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#0B192C] text-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Horaire recommandé de départ de l’hébergement
              </span>
              <span className="font-mono text-xl sm:text-2xl font-bold text-white">
                {departureMargin.recommendedTime}
                {departureMargin.dayBefore ? ' (la veille !)' : ''}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Trajet {departureMargin.routeLabel} (~{Math.round(departureMargin.roadMinutes / 60 * 10) / 10} h) +{' '}
              3 h 00 de marge aéroport avant votre vol de <strong className="font-mono">{departureTime}</strong>.
            </p>
            {departureMargin.dayBefore && (
              <p className="text-xs text-amber-300 font-semibold flex items-start gap-1.5 pt-1">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Distance importante : prévoyez de dormir à Abidjan la veille de votre vol pour éviter tout risque de retard.
                </span>
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            {(() => {
              const blockingDepartureTransport = getBlockingTransportForDate(sortedItems, departureDate);
              const coveredByMultiDay = Boolean(blockingDepartureTransport);
              return (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Transfert retour vers l’aéroport
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {departureTransports.length > 0
                        ? 'Transfert retour validé et scellé.'
                        : coveredByMultiDay
                        ? 'Votre transport multi-jours couvre déjà le jour du départ.'
                        : principalCarrier
                        ? `Transporteur attitré : ${principalCarrier.serviceTitle}.`
                        : 'Sélectionnez le véhicule de transfert pour le retour.'}
                    </p>
                  </div>
                  {coveredByMultiDay ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Transport inclus (multi-jours)</span>
                    </span>
                  ) : departureTransports.length === 0 ? (
                    !isFolderReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExplorer(lastNightCityId, 'transport', undefined, {
                            date: departureDate,
                            targetStep: 4,
                            targetDayLabel: `Étape 4 · Transfert retour (${departureDate})`,
                          })
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-600 rounded-xl transition-colors"
                      >
                        <Car className="w-4 h-4" />
                        <span>Ajouter le transfert vers l’aéroport</span>
                      </button>
                    )
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Choix validé</span>
                      </span>
                      {!isFolderReadOnly && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteItem(departureTransports[0].id);
                            onOpenExplorer(lastNightCityId, 'transport', undefined, {
                              date: departureDate,
                              targetStep: 4,
                              targetDayLabel: `Étape 4 · Modifier le transfert (${departureDate})`,
                            });
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Modifier</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
            {departureTransports.length > 0 && (
              <div className="space-y-2">{departureTransports.map(renderItemCard)}</div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Étape 3 · Séjour</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl transition-colors"
            >
              <span>Voir le récapitulatif &amp; les totaux</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 5: RÉCAPITULATIF COMPLET & PAIEMENT
         ================================================================= */}
      {currentStep === 5 && (
        <div className="space-y-5">
          {/* Two Separated Totals */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#0B192C] text-white border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Transparence Financière · Deux Totaux Distincts
                </p>
                <h3 className="font-display text-lg font-bold text-white">
                  Récapitulatif de votre séjour ({stayDates.length} jour{stayDates.length > 1 ? 's' : ''})
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-300">
                {arrivalDate} → {departureDate} · {travelersCount} pers.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    À PAYER EN LIGNE
                  </span>
                  <strong className="font-mono text-xl sm:text-2xl font-bold text-white">
                    {formatMoney(separatedTotals.payNowTotal, separatedTotals.targetCur)}
                  </strong>
                </div>
                <div className="space-y-1 text-xs font-mono text-slate-300 pt-2 border-t border-slate-700/70">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-400">Hébergements :</span>
                    <span>{formatMoney(separatedTotals.hotel, separatedTotals.targetCur)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-400">Transports :</span>
                    <span>{formatMoney(separatedTotals.transport, separatedTotals.targetCur)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-slate-400">{CLIENT_TAXES_AND_FEES_LABEL} :</span>
                    <span className="shrink-0">
                      {separatedTotals.feeAlreadyValidated
                        ? '0 (déjà validés et déduits)'
                        : formatMoney(separatedTotals.dossierFeeToPay, separatedTotals.targetCur)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    À PAYER SUR PLACE
                  </span>
                  <strong className="font-mono text-xl sm:text-2xl font-bold text-white">
                    {separatedTotals.payOnSiteTotal > 0
                      ? formatMoney(separatedTotals.payOnSiteTotal, separatedTotals.targetCur)
                      : 'Selon consommations'}
                  </strong>
                </div>
                <div className="space-y-1 text-xs text-slate-300 pt-2 border-t border-slate-700/70">
                  {separatedTotals.visitOnSite > 0 && (
                    <div className="flex justify-between font-mono">
                      <span className="font-sans text-slate-400">Visites &amp; guides (tarif convenu) :</span>
                      <span>
                        {formatMoney(separatedTotals.visitOnSite, separatedTotals.targetCur)}
                      </span>
                    </div>
                  )}
                  <p className="text-slate-300">
                    Restauration : réservée pour vous, réglée sur place selon ce que vous consommez. Visites : réservées pour vous, réglées sur place au tarif convenu avec le prestataire.
                  </p>
                </div>
              </div>
            </div>

            {separatedTotals.hasPriceToVerify && (
              <p className="text-xs text-amber-300">
                Note : au moins une prestation a un tarif « à vérifier » — le montant exact est confirmé par écrit avant tout règlement du solde.
              </p>
            )}
          </div>

          {/* 4-Point Transparent 20 000 FCFA Rule */}
          <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 space-y-3">
            <h4 className="text-sm font-bold text-amber-950 dark:text-amber-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Règle des frais de dossier ({formatMoney(dossierFeeAmountXof, 'XOF')})</span>
            </h4>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span><strong>Gratuits pour explorer</strong> : préparez votre séjour sans frais.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span><strong>Demandés une seule fois</strong> pour qu’Amaro contacte les établissements.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span><strong>Intégralement déduits</strong> de votre total final.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span><strong>Remboursés</strong> si aucune confirmation n’est obtenue.</span>
              </li>
            </ul>
          </div>

          {/* Chronological Summary of Added Steps */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Étapes enregistrées dans votre séjour ({sortedItems.length})
              </h4>
            </div>

            {sortedItems.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <Compass className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Aucune prestation ajoutée pour l’instant. Revenez aux étapes précédentes pour compléter votre séjour.
                </p>
              </div>
            ) : (
              <div className="space-y-2">{sortedItems.map(renderItemCard)}</div>
            )}
          </div>

          {/* Ma Chambre électronique & Hébergement */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-teal-600 shrink-0" />
                <div>
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Ma Chambre électronique &amp; Hébergement
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Récapitulatif hôtel, typologie de chambre, horaires d’accueil et statut de confirmation.
                  </p>
                </div>
              </div>
            </div>

            {lodgingItems.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Aucun hébergement sélectionné pour l’instant. Revenez à l’étape 2 (Hébergement) pour sélectionner votre établissement.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {lodgingItems.map((lodge) => {
                  let selectedOfferSummary = '';
                  if (lodge.selectedOffersJson) {
                    try {
                      const parsed = JSON.parse(lodge.selectedOffersJson) as Array<{
                        offerName?: string;
                        quantity?: number;
                      }>;
                      if (Array.isArray(parsed) && parsed.length > 0) {
                        selectedOfferSummary = parsed
                          .map((o) => `${o.quantity || 1}× ${o.offerName || 'Chambre standard'}`)
                          .join(', ');
                      }
                    } catch {
                      // ignore malformed JSON
                    }
                  }
                  const linkedRes = clientReservations.find(
                    (r) =>
                      r.serviceId === lodge.serviceId &&
                      r.scheduledDate === lodge.date &&
                      r.status !== 'cancelled' &&
                      r.status !== 'refunded'
                  );
                  const roomStatusLabel =
                    linkedRes?.status === 'confirmed'
                      ? 'Confirmée · Bon de séjour prêt'
                      : linkedRes
                      ? `Demande transmise (${linkedRes.status})`
                      : 'Enregistrée dans mon dossier';
                  return (
                    <div
                      key={lodge.id}
                      className="p-4 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800/70 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <strong className="text-sm text-slate-900 dark:text-white block">
                            {lodge.serviceTitle}
                          </strong>
                          <span className="text-slate-600 dark:text-slate-300 capitalize">
                            {getCityName(lodge.cityId)}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 font-semibold text-teal-900 dark:text-teal-200">
                          {roomStatusLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-slate-700 dark:text-slate-300">
                        <div>
                          <span className="font-sans text-slate-500 block">Arrivée / Départ</span>
                          <strong>
                            {lodge.date} → {lodge.checkOutDate || departureDate}
                          </strong>
                        </div>
                        <div>
                          <span className="font-sans text-slate-500 block">Horaires / Voyageurs</span>
                          <strong>
                            14:00 / 12:00 · {travelersCount} pers.
                          </strong>
                        </div>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        <strong>Chambre :</strong>{' '}
                        {selectedOfferSummary || 'Chambre / formule sélectionnée au dossier'}
                      </p>
                      {linkedRes && (
                        <p className="font-mono text-teal-800 dark:text-teal-300">
                          Réf. dossier : {linkedRes.id}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Carnet électronique : affiché UNIQUEMENT après paiement confirmé */}
          {isFolderPaid && (
            <div className="p-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-start gap-2.5">
                <FileText className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Votre Dossier de voyage &amp; Carnet électronique
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Votre dossier est payé : consultez votre carnet souvenir jour par jour ou exportez votre carnet en PDF.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!isSignedIn) {
                      onRequireSignIn();
                      return;
                    }
                    onOpenJournalTab?.();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-amber-400 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-amber-600" />
                  <span>Mon Carnet électronique</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isSignedIn) {
                      onRequireSignIn();
                      return;
                    }
                    onOpenReservationsTab?.();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-teal-500 transition-colors"
                >
                  <Clock className="w-4 h-4 text-teal-600" />
                  <span>
                    Mon Dossier complet ({clientReservations.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onExportPdf) onExportPdf();
                    else window.print();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-[#0B192C] text-white hover:bg-slate-800 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Exporter mon carnet (PDF)</span>
                </button>
              </div>
            </div>
          )}

          {!isFolderPaid && isSignedIn && clientReservations.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onOpenReservationsTab?.()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:border-teal-500 transition-colors"
              >
                <Clock className="w-4 h-4 text-teal-600" />
                <span>Suivre mes demandes en cours ({clientReservations.length})</span>
              </button>
            </div>
          )}

          {/* Auth Gate or Real Dossier Fee / Batch Submit */}
          {!isSignedIn ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-400 space-y-3">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Dernière étape : enregistrez votre séjour pour lancer les demandes
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Votre programme ({sortedItems.length} étape{sortedItems.length > 1 ? 's' : ''}) est conservé automatiquement sur cet appareil. Connectez-vous pour enregistrer votre dossier permanent et envoyer vos demandes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequireSignIn}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                <span>Se connecter pour enregistrer et envoyer mes demandes</span>
              </button>
            </div>
          ) : isFolderReadOnly ? (
            <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Votre dossier est déjà payé ou clôturé : aucune nouvelle modification ni demande supplémentaire ne peut y être ajoutée.
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              {!isStep1Coherent || lodgingItems.length === 0 ? (
                <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs text-amber-950 dark:text-amber-200">
                  <p className="font-bold flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Paiement verrouillé : étapes préalables requises</span>
                  </p>
                  <p>
                    {!isStep1Coherent
                      ? step1ErrorSummary || 'Complétez et corrigez d’abord vos dates, horaires et voyageurs à l’étape 1 (Arrivée).'
                      : 'Ajoutez au moins un hébergement à l’étape 2 avant de valider le récapitulatif et d’accéder au paiement.'}
                  </p>
                </div>
              ) : activeFolder && !activeFolder.recapConfirmedAt ? (
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#0B192C] dark:border-amber-400 space-y-3">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Validation obligatoire du récapitulatif avant paiement
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Vérifiez vos dates ({arrivalDate} → {departureDate}), vos {travelersCount} voyageur(s) et votre hébergement ci-dessus, puis confirmez pour débloquer le paiement.
                      </p>
                    </div>
                  </div>
                  {recapConfirmError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {recapConfirmError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={confirmingRecap}
                    onClick={async () => {
                      if (!onConfirmFolderRecap || !activeFolder) return;
                      setConfirmingRecap(true);
                      setRecapConfirmError('');
                      try {
                        const res = await onConfirmFolderRecap(activeFolder.id);
                        if (!res.ok) {
                          setRecapConfirmError(
                            res.error || 'Impossible de valider le récapitulatif pour le moment.'
                          );
                        }
                      } finally {
                        setConfirmingRecap(false);
                      }
                    }}
                    className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 rounded-xl disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {confirmingRecap
                        ? 'Validation en cours...'
                        : 'Confirmer mon récapitulatif et débloquer le paiement'}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  <div id="dossier-fee-box">{dossierFeeSection}</div>

                  {effectiveFeeStatus === 'validated' && plannedEnvisagedItems.length > 0 && onSubmitPlannedItems && (
                    <div
                      id="submit-planned-items-box"
                      className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                          Frais de dossier validés · Prêt à envoyer ({plannedEnvisagedItems.length} étape{plannedEnvisagedItems.length > 1 ? 's' : ''})
                        </p>
                        <p className="text-xs text-emerald-800 dark:text-emerald-300">
                          Cliquez pour transmettre vos demandes réelles aux prestataires et à l’équipe AMARO.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submittingBatch}
                        onClick={async () => {
                          setSubmittingBatch(true);
                          try {
                            await onSubmitPlannedItems(plannedEnvisagedItems);
                          } finally {
                            setSubmittingBatch(false);
                          }
                        }}
                        className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-xl disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {submittingBatch
                            ? 'Envoi en cours...'
                            : `Envoyer mes ${plannedEnvisagedItems.length} demande(s) de réservation`}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex justify-start pt-1">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Étape 4 · Départ</span>
            </button>
          </div>
        </div>
      )}

      <ContactAmaroBlock
        countrySetting={countrySetting}
        folderId={activeFolder?.id}
        folderTitle={activeFolder?.title}
        countryName={country.nameFr}
      />
    </section>
  );
};

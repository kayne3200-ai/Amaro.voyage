import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  FolderPlus,
  Lock,
  MapPin,
  Phone,
  Plus,
  Printer,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  GuidedStayBuilder,
  type GuestGuidedStayDraft,
  type GuidedExplorerJumpOptions,
} from './GuidedStayBuilder';
import {
  JourneyReservationsPanel,
  type OnlinePaymentGatewayClientStatus,
} from './JourneyReservationsPanel';
import type {
  AssistantDraftItinerary,
  CatalogueItem,
  CommunityPostDoc,
  CurrencyCode,
  DossierFeeStatus,
  FolderExpenseEntry,
  FolderShareDoc,
  IdentityVerificationDoc,
  JournalEntryDoc,
  JourneyFolderDoc,
  JourneyIntentionDoc,
  JourneyItemDoc,
  JourneyLifecyclePhase,
  LocaleCode,
  NotificationDispatchDoc,
  NotificationDoc,
  PlatformContentDoc,
  ProviderOfferDoc,
  ReservationDoc,
  ServiceCategory,
  SystemSettingDoc,
  TravelerReviewDoc,
  UserSavedPreferencesDoc,
} from '../../types/amaro';
import { useCountriesRegistry } from '../../data/lightCountriesRegistry';
import {
  cleanClientSettingValue,
  HARMONIZED_FOLDER_STATUS_LABELS,
  INTENTION_OPTIONS_FR,
  isConfiguredSettingValue,
  LOGBOOK_REFLECTION_QUESTIONS,
  OWNER_PLACEHOLDER,
} from '../../data/amaroGovernanceDefaults';
import { TRANSLATIONS } from '../../i18n/translations';
import { authorizedFetch } from '../../lib/apiClient';
import {
  CLIENT_TAXES_AND_FEES_LABEL,
  convertCurrencyIndicative,
  parseSelectedOffersJson,
  PROVIDER_COMMISSION_LABEL,
} from '../../lib/offerEngine';
import { compressReceiptImageToDataUrl } from '../../lib/imageUploadHelper';
import {
  getAvailableTimeSlotsForDay,
  mergeOccupiedReservationsIntoItems,
  stripPiiForPublicCarnet,
} from '../../lib/scheduleSlotHelper';
import { ContactAmaroBlock } from './ContactAmaroBlock';
import { FolderMessagesPanel } from './FolderMessagesPanel';
import { IdentityVerificationModal } from './IdentityVerificationModal';
import { buildTripIcsContent, downloadIcsFile } from '../../lib/travelExports';
import type { LegalDocKey } from './LegalAndCharterModal';
import type { OfflineTravelSnapshot } from '../../lib/offlineTravelVault';
import { NumericField } from './NumericField';
import { evaluateCityBookability } from '../../lib/cityReadinessHelper';
import {
  addDaysIso,
  computeAutoDailyBudget,
  computeStayInclusiveDays,
  DEFAULT_CI_VALIDATION_POLICY,
  getDefaultStayDates,
  getTodayIso,
  sanitizePlainText,
  validateBudgetCoherence,
  validateDateWithinStayOrFuture,
  validateFlightTimesCoherence,
  validateHumanName,
  validatePhoneCiOrIntl,
  validatePositiveExpenseAmount,
  validateStayDates,
  validateTimeHhMm,
  validateTransactionRef,
  validateTravelersBreakdown,
} from '../../lib/formValidation';

interface ElectronicReceiptData {
  receiptNumber: string;
  verificationCode: string;
  reservationId: string;
  folderId: string;
  serviceId: string;
  serviceTitle: string;
  category: string;
  cityId: string;
  providerId: string;
  scheduledDate: string;
  scheduledTime: string;
  participants: number;
  providerPrice: number;
  amaroFee: number;
  taxAmount: number;
  totalAmount: number;
  currency: CurrencyCode;
  status: string;
  paymentStatus: string;
  issuedAt: string;
  conditionsSummary: string;
}

interface RateInfo {
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
  source: string;
  status: string;
  updatedAt: string;
}

interface BrainDiagnostic {
  valid: boolean;
  involvesCityChange: boolean;
  conflicts: string[];
  warnings: string[];
}

interface JourneyHubViewProps {
  locale: LocaleCode;
  displayCurrency: CurrencyCode;
  rateInfo: RateInfo | null;
  isSignedIn: boolean;
  authUserUid?: string | null;
  onRequireSignIn: () => void;
  catalogue: CatalogueItem[];
  folders: JourneyFolderDoc[];
  activeFolder: JourneyFolderDoc | null;
  resumableFolderCandidate?: JourneyFolderDoc | null;
  onDismissResumePrompt?: () => void;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: (payload: {
    title: string;
    countryCode: string;
    primaryCityId: string;
    startDate: string;
    endDate: string;
    travelersCount: number;
    adultsCount?: number;
    childrenCount?: number;
    totalBudget: number;
    dailyBudget: number;
    currency: CurrencyCode;
    preferencesNotes: string;
    arrivalFlightTime?: string;
    returnFlightTime?: string;
  }) => Promise<void>;
  onUpdateFolderBudget: (
    folderId: string,
    totalBudget: number,
    dailyBudget: number,
    preferencesNotes: string
  ) => Promise<{ ok: boolean; error?: string } | void>;
  onUpdateFolderStatus: (
    folderId: string,
    status: JourneyFolderDoc['status']
  ) => Promise<void>;
  onConfirmFolderRecap?: (folderId: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteFolder?: (
    folderId: string
  ) => Promise<{ deletedFolderTitle: string; deletedReservationsCount: number } | null>;
  folderItems: JourneyItemDoc[];
  onUpdateJourneyItem?: (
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
  onDeleteJourneyItem: (itemId: string) => Promise<void>;
  journalEntries: JournalEntryDoc[];
  onSaveJournalEntry: (
    entryId: string | null,
    payload: {
      linkedItemId?: string;
      stepTitle: string;
      cityId: string;
      date: string;
      completed: boolean;
      personalNote: string;
      photoUrl: string;
      providerContactNote: string;
    }
  ) => Promise<void>;
  onDeleteJournalEntry: (entryId: string) => Promise<void>;
  clientReservations: ReservationDoc[];
  onClientValidateReservation: (reservation: ReservationDoc) => Promise<void>;
  onClientInitiatePayment: (
    reservation: ReservationDoc,
    paymentDetails?: { paymentMethod?: string; transactionRef?: string }
  ) => Promise<void>;
  onClientCancelReservation: (reservation: ReservationDoc) => Promise<void>;
  onRequestAlternativeItem: (
    item: CatalogueItem,
    date: string,
    startTime: string,
    participants: number
  ) => Promise<boolean | void>;
  notifications: NotificationDoc[];
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead?: () => Promise<void>;
  userSavedPrefs?: UserSavedPreferencesDoc | null;
  onToggleNotificationChannel?: (channel: 'email' | 'sms' | 'whatsapp') => Promise<void>;
  onToggleMuteNonEssential?: () => Promise<void>;
  lastBrainDiagnostic: BrainDiagnostic | null;
  identityByReservation?: Record<string, IdentityVerificationDoc>;
  onNotify?: (msg: string) => void;
  countrySetting?: SystemSettingDoc | null;
  platformContentMap?: Record<string, PlatformContentDoc>;
  onOpenLegalDoc?: (docId: LegalDocKey) => void;
  folderIntention?: JourneyIntentionDoc | null;
  onSaveFolderIntention?: (payload: {
    motivations: string[];
    personalNote: string;
    skipped: boolean;
  }) => Promise<void>;
  folderExpenses?: FolderExpenseEntry[];
  onAddFolderExpense?: (payload: {
    label: string;
    category: ServiceCategory;
    amount: number;
    currency: CurrencyCode;
    date: string;
  }) => Promise<{ ok: boolean; error?: string } | void>;
  folderShares?: FolderShareDoc[];
  onCreateFolderShare?: (folderId: string) => Promise<void>;
  onRevokeFolderShare?: (shareId: string) => Promise<void>;
  onDuplicateFolderAsTemplate?: (folder: JourneyFolderDoc) => Promise<void>;
  travelerReviews?: TravelerReviewDoc[];
  onSubmitTravelerReview?: (payload: {
    reservation: ReservationDoc;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onSendProviderThankYou?: (payload: {
    reservation: ReservationDoc;
    message: string;
  }) => Promise<void>;
  onRefreshFolderState?: () => void;
  providerOffers?: ProviderOfferDoc[];
  onClientUpdateReservationOffers?: (
    reservationId: string,
    payload: {
      participants: number;
      checkOutDate?: string;
      pickupLocation?: string;
      dropoffLocation?: string;
      selectedOffers: Array<{ offerId: string; quantity: number }>;
    }
  ) => Promise<void>;
  sessionDraft?: AssistantDraftItinerary | null;
  onApplyAssistantDraft?: (draft: AssistantDraftItinerary) => Promise<void>;
  onOpenExplorer?: (
    cityId?: string,
    category?: ServiceCategory,
    serviceId?: string,
    options?: GuidedExplorerJumpOptions
  ) => void;
  onOpenAssistant?: () => void;
  selectedCountryCode?: string;
  guestDraft: GuestGuidedStayDraft;
  onUpdateGuestDraft: (
    updater:
      | GuestGuidedStayDraft
      | ((prev: GuestGuidedStayDraft) => GuestGuidedStayDraft)
  ) => void;
  onUpdateFolderDatesOrCity?: (
    folderId: string,
    payload: {
      startDate: string;
      endDate: string;
      primaryCityId: string;
      travelersCount: number;
      adultsCount?: number;
      childrenCount?: number;
      arrivalFlightTime?: string;
      returnFlightTime?: string;
    }
  ) => Promise<void>;
  onUpdateGuestItem?: (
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
  onDeleteGuestItem: (itemId: string) => Promise<void>;
  onSubmitPlannedItems?: (items: JourneyItemDoc[]) => Promise<void>;
  offlineSnapshot?: OfflineTravelSnapshot | null;
  onClearOfflineSnapshot?: () => void;
  forceJournalSubTabNonce?: number;
  forceReservationsSubTabNonce?: number;
  forceAgendaSubTabNonce?: number;
  forceNotificationsNonce?: number;
  lastValidatedStage?: { category: ServiceCategory; nonce: number } | null;
  publicCommunityPosts?: CommunityPostDoc[];
  onSharePublicCarnet?: (payload: {
    folderId: string;
    title: string;
    content: string;
    cityId?: string;
    siteOrPlace?: string;
  }) => Promise<CommunityPostDoc | null>;
  onRevokePublicCarnet?: (postId: string) => Promise<boolean>;
  onRequestConciergeInterpreter?: (payload: {
    requestType: 'custom_interpreter' | 'interpreter_change';
    language?: string;
    date?: string;
    cityId?: string;
    reason?: string;
    reservationId?: string;
  }) => Promise<{ ok: boolean; message?: string; whatsappUrl?: string | null }>;
  onRequestReservationModification?: (payload: {
    reservationId: string;
    requestedDate?: string;
    requestedCheckOutDate?: string;
    requestedTime?: string;
    requestedPickupLocation?: string;
    requestedDropoffLocation?: string;
    requestedRoomsCount?: number;
    requestedAlternativeServiceId?: string;
    requestedAlternativeServiceTitle?: string;
    reason?: string;
  }) => Promise<{ ok: boolean; message?: string; whatsappUrl?: string | null }>;
  onClientUpdateTransportDetails?: (
    reservationId: string,
    payload: {
      scheduledDate: string;
      scheduledTime: string;
      pickupLocation: string;
      dropoffLocation: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

type JourneySubTab = 'agenda' | 'journal' | 'reservations';

function convertValue(
  amount: number,
  from: CurrencyCode | string,
  to: CurrencyCode | string,
  rates?: Record<'EUR' | 'XOF' | 'USD', number>
): number {
  return convertCurrencyIndicative(amount, from, to, rates);
}

function formatMoney(amount: number, cur: CurrencyCode | string): string {
  const zeroDecCurrencies = new Set(['XOF', 'XAF', 'JPY', 'KRW', 'NGN', 'GNF', 'RWF', 'UGX', 'TZS', 'COP', 'CLP', 'VND', 'IDR', 'KHR']);
  const code = String(cur || 'XOF').toUpperCase();
  if (zeroDecCurrencies.has(code)) {
    return `${Math.round(amount).toLocaleString('fr-FR')} ${code}`;
  }
  return `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`;
}

function isPriceOnRequestSnapshot(pricingSnapshot: string | undefined): boolean {
  if (!pricingSnapshot) return false;
  return (
    pricingSnapshot.includes('"priceKnown":false') ||
    pricingSnapshot.includes('"hasPriceToVerify":true')
  );
}

const FOLDER_STATUS_LABELS: Record<JourneyFolderDoc['status'], string> =
  HARMONIZED_FOLDER_STATUS_LABELS;

export function JourneyHubView({
  locale,
  displayCurrency,
  rateInfo,
  isSignedIn,
  authUserUid = null,
  onRequireSignIn,
  catalogue,
  folders,
  activeFolder,
  resumableFolderCandidate = null,
  onDismissResumePrompt,
  onSelectFolder,
  onCreateFolder,
  onUpdateFolderBudget,
  onUpdateFolderStatus,
  onConfirmFolderRecap,
  onDeleteFolder,
  folderItems,
  onUpdateJourneyItem,
  onDeleteJourneyItem,
  journalEntries,
  onSaveJournalEntry,
  onDeleteJournalEntry,
  clientReservations,
  onClientValidateReservation,
  onClientInitiatePayment,
  onClientCancelReservation,
  onRequestAlternativeItem,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  userSavedPrefs = null,
  onToggleNotificationChannel,
  onToggleMuteNonEssential,
  lastBrainDiagnostic,
  identityByReservation = {},
  onNotify,
  countrySetting = null,
  platformContentMap = {},
  onOpenLegalDoc,
  folderIntention = null,
  onSaveFolderIntention,
  folderExpenses = [],
  onAddFolderExpense,
  folderShares = [],
  onCreateFolderShare,
  onRevokeFolderShare,
  onDuplicateFolderAsTemplate,
  travelerReviews = [],
  onSubmitTravelerReview,
  onSendProviderThankYou,
  providerOffers = [],
  onClientUpdateReservationOffers,
  sessionDraft = null,
  onApplyAssistantDraft,
  onOpenExplorer,
  onOpenAssistant,
  selectedCountryCode = 'CI',
  guestDraft,
  onUpdateGuestDraft,
  onUpdateFolderDatesOrCity,
  onUpdateGuestItem,
  onDeleteGuestItem,
  onSubmitPlannedItems,
  offlineSnapshot = null,
  onClearOfflineSnapshot,
  forceJournalSubTabNonce = 0,
  forceReservationsSubTabNonce = 0,
  forceAgendaSubTabNonce = 0,
  forceNotificationsNonce = 0,
  lastValidatedStage = null,
  publicCommunityPosts = [],
  onSharePublicCarnet,
  onRevokePublicCarnet,
  onRequestConciergeInterpreter,
  onRequestReservationModification,
  onClientUpdateTransportDetails,
}: JourneyHubViewProps) {
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;

  const countriesRegistry = useCountriesRegistry(selectedCountryCode);

  const currentCountry = useMemo(() => {
    return (
      countriesRegistry.find((c) => c.code === selectedCountryCode) ||
      countriesRegistry.find((c) => c.code === 'CI') ||
      countriesRegistry[0]
    );
  }, [countriesRegistry, selectedCountryCode]);

  const [subTab, setSubTab] = useState<JourneySubTab>('agenda');
  const [showFallbackNotifications, setShowFallbackNotifications] = useState<boolean>(false);
  const [guidedStepRequest, setGuidedStepRequest] = useState<{
    step: 1 | 2 | 3 | 4 | 5;
    nonce: number;
  } | null>(null);
  const [publicShareTitle, setPublicShareTitle] = useState<string>('');
  const [publicShareContent, setPublicShareContent] = useState<string>('');
  const [publicShareConsent, setPublicShareConsent] = useState<boolean>(false);
  const [sharingPublic, setSharingPublic] = useState<boolean>(false);

  const hasValidatedPayment = Boolean(
    activeFolder &&
      (activeFolder.status === 'paid' ||
        clientReservations.some(
          (r) => r.folderId === activeFolder.id && r.paymentStatus === 'succeeded'
        ))
  );
  const hasPaidBalance = hasValidatedPayment;
  const isCompletedLocked = Boolean(
    hasValidatedPayment && activeFolder?.status === 'completed'
  );
  const isCarnetFinished = Boolean(
    hasValidatedPayment &&
      activeFolder &&
      (isCompletedLocked ||
        (Boolean(activeFolder.endDate) && activeFolder.endDate < getTodayIso()))
  );
  const hasAnyPaidInOffline = Boolean(
    offlineSnapshot &&
      (folders.some((f) => f.status === 'paid') ||
        clientReservations.some((r) => r.paymentStatus === 'succeeded') ||
        offlineSnapshot.confirmedReservations.some((r) => r.paymentStatus === 'succeeded'))
  );
  const occupiedFolderItems = useMemo(
    () =>
      mergeOccupiedReservationsIntoItems(
        folderItems,
        clientReservations,
        activeFolder?.id
      ),
    [folderItems, clientReservations, activeFolder?.id]
  );
  const isFolderReadOnly = Boolean(
    hasPaidBalance ||
      isCompletedLocked ||
      ['archived', 'abandoned', 'expired'].includes(activeFolder?.status || '')
  );

  const cleanAmaroWhatsapp = cleanClientSettingValue(
    countrySetting?.amaroWhatsappNumber || countrySetting?.supportWhatsappNumber
  ).replace(/[^0-9]/g, '');
  const amaroSupportEmail = (() => {
    const raw = cleanClientSettingValue(countrySetting?.legalContact);
    const match = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(raw);
    return match ? match[0] : '';
  })();

  useEffect(() => {
    if (isCompletedLocked && subTab !== 'journal') {
      setSubTab('journal');
    } else if (!hasPaidBalance && !isCompletedLocked && subTab === 'journal') {
      setSubTab('agenda');
    }
  }, [isCompletedLocked, hasPaidBalance, subTab]);

  useEffect(() => {
    if (forceJournalSubTabNonce > 0 && (hasPaidBalance || isCompletedLocked)) {
      setSubTab('journal');
    }
  }, [forceJournalSubTabNonce, hasPaidBalance, isCompletedLocked]);
  useEffect(() => {
    if (forceAgendaSubTabNonce > 0 && !isCompletedLocked) {
      setSubTab('agenda');
    }
  }, [forceAgendaSubTabNonce, isCompletedLocked]);
  useEffect(() => {
    if (forceReservationsSubTabNonce > 0 && !isCompletedLocked) {
      setSubTab('reservations');
    }
  }, [forceReservationsSubTabNonce, isCompletedLocked]);
  useEffect(() => {
    if (forceNotificationsNonce <= 0) return;
    if (activeFolder && !isCompletedLocked) {
      setShowFallbackNotifications(false);
      setSubTab('reservations');
      window.setTimeout(() => {
        document
          .getElementById('journey-notifications-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } else {
      setShowFallbackNotifications(true);
      window.setTimeout(() => {
        document
          .getElementById('journey-notifications-fallback')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, [forceNotificationsNonce, activeFolder, isCompletedLocked]);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [subTab, activeFolder?.id, lastValidatedStage?.nonce]);
  const minAdvanceDays = Math.max(
    1,
    Math.round(countrySetting?.minBookingAdvanceDays ?? DEFAULT_CI_VALIDATION_POLICY.minAdvanceDays)
  );
  const maxStayNights = Math.max(
    1,
    Math.round(countrySetting?.maxStayNights ?? DEFAULT_CI_VALIDATION_POLICY.maxStayNights)
  );
  const maxTravelers = Math.max(
    1,
    Math.round(countrySetting?.maxTravelersPerFolder ?? DEFAULT_CI_VALIDATION_POLICY.maxTravelers)
  );
  const ciBudgetMinXof = Math.max(
    1_000,
    Math.round(
      countrySetting?.ciBudgetMinPerTravelerDayXof ??
        DEFAULT_CI_VALIDATION_POLICY.minPerTravelerDayXof
    )
  );
  const ciBudgetMaxXof = Math.max(
    ciBudgetMinXof,
    Math.round(
      countrySetting?.ciBudgetMaxPerTravelerDayXof ??
        DEFAULT_CI_VALIDATION_POLICY.maxPerTravelerDayXof
    )
  );
  const minAllowedArrivalIso = addDaysIso(getTodayIso(), minAdvanceDays);
  const defaultStayDates = useMemo(
    () => getDefaultStayDates(minAdvanceDays, 5),
    [minAdvanceDays]
  );

  const [showOptionsDrawer, setShowOptionsDrawer] = useState<boolean>(false);
  const [showAdvancedLifecycle, setShowAdvancedLifecycle] = useState<boolean>(false);
  const [lifecyclePhase, setLifecyclePhase] = useState<JourneyLifecyclePhase>('avant');
  const [showNewFolderForm, setShowNewFolderForm] = useState<boolean>(false);
  const [title, setTitle] = useState<string>(
    () => `Séjour Découverte — ${currentCountry.nameFr}`
  );
  const [countryCode, setCountryCode] = useState<string>(() => currentCountry.code);
  const [primaryCityId, setPrimaryCityId] = useState<string>(
    () => currentCountry.cities[0]?.id || 'abidjan'
  );
  const [startDate, setStartDate] = useState<string>(() => getDefaultStayDates(1, 5).arrivalDate);
  const [endDate, setEndDate] = useState<string>(() => getDefaultStayDates(1, 5).departureDate);
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [travelersCount, setTravelersCount] = useState<number>(2);
  const [totalBudget, setTotalBudget] = useState<number>(360000);
  const [folderCurrency, setFolderCurrency] = useState<CurrencyCode>('XOF');
  const [preferencesNotes, setPreferencesNotes] = useState<string>(
    'Rythme équilibré, gastronomie locale, respect des sites patrimoniaux.'
  );
  const [arrivalFlightTime, setArrivalFlightTime] = useState<string>('14:30');
  const [returnFlightTime, setReturnFlightTime] = useState<string>('18:30');
  const [createFormErrors, setCreateFormErrors] = useState<{
    title?: string;
    primaryCityId?: string;
    startDate?: string;
    endDate?: string;
    travelersCount?: string;
    adultsCount?: string;
    childrenCount?: string;
    totalBudget?: string;
    arrivalFlightTime?: string;
    returnFlightTime?: string;
    preferencesNotes?: string;
  }>({});
  const [budgetOverrunModal, setBudgetOverrunModal] = useState<{
    res: ReservationDoc;
    message: string;
  } | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [deleteFolderConfirmOpen, setDeleteFolderConfirmOpen] = useState<boolean>(false);
  const [deletingFolder, setDeletingFolder] = useState<boolean>(false);
  const [deletedFolderFeedback, setDeletedFolderFeedback] = useState<{
    title: string;
    reservationsCount: number;
  } | null>(null);

  const createStayDaysCount = Math.max(1, computeStayInclusiveDays(startDate, endDate) || 6);
  const computedDailyBudget = computeAutoDailyBudget(totalBudget, createStayDaysCount);

  React.useEffect(() => {
    if (selectedCountryCode && (!activeFolder || folders.length === 0)) {
      setCountryCode(selectedCountryCode);
      const targetCountry = countriesRegistry.find((c) => c.code === selectedCountryCode);
      if (targetCountry) {
        setTitle(`Séjour Découverte — ${targetCountry.nameFr}`);
        setFolderCurrency((targetCountry.currency as CurrencyCode) || 'EUR');
        if (targetCountry.cities.length > 0) {
          setPrimaryCityId(targetCountry.cities[0].id);
        }
      }
    }
  }, [countriesRegistry, selectedCountryCode, activeFolder, folders.length]);

  React.useEffect(() => {
    const wavePreferred = (currentCountry.paymentMethods || []).find((m) =>
      m.toLowerCase().includes('wave')
    );
    setFeePaymentMethod(wavePreferred || currentCountry.paymentMethods[0] || 'Wave');
    setCustomCityId((prev) => {
      if (currentCountry.cities.some((c) => c.id === prev)) return prev;
      return currentCountry.cities[0]?.id || '';
    });
  }, [currentCountry]);

  // Dossier Fee Declaration State (Bloc 2 + Point 7 Manual Wave)
  const [feePaymentMethod, setFeePaymentMethod] = useState<string>(() => {
    const wavePreferred = (currentCountry.paymentMethods || []).find((m) =>
      m.toLowerCase().includes('wave')
    );
    return wavePreferred || currentCountry.paymentMethods[0] || 'Wave';
  });
  const [feePayerName, setFeePayerName] = useState<string>('');
  const [feePayerPhone, setFeePayerPhone] = useState<string>('');
  const [feePaidAmountXof, setFeePaidAmountXof] = useState<number>(
    () => countrySetting?.dossierFeeXof ?? countrySetting?.dossierFeeAmount ?? 20000
  );
  const [feeTxRef, setFeeTxRef] = useState<string>('');
  const [feeProofImageDataUrl, setFeeProofImageDataUrl] = useState<string>('');
  const [feeProofFileName, setFeeProofFileName] = useState<string>('');
  const [feeProofBusy, setFeeProofBusy] = useState<boolean>(false);
  const [feeFormErrors, setFeeFormErrors] = useState<{
    payerName?: string;
    payerPhone?: string;
    paidAmount?: string;
    txRef?: string;
    cgv?: string;
    gate?: string;
  }>({});
  const [acceptedCgvForFee, setAcceptedCgvForFee] = useState<boolean>(false);
  const [declaringFee, setDeclaringFee] = useState<boolean>(false);
  const [localFeeOverrideStatus, setLocalFeeOverrideStatus] = useState<string | null>(null);
  const [journalReviewRatingByRes, setJournalReviewRatingByRes] = useState<Record<string, number>>({});
  const [journalReviewTextByRes, setJournalReviewTextByRes] = useState<Record<string, string>>({});
  const [submittingJournalReviewId, setSubmittingJournalReviewId] = useState<string | null>(null);

  useEffect(() => {
    setLocalFeeOverrideStatus(null);
    setFeeFormErrors({});
  }, [authUserUid, activeFolder?.id]);

  // Optional Travel Intention State (9.2)
  const [selectedMotivations, setSelectedMotivations] = useState<string[]>([]);
  const [intentionNote, setIntentionNote] = useState<string>('');
  const [savingIntention, setSavingIntention] = useState<boolean>(false);

  // Insurance Checklist & Next-Trip Discreet Suggestion
  const [insuranceChecked, setInsuranceChecked] = useState<boolean>(false);
  const [dismissedNextTripHint, setDismissedNextTripHint] = useState<boolean>(false);

  // Real On-Site Expense Form (5.3)
  const [expLabel, setExpLabel] = useState<string>('');
  const [expCategory, setExpCategory] = useState<ServiceCategory>('restaurant');
  const [expAmount, setExpAmount] = useState<number>(5000);
  const [expDate, setExpDate] = useState<string>(() => defaultStayDates.arrivalDate);
  const [expenseFormErrors, setExpenseFormErrors] = useState<{
    label?: string;
    amount?: string;
    date?: string;
    general?: string;
  }>({});

  // Smart Alternatives & Recalculation Preview (Lot 1.3 & 1.4)
  const [altDrawerRes, setAltDrawerRes] = useState<ReservationDoc | null>(null);
  const [broadenAltSearch, setBroadenAltSearch] = useState<boolean>(false);
  const [serverAlternatives, setServerAlternatives] = useState<CatalogueItem[]>([]);
  const [altEmptyReason, setAltEmptyReason] = useState<string>('');
  const [loadingAlts, setLoadingAlts] = useState<boolean>(false);
  const [recalcPreview, setRecalcPreview] = useState<{
    candidate: CatalogueItem;
    forReservation: ReservationDoc;
    valid: boolean;
    conflicts: string[];
    warnings: string[];
    beforeTotalXof: number;
    afterTotalXof: number;
    deltaXof: number;
    summaryFr: string;
  } | null>(null);

  // Incident report during stay (Bloc 3)
  const [incidentNote, setIncidentNote] = useState<string>('');

  // Post-stay Review & Private Thank-You (6.3 & 9.4)
  const [reviewRatingByRes, setReviewRatingByRes] = useState<Record<string, number>>({});
  const [reviewTextByRes, setReviewTextByRes] = useState<Record<string, string>>({});
  const [thankYouTextByRes, setThankYouTextByRes] = useState<Record<string, string>>({});

  // Quick budget update state for active folder
  const [editingBudget, setEditingBudget] = useState<boolean>(false);
  const [editTotal, setEditTotal] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [budgetEditErrors, setBudgetEditErrors] = useState<{
    totalBudget?: string;
    notes?: string;
    general?: string;
  }>({});
  const [savingBudgetEdit, setSavingBudgetEdit] = useState<boolean>(false);
  const [identityModalRes, setIdentityModalRes] = useState<ReservationDoc | null>(null);
  const [serverChannelDiag, setServerChannelDiag] = useState<
    Record<string, { configured: boolean; status: string; providerMode?: string }>
  >({});
  const [recentChannelDispatches, setRecentChannelDispatches] = useState<NotificationDispatchDoc[]>([]);
  const [loadingChannelDispatches, setLoadingChannelDispatches] = useState<boolean>(false);
  const [activeReceipt, setActiveReceipt] = useState<ElectronicReceiptData | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<OnlinePaymentGatewayClientStatus | null>(null);
  const [onlineCheckoutBusyId, setOnlineCheckoutBusyId] = useState<string | null>(null);
  const [onlineFeeCheckoutBusy, setOnlineFeeCheckoutBusy] = useState<boolean>(false);

  const loadMyChannelDispatches = async () => {
    if (!isSignedIn) return;
    setLoadingChannelDispatches(true);
    try {
      const res = await authorizedFetch('/api/amaro/notifications/dispatches');
      if (res.ok) {
        const data = await res.json();
        setServerChannelDiag(data.channels || {});
        setRecentChannelDispatches(Array.isArray(data.dispatches) ? data.dispatches : []);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingChannelDispatches(false);
    }
  };

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    authorizedFetch('/api/amaro/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setGatewayStatus({
            configured: Boolean(data.configured),
            provider: data.provider || null,
            modeLabel: String(data.modeLabel || 'Mode manuel'),
          });
        }
      })
      .catch(() => {
        // Fallback manual mode
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  useEffect(() => {
    if (isSignedIn && subTab === 'reservations') {
      void loadMyChannelDispatches();
    }
  }, [isSignedIn, subTab, notifications.length]);

  // Flexible Itinerary Step Rescheduling (Partie 20)
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [stepEditDate, setStepEditDate] = useState<string>('');
  const [stepEditTime, setStepEditTime] = useState<string>('');
  const [stepEditNotes, setStepEditNotes] = useState<string>('');
  const [stepEditError, setStepEditError] = useState<string>('');
  const [savingStepEdit, setSavingStepEdit] = useState<boolean>(false);

  // Electronic Logbook (Carnet de Voyage Électronique) local draft states
  const [editingEntryKey, setEditingEntryKey] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string>('');
  const [draftProviderContact, setDraftProviderContact] = useState<string>('');
  const [savingJournal, setSavingJournal] = useState<boolean>(false);

  // Custom milestone form for Logbook
  const [customStepTitle, setCustomStepTitle] = useState<string>('');
  const [customCityId, setCustomCityId] = useState<string>(() => currentCountry.cities[0]?.id || '');
  const [customDate, setCustomDate] = useState<string>(() => getTodayIso());
  const [customPersonalNote, setCustomPersonalNote] = useState<string>('');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string>('');
  const [customContactNote, setCustomContactNote] = useState<string>('');
  const [customJournalErrors, setCustomJournalErrors] = useState<{
    title?: string;
    date?: string;
    note?: string;
  }>({});

  const selectedCountry =
    countriesRegistry.find((c) => c.code === countryCode) ||
    countriesRegistry.find((c) => c.code === 'CI') ||
    countriesRegistry[0];

  // Chronological sorting & daily city-change analysis (Amaro Journey Brain)
  const groupedDays = useMemo(() => {
    const sorted = [...folderItems].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startTime.localeCompare(b.startTime);
    });

    const map = new Map<
      string,
      {
        date: string;
        cities: string[];
        involvesCityChange: boolean;
        siteVisitsCount: number;
        items: JourneyItemDoc[];
      }
    >();

    for (const item of sorted) {
      const existing = map.get(item.date) || {
        date: item.date,
        cities: [],
        involvesCityChange: false,
        siteVisitsCount: 0,
        items: [],
      };
      if (!existing.cities.includes(item.cityId)) {
        existing.cities.push(item.cityId);
      }
      existing.involvesCityChange = existing.cities.length > 1;
      if (item.category === 'site') {
        existing.siteVisitsCount += 1;
      }
      existing.items.push(item);
      map.set(item.date, existing);
    }

    return Array.from(map.values());
  }, [folderItems]);

  // Active transport provider detected in folder
  const activeTransportProvider = useMemo(() => {
    const transItem = folderItems.find((i) => i.category === 'transport' && i.providerId);
    if (transItem) return { providerId: transItem.providerId!, title: transItem.serviceTitle };
    const transRes = clientReservations.find(
      (r) =>
        r.folderId === activeFolder?.id &&
        r.category === 'transport' &&
        !['cancelled', 'rejected', 'refunded'].includes(r.status)
    );
    if (transRes) return { providerId: transRes.providerId, title: transRes.serviceTitle };
    return null;
  }, [activeFolder?.id, clientReservations, folderItems]);

  // PARTIE 12 — Amaro Budget Guardian: 6 Mandatory Financial States (Never confuse estimated vs paid)
  const budgetBreakdown = useMemo(() => {
    const rates = rateInfo?.rates;
    const targetCur = activeFolder?.currency || displayCurrency;

    const folderReservations = activeFolder
      ? clientReservations.filter((r) => r.folderId === activeFolder.id)
      : clientReservations;

    const reservedServiceDates = new Set(
      folderReservations
        .filter((r) => r.status !== 'cancelled' && r.status !== 'rejected')
        .map((r) => `${r.serviceId}_${r.scheduledDate}`)
    );

    const estimated = folderItems
      .filter(
        (it) =>
          it.stage === 'envisaged' &&
          !reservedServiceDates.has(`${it.serviceId}_${it.date}`)
      )
      .reduce(
        (sum, it) => sum + convertValue(it.estimatedCost, it.currency, targetCur, rates),
        0
      );

    const proposed = folderReservations
      .filter((r) => r.status === 'pending_provider' || r.status === 'alternative_proposed')
      .reduce(
        (sum, r) => sum + convertValue(r.totalAmount, r.currency, targetCur, rates),
        0
      );

    const accepted = folderReservations
      .filter(
        (r) =>
          (r.status === 'accepted' || r.status === 'awaiting_payment') &&
          r.paymentStatus !== 'succeeded'
      )
      .reduce(
        (sum, r) => sum + convertValue(r.totalAmount, r.currency, targetCur, rates),
        0
      );

    const confirmed = folderReservations
      .filter((r) => r.status === 'confirmed' && r.paymentStatus !== 'succeeded')
      .reduce(
        (sum, r) => sum + convertValue(r.totalAmount, r.currency, targetCur, rates),
        0
      );

    const paid = folderReservations
      .filter((r) => r.paymentStatus === 'succeeded' && r.status !== 'refunded')
      .reduce(
        (sum, r) => sum + convertValue(r.totalAmount, r.currency, targetCur, rates),
        0
      );

    const refunded = folderReservations
      .filter((r) => r.status === 'refunded' || r.paymentStatus === 'refunded')
      .reduce(
        (sum, r) => sum + convertValue(r.totalAmount, r.currency, targetCur, rates),
        0
      );

    const dossierFeeAmountXof =
      countrySetting?.dossierFeeXof ?? countrySetting?.dossierFeeAmount ?? 20000;
    const effectiveFeeStatus: DossierFeeStatus = (localFeeOverrideStatus ||
      activeFolder?.dossierFeeStatus ||
      'pending') as DossierFeeStatus;
    const dossierFeeDeducted =
      effectiveFeeStatus === 'validated'
        ? convertValue(dossierFeeAmountXof, 'XOF', targetCur, rates)
        : 0;

    const grossRemainingToPay = accepted + confirmed;
    const remainingToPay = Math.max(0, grossRemainingToPay - dossierFeeDeducted);
    const realRecordedExpenses = folderExpenses.reduce(
      (sum, e) => sum + convertValue(e.amount, e.currency, targetCur, rates),
      0
    );
    const cumulativeProjected =
      estimated + proposed + accepted + confirmed + paid + realRecordedExpenses;
    const cap = activeFolder?.totalBudget || 0;
    const overrun = cap > 0 && cumulativeProjected > cap ? cumulativeProjected - cap : 0;

    const hasEstimationItems =
      folderItems.some((it) => Boolean(it.hasPriceToVerify) || it.estimatedCost === 0) ||
      folderReservations.some(
        (r) =>
          !['cancelled', 'rejected', 'refunded'].includes(r.status) &&
          (Boolean(r.hasPriceToVerify) || isPriceOnRequestSnapshot(r.pricingSnapshot))
      );

    return {
      targetCur,
      estimated,
      proposed,
      accepted,
      confirmed,
      paid,
      refunded,
      grossRemainingToPay,
      dossierFeeAmountXof,
      effectiveFeeStatus,
      dossierFeeDeducted,
      realRecordedExpenses,
      remainingToPay,
      cumulativeProjected,
      cap,
      overrun,
      hasEstimationItems,
    };
  }, [
    activeFolder,
    clientReservations,
    countrySetting?.dossierFeeAmount,
    countrySetting?.dossierFeeXof,
    displayCurrency,
    folderExpenses,
    folderItems,
  ]);

  // RÈGLE AMARO 4 + Point 6 : En ligne uniquement transport + hébergement + frais de dossier (20 000 FCFA brut). Restauration & visites sur place.
  const globalJourneyPaymentTotals = useMemo(() => {
    const targetCur = activeFolder?.currency || displayCurrency;
    const rates = rateInfo?.rates;
    const folderRes = activeFolder
      ? clientReservations.filter(
          (r) =>
            r.folderId === activeFolder.id &&
            !['cancelled', 'rejected', 'refunded'].includes(r.status)
        )
      : clientReservations.filter((r) => !['cancelled', 'rejected', 'refunded'].includes(r.status));

    let hotelTotalXof = 0;
    let transportTotalXof = 0;
    let visitOnSiteTotalXof = 0;
    let circuitBCommissionsTotalXof = 0;

    for (const r of folderRes) {
      const isCircuitB = r.circuitType === 'circuit_b_partner';
      const provPrice = Number(r.providerPrice || 0);

      if (isCircuitB) {
        circuitBCommissionsTotalXof += Math.round(provPrice * 0.10);
      }

      if (r.category === 'accommodation') {
        hotelTotalXof += provPrice;
      } else if (r.category === 'transport') {
        transportTotalXof += provPrice;
      } else if (r.category === 'site' || r.category === 'translation') {
        visitOnSiteTotalXof += provPrice;
      }
    }

    const dossierFeeAmountXof =
      countrySetting?.dossierFeeXof ?? countrySetting?.dossierFeeAmount ?? 20000;
    const feeAlreadyValidated =
      (localFeeOverrideStatus || activeFolder?.dossierFeeStatus) === 'validated';
    const dossierFeeToPayNowXof = feeAlreadyValidated ? 0 : dossierFeeAmountXof;

    const payNowXof = hotelTotalXof + transportTotalXof + dossierFeeToPayNowXof;
    const payOnSiteXof = visitOnSiteTotalXof;

    return {
      targetCur,
      hotelTotal: convertValue(hotelTotalXof, 'XOF', targetCur, rates),
      transportTotal: convertValue(transportTotalXof, 'XOF', targetCur, rates),
      visitOnSiteTotal: convertValue(visitOnSiteTotalXof, 'XOF', targetCur, rates),
      dossierFeeToPayNow: convertValue(dossierFeeToPayNowXof, 'XOF', targetCur, rates),
      dossierFeeAlreadyValidated: feeAlreadyValidated,
      payNowTotal: convertValue(payNowXof, 'XOF', targetCur, rates),
      payOnSiteTotal: convertValue(payOnSiteXof, 'XOF', targetCur, rates),
      circuitBCommissionsTotal: convertValue(circuitBCommissionsTotalXof, 'XOF', targetCur, rates),
      hasItems: folderRes.length > 0,
    };
  }, [
    activeFolder,
    clientReservations,
    displayCurrency,
    rateInfo,
    localFeeOverrideStatus,
    countrySetting,
  ]);

  // 3 Real Budget Scenarios based on actual country catalogue items (5.3)
  const realBudgetScenarios = useMemo(() => {
    const targetCountryCode = activeFolder?.countryCode || currentCountry.code;
    const city = activeFolder?.primaryCityId || currentCountry.cities[0]?.id || '';
    const nights = Math.max(
      1,
      activeFolder
        ? Math.round(
            (Date.parse(activeFolder.endDate) - Date.parse(activeFolder.startDate)) /
              (24 * 3600 * 1000)
          ) || 3
        : 3
    );
    const cityLodgings = catalogue
      .filter(
        (c) =>
          c.countryCode === targetCountryCode &&
          c.cityId === city &&
          c.category === 'accommodation' &&
          c.priceKnown !== false &&
          c.priceAmount > 0 &&
          c.dataOrigin !== 'demo_test'
      )
      .sort((a, b) => a.priceAmount - b.priceAmount);
    const allLodgings =
      cityLodgings.length > 0
        ? cityLodgings
        : catalogue
            .filter(
              (c) =>
                c.countryCode === targetCountryCode &&
                c.category === 'accommodation' &&
                c.priceKnown !== false &&
                c.priceAmount > 0 &&
                c.dataOrigin !== 'demo_test'
            )
            .sort((a, b) => a.priceAmount - b.priceAmount);

    const sites = catalogue
      .filter(
        (c) =>
          c.countryCode === targetCountryCode &&
          c.cityId === city &&
          c.category === 'site' &&
          c.priceKnown !== false &&
          c.dataOrigin !== 'demo_test'
      )
      .sort((a, b) => a.priceAmount - b.priceAmount);

    if (allLodgings.length === 0) return [];
    const ecoHotel = allLodgings[0];
    const midHotel = allLodgings[Math.floor(allLodgings.length / 2)] || ecoHotel;
    const confHotel = allLodgings[allLodgings.length - 1] || midHotel;
    const fallbackCountry = countriesRegistry.find((c) => c.code === targetCountryCode) || currentCountry;
    const baseCur = ecoHotel.currency || fallbackCountry.currency || 'EUR';
    const sampleSiteCost =
      sites[0] && sites[0].priceAmount > 0
        ? convertCurrencyIndicative(sites[0].priceAmount, sites[0].currency || baseCur, baseCur, rateInfo?.rates) * 2
        : 0;

    return [
      {
        id: 'eco',
        label: 'Scénario Économique (catalogue réel)',
        hotelTitle: ecoHotel.title,
        currency: ecoHotel.currency || baseCur,
        totalAmount: ecoHotel.priceAmount * nights + sampleSiteCost,
        detail: `${nights} nuit(s) · ${ecoHotel.title}`,
      },
      {
        id: 'equilibre',
        label: 'Scénario Équilibré (catalogue réel)',
        hotelTitle: midHotel.title,
        currency: midHotel.currency || baseCur,
        totalAmount: midHotel.priceAmount * nights + sampleSiteCost * 2,
        detail: `${nights} nuit(s) · ${midHotel.title}`,
      },
      {
        id: 'confort',
        label: 'Scénario Confort (catalogue réel)',
        hotelTitle: confHotel.title,
        currency: confHotel.currency || baseCur,
        totalAmount: confHotel.priceAmount * nights + sampleSiteCost * 3,
        detail: `${nights} nuit(s) · ${confHotel.title}`,
      },
    ];
  }, [activeFolder, catalogue, currentCountry, rateInfo?.rates]);

  // Global Dossier Confirmation Summary & Dependent Services Detection (Lot 1.5)
  const dossierGlobalConfirmation = useMemo(() => {
    const active = activeFolder
      ? clientReservations.filter(
          (r) => r.folderId === activeFolder.id && r.status !== 'cancelled'
        )
      : [];
    if (active.length === 0) {
      return {
        badge: 'Aucune demande envoyée',
        tone: 'slate',
        confirmedCount: 0,
        pendingCount: 0,
        failedCount: 0,
        dependentWarnings: [] as string[],
      };
    }
    const confirmedCount = active.filter(
      (r) => r.status === 'confirmed' || r.status === 'accepted'
    ).length;
    const failedCount = active.filter(
      (r) => r.status === 'rejected' || r.dispatchStatus === 'expired'
    ).length;
    const pendingCount = active.filter(
      (r) => r.status === 'pending_provider' || r.status === 'alternative_proposed'
    ).length;

    const dependentWarnings: string[] = [];
    for (const failed of active.filter(
      (r) => r.status === 'rejected' || r.dispatchStatus === 'expired'
    )) {
      const sameDayOthers = active.filter(
        (other) =>
          other.id !== failed.id &&
          other.scheduledDate === failed.scheduledDate &&
          other.status !== 'rejected'
      );
      if (sameDayOthers.length > 0) {
        dependentWarnings.push(
          `Prestation liée le ${failed.scheduledDate} : « ${failed.serviceTitle} » est indisponible alors que ${sameDayOthers
            .map((o) => `« ${o.serviceTitle} »`)
            .join(', ')} est prévue le même jour.`
        );
      }
    }

    if (failedCount > 0 && confirmedCount > 0) {
      return {
        badge: 'Partiellement confirmé · Choix requis',
        tone: 'amber',
        confirmedCount,
        pendingCount,
        failedCount,
        dependentWarnings,
      };
    }
    if (failedCount > 0) {
      return {
        badge: 'À replanifier',
        tone: 'rose',
        confirmedCount,
        pendingCount,
        failedCount,
        dependentWarnings,
      };
    }
    if (confirmedCount === active.length) {
      return {
        badge: 'Tout confirmé',
        tone: 'emerald',
        confirmedCount,
        pendingCount,
        failedCount,
        dependentWarnings,
      };
    }
    return {
      badge: 'En attente de confirmation',
      tone: 'amber',
      confirmedCount,
      pendingCount,
      failedCount,
      dependentWarnings,
    };
  }, [activeFolder, clientReservations]);

  const hasAccommodationSelected = useMemo(() => {
    if (!activeFolder) return false;
    return (
      folderItems.some((it) => it.category === 'accommodation') ||
      clientReservations.some(
        (r) =>
          r.folderId === activeFolder.id &&
          r.category === 'accommodation' &&
          !['cancelled', 'rejected', 'refunded'].includes(r.status)
      )
    );
  }, [activeFolder, clientReservations, folderItems]);

  const canPayDossierFee = Boolean(
    activeFolder &&
      activeFolder.recapConfirmedAt &&
      hasAccommodationSelected
  );

  const handleProofFileChange = async (file: File | null) => {
    if (!file) {
      setFeeProofImageDataUrl('');
      setFeeProofFileName('');
      return;
    }
    setFeeProofBusy(true);
    try {
      const dataUrl = await compressReceiptImageToDataUrl(file);
      setFeeProofImageDataUrl(dataUrl);
      setFeeProofFileName(file.name);
      setFeeFormErrors((p) => ({ ...p, txRef: undefined }));
    } catch (err: any) {
      const msg = err?.message || 'Capture d’écran invalide.';
      setFeeFormErrors((p) => ({ ...p, txRef: msg }));
      if (onNotify) onNotify(msg);
    } finally {
      setFeeProofBusy(false);
    }
  };

  const handleDeclareDossierFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolder || declaringFee) return;
    const nextErrors: {
      payerName?: string;
      payerPhone?: string;
      paidAmount?: string;
      txRef?: string;
      cgv?: string;
      gate?: string;
    } = {};

    if (!activeFolder.recapConfirmedAt || !hasAccommodationSelected) {
      nextErrors.gate =
        'Le paiement est bloqué : renseignez votre arrivée et au moins 1 hébergement, puis cliquez sur « Confirmer mon récapitulatif » à l’étape 5.';
    }

    const trimmedName = feePayerName.trim();
    if (trimmedName) {
      const nameCheck = validateHumanName(trimmedName, 'Nom du payeur', false);
      if (!nameCheck.valid) nextErrors.payerName = nameCheck.error;
    }

    const phoneCheck = validatePhoneCiOrIntl(feePayerPhone, true);
    if (!phoneCheck.valid) nextErrors.payerPhone = phoneCheck.error;

    const expectedFee = budgetBreakdown.dossierFeeAmountXof;
    const paidAmt = Math.round(Number(feePaidAmountXof || 0));
    if (!Number.isFinite(paidAmt) || paidAmt < expectedFee) {
      nextErrors.paidAmount = `Le montant payé doit être d’au moins ${expectedFee.toLocaleString('fr-FR')} FCFA.`;
    }

    const hasScreenshot = feeProofImageDataUrl.startsWith('data:image/');
    const cleanRef = feeTxRef.trim();
    if (!hasScreenshot && !cleanRef) {
      nextErrors.txRef =
        'Ajoutez une capture d’écran du paiement OU saisissez la référence de transaction.';
    } else if (cleanRef) {
      const txCheck = validateTransactionRef(cleanRef);
      if (!txCheck.valid) nextErrors.txRef = txCheck.error;
    }

    if (!acceptedCgvForFee) {
      nextErrors.cgv =
        'Cochez la case d’acceptation des Conditions générales et de la Politique d’annulation.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFeeFormErrors(nextErrors);
      const firstErr = Object.values(nextErrors)[0];
      if (firstErr && onNotify) onNotify(firstErr);
      return;
    }
    setFeeFormErrors({});

    setDeclaringFee(true);
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(activeFolder.id)}/declare-fee`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentMethod: feePaymentMethod,
            ...(trimmedName ? { payerName: trimmedName } : {}),
            payerPhone: phoneCheck.value || feePayerPhone.trim(),
            paidAmountXof: paidAmt,
            ...(cleanRef
              ? { transactionRef: cleanRef, transactionReference: cleanRef }
              : {}),
            ...(hasScreenshot ? { proofImageDataUrl: feeProofImageDataUrl } : {}),
            termsAccepted: true,
            acceptedCgv: true,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setFeeFormErrors({ gate: data?.error || 'Impossible de déclarer les frais de dossier.' });
        if (onNotify) onNotify(data?.error || 'Impossible de déclarer les frais de dossier.');
        return;
      }
      setLocalFeeOverrideStatus('in_verification');
      setFeeTxRef('');
      setFeeProofImageDataUrl('');
      setFeeProofFileName('');
      setFeeFormErrors({});
      if (onNotify) {
        onNotify(
          'Preuve de paiement envoyée. L’administrateur vérifiera la réception dans son tableau de bord.'
        );
      }
    } catch {
      if (onNotify) onNotify('Erreur réseau lors de la déclaration des frais de dossier.');
    } finally {
      setDeclaringFee(false);
    }
  };

  const handleFetchSmartAlternatives = async (res: ReservationDoc, broaden = false) => {
    setAltDrawerRes(res);
    setBroadenAltSearch(broaden);
    setLoadingAlts(true);
    setRecalcPreview(null);
    try {
      const resp = await authorizedFetch('/api/amaro/alternatives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: res.serviceId,
          cityId: res.cityId,
          category: res.category,
          scheduledDate: res.scheduledDate,
          scheduledTime: res.scheduledTime,
          participants: res.participants,
          maxBudgetXof: broaden
            ? Math.round((res.providerPrice || 50000) * 1.5)
            : Math.max(res.providerPrice || 50000, 35000),
          principalTransportProviderId: activeTransportProvider?.providerId || undefined,
          broadenCitySearch: broaden,
        }),
      });
      const data = await resp.json();
      setServerAlternatives(Array.isArray(data?.alternatives) ? data.alternatives : []);
      setAltEmptyReason(data?.emptyReason || '');
    } catch {
      setServerAlternatives([]);
      setAltEmptyReason('Impossible de charger les alternatives du serveur.');
    } finally {
      setLoadingAlts(false);
    }
  };

  const handlePreviewRecalculation = async (
    forReservation: ReservationDoc,
    candidate: CatalogueItem
  ) => {
    if (!activeFolder) return;
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(activeFolder.id)}/recalculate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            replacedServiceId: forReservation.serviceId,
            replacementServiceId: candidate.id,
            scheduledDate: forReservation.scheduledDate,
            scheduledTime: forReservation.scheduledTime,
            participants: forReservation.participants,
          }),
        }
      );
      const data = await resp.json();
      setRecalcPreview({
        candidate,
        forReservation,
        valid: Boolean(data?.valid),
        conflicts: Array.isArray(data?.conflicts) ? data.conflicts : [],
        warnings: Array.isArray(data?.warnings) ? data.warnings : [],
        beforeTotalXof: Number(data?.beforeTotalXof || forReservation.providerPrice || 0),
        afterTotalXof: Number(
          data?.afterTotalXof || candidate.priceAmount * forReservation.participants
        ),
        deltaXof: Number(data?.deltaXof || 0),
        summaryFr:
          data?.summaryFr ||
          `Remplacement de « ${forReservation.serviceTitle} » par « ${candidate.title} ».`,
      });
    } catch {
      if (onNotify) onNotify('Impossible de calculer l’aperçu avant/après.');
    }
  };

  const handleOpenElectronicReceipt = async (res: ReservationDoc) => {
    if (res.paymentStatus !== 'succeeded') {
      if (onNotify) {
        onNotify(
          'Aucun reçu électronique ne peut être émis tant que le paiement n’est pas réellement confirmé.'
        );
      }
      return;
    }
    setLoadingReceiptId(res.id);
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(res.id)}/receipt`
      );
      const data = await resp.json();
      if (!resp.ok || !data?.receipt) {
        if (onNotify) {
          onNotify(data?.error || 'Reçu électronique indisponible.');
        }
        return;
      }
      setActiveReceipt(data.receipt as ElectronicReceiptData);
    } catch {
      if (onNotify) {
        onNotify('Impossible de récupérer le reçu électronique vérifié.');
      }
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const handleStartOnlineReservationCheckout = async (
    res: ReservationDoc,
    budgetOverrideConfirmed = false
  ) => {
    setOnlineCheckoutBusyId(res.id);
    try {
      const resp = await authorizedFetch('/api/amaro/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'reservation',
          reservationId: res.id,
          ...(budgetOverrideConfirmed ? { budgetOverrideConfirmed: true } : {}),
          returnUrl: `${window.location.origin}/?payment_ref=${encodeURIComponent(res.id)}`,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 409 && data?.code === 'BUDGET_EXCEEDED' && !budgetOverrideConfirmed) {
        setBudgetOverrunModal({
          res,
          message:
            data?.error ||
            'Le total dépasse le plafond budgétaire du dossier. Confirmez pour poursuivre le paiement.',
        });
        return;
      }
      if (!resp.ok || !data?.checkoutUrl) {
        onNotify?.(data?.error || 'Impossible d’initialiser le paiement en ligne.');
        return;
      }
      window.location.assign(String(data.checkoutUrl));
    } catch {
      onNotify?.('Erreur réseau lors du lancement du paiement en ligne.');
    } finally {
      setOnlineCheckoutBusyId(null);
    }
  };

  const handleStartOnlineDossierFeeCheckout = async () => {
    if (!activeFolder) return;
    if (!activeFolder.recapConfirmedAt || !hasAccommodationSelected) {
      const gateMsg =
        'Le paiement est accessible uniquement après validation du récapitulatif (arrivée et hébergement renseignés).';
      setFeeFormErrors((prev) => ({ ...prev, gate: gateMsg }));
      onNotify?.(gateMsg);
      return;
    }
    if (!acceptedCgvForFee) {
      setFeeFormErrors((prev) => ({
        ...prev,
        cgv: 'Cochez les CGV Client et la Politique d’annulation avant de régler.',
      }));
      onNotify?.('Veuillez accepter les CGV Client et la Politique d’annulation avant de régler.');
      return;
    }
    setOnlineFeeCheckoutBusy(true);
    try {
      const resp = await authorizedFetch('/api/amaro/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'dossier_fee',
          folderId: activeFolder.id,
          termsAccepted: true,
          returnUrl: `${window.location.origin}/?payment_ref=${encodeURIComponent(activeFolder.id)}`,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.checkoutUrl) {
        onNotify?.(data?.error || 'Impossible d’initialiser le règlement des frais de dossier.');
        return;
      }
      window.location.assign(String(data.checkoutUrl));
    } catch {
      onNotify?.('Erreur réseau lors du lancement du paiement en ligne.');
    } finally {
      setOnlineFeeCheckoutBusy(false);
    }
  };

  // Electronic Logbook unified view: links folderItems + standalone custom journalEntries
  const logbookSummary = useMemo(() => {
    const byLinkedItem = new Map<string, JournalEntryDoc>();
    const standaloneEntries: JournalEntryDoc[] = [];

    for (const entry of journalEntries) {
      if (entry.linkedItemId) {
        byLinkedItem.set(entry.linkedItemId, entry);
      } else if (entry.id.startsWith('item-')) {
        byLinkedItem.set(entry.id.slice(5), entry);
      } else {
        standaloneEntries.push(entry);
      }
    }

    const sortedItems = [...folderItems].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startTime.localeCompare(b.startTime);
    });

    const itemRows = sortedItems.map((it) => {
      const linked = byLinkedItem.get(it.id);
      return {
        key: `item-${it.id}`,
        entryId: linked?.id || `item-${it.id}`,
        isLinkedToItem: true,
        linkedItemId: it.id,
        stepTitle: linked?.stepTitle || it.serviceTitle,
        cityId: linked?.cityId || it.cityId,
        date: linked?.date || it.date,
        timeLabel: `${it.startTime}–${it.endTime}`,
        completed: Boolean(linked?.completed),
        personalNote: linked?.personalNote || it.notes || '',
        photoUrl: linked?.photoUrl || '',
        providerContactNote: linked?.providerContactNote || '',
      };
    });

    const customRows = standaloneEntries
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((entry) => ({
        key: entry.id,
        entryId: entry.id,
        isLinkedToItem: false,
        linkedItemId: '',
        stepTitle: entry.stepTitle,
        cityId: entry.cityId,
        date: entry.date,
        timeLabel: 'Souvenir libre',
        completed: entry.completed,
        personalNote: entry.personalNote,
        photoUrl: entry.photoUrl,
        providerContactNote: entry.providerContactNote,
      }));

    const allRows = [...itemRows, ...customRows].sort((a, b) => a.date.localeCompare(b.date));
    const totalCount = allRows.length;
    const completedCount = allRows.filter((r) => r.completed).length;
    const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    return { allRows, totalCount, completedCount, progressPct };
  }, [folderItems, journalEntries]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    const nextErrors: typeof createFormErrors = {};
    const titleCheck = sanitizePlainText(title, {
      fieldLabel: 'Nom du voyage',
      minLength: 2,
      maxLength: 130,
      required: true,
      example: 'Ex. : Découverte Abidjan & Grand-Bassam',
    });
    if (!titleCheck.valid) nextErrors.title = titleCheck.error;

    if (catalogue.length > 0) {
      const cityReadiness = evaluateCityBookability(countryCode, primaryCityId, catalogue);
      if (!cityReadiness.bookable) {
        nextErrors.primaryCityId = cityReadiness.reasonText;
      }
    }

    const datesCheck = validateStayDates({
      arrivalDate: startDate,
      departureDate: endDate,
      minAdvanceDays,
      maxStayNights,
    });
    if (datesCheck.errors.arrivalDate) nextErrors.startDate = datesCheck.errors.arrivalDate;
    if (datesCheck.errors.departureDate) nextErrors.endDate = datesCheck.errors.departureDate;

    const travCheck = validateTravelersBreakdown({
      travelersCount,
      adultsCount,
      childrenCount,
      maxTravelers,
    });
    if (travCheck.errors.travelersCount) nextErrors.travelersCount = travCheck.errors.travelersCount;
    if (travCheck.errors.adultsCount) nextErrors.adultsCount = travCheck.errors.adultsCount;
    if (travCheck.errors.childrenCount) nextErrors.childrenCount = travCheck.errors.childrenCount;

    const daysCount = Math.max(1, datesCheck.days || createStayDaysCount);
    const computedDaily = computeAutoDailyBudget(totalBudget, daysCount);
    const budgetCheck = validateBudgetCoherence({
      totalBudget,
      dailyBudget: computedDaily,
      daysCount,
      travelersCount: travCheck.travelersCount,
      currency: folderCurrency,
      minPerTravelerDayXof: ciBudgetMinXof,
      maxPerTravelerDayXof: ciBudgetMaxXof,
    });
    if (budgetCheck.errors.totalBudget) nextErrors.totalBudget = budgetCheck.errors.totalBudget;

    if (arrivalFlightTime || returnFlightTime) {
      const timeCheck = validateFlightTimesCoherence({
        arrivalDate: startDate,
        departureDate: endDate,
        arrivalTime: arrivalFlightTime || '14:30',
        departureTime: returnFlightTime || '18:30',
      });
      if (timeCheck.errors.arrivalTime) nextErrors.arrivalFlightTime = timeCheck.errors.arrivalTime;
      if (timeCheck.errors.departureTime) nextErrors.returnFlightTime = timeCheck.errors.departureTime;
    }

    const notesCheck = sanitizePlainText(preferencesNotes, {
      fieldLabel: 'Préférences et rythme',
      maxLength: 950,
      required: false,
      example: 'Ex. : Rythme calme, hôtels en bord de lagune',
    });
    if (!notesCheck.valid) nextErrors.preferencesNotes = notesCheck.error;

    if (Object.keys(nextErrors).length > 0) {
      setCreateFormErrors(nextErrors);
      const firstErr = Object.values(nextErrors)[0];
      if (firstErr && onNotify) onNotify(firstErr);
      return;
    }
    setCreateFormErrors({});

    setIsCreating(true);
    try {
      await onCreateFolder({
        title: titleCheck.value || title.trim(),
        countryCode,
        primaryCityId,
        startDate,
        endDate,
        travelersCount: travCheck.travelersCount,
        adultsCount: travCheck.adultsCount,
        childrenCount: travCheck.childrenCount,
        totalBudget: budgetCheck.totalBudget,
        dailyBudget: budgetCheck.dailyBudget,
        currency: folderCurrency,
        preferencesNotes: notesCheck.value || '',
        ...(arrivalFlightTime ? { arrivalFlightTime } : {}),
        ...(returnFlightTime ? { returnFlightTime } : {}),
      });
      setShowNewFolderForm(false);
      setDeletedFolderFeedback(null);
    } finally {
      setIsCreating(false);
    }
  };

  const activeFolderDaysCount = useMemo(() => {
    if (!activeFolder) return 1;
    return Math.max(
      1,
      computeStayInclusiveDays(activeFolder.startDate, activeFolder.endDate) || 1
    );
  }, [activeFolder]);

  const startBudgetEdit = () => {
    if (!activeFolder) return;
    setEditTotal(String(activeFolder.totalBudget));
    setEditNotes(activeFolder.preferencesNotes);
    setBudgetEditErrors({});
    setEditingBudget(true);
  };

  const handleSaveBudgetEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolder || savingBudgetEdit) return;
    const totalNum = Number(editTotal);
    const dailyComputed = computeAutoDailyBudget(totalNum, activeFolderDaysCount);
    const budgetCheck = validateBudgetCoherence({
      totalBudget: totalNum,
      dailyBudget: dailyComputed,
      daysCount: activeFolderDaysCount,
      travelersCount: activeFolder.travelersCount || 1,
      currency: activeFolder.currency || 'XOF',
      minPerTravelerDayXof: ciBudgetMinXof,
      maxPerTravelerDayXof: ciBudgetMaxXof,
    });
    const notesCheck = sanitizePlainText(editNotes, {
      fieldLabel: 'Notes dossier',
      maxLength: 950,
      required: false,
    });
    if (!budgetCheck.valid || !notesCheck.valid) {
      setBudgetEditErrors({
        totalBudget: budgetCheck.errors.totalBudget || budgetCheck.errors.dailyBudget,
        notes: notesCheck.error,
      });
      return;
    }
    setSavingBudgetEdit(true);
    try {
      const result = await onUpdateFolderBudget(
        activeFolder.id,
        budgetCheck.totalBudget,
        budgetCheck.dailyBudget,
        notesCheck.value || ''
      );
      if (result && result.ok === false) {
        setBudgetEditErrors({ general: result.error || 'Budget invalide.' });
        return;
      }
      setBudgetEditErrors({});
      setEditingBudget(false);
    } finally {
      setSavingBudgetEdit(false);
    }
  };

  const folderReservations = useMemo(() => {
    if (!activeFolder) return clientReservations;
    return clientReservations.filter((r) => r.folderId === activeFolder.id);
  }, [activeFolder, clientReservations]);

  const actionRequiredCount = useMemo(() => {
    return folderReservations.filter(
      (r) =>
        r.status === 'alternative_proposed' ||
        ((r.status === 'accepted' || r.status === 'awaiting_payment') &&
          r.paymentStatus === 'unpaid') ||
        r.status === 'rejected'
    ).length;
  }, [folderReservations]);

  const paidOrConfirmedCount = useMemo(() => {
    return folderReservations.filter(
      (r) => r.status === 'confirmed' || r.paymentStatus === 'succeeded'
    ).length;
  }, [folderReservations]);

  const plannedEnvisagedCount = useMemo(() => {
    return folderItems.filter((it) => it.stage === 'envisaged' && !it.isFreeTimeBlock).length;
  }, [folderItems]);

  const jumpToGuidedStep5 = (anchorId?: string) => {
    setSubTab('agenda');
    setGuidedStepRequest({ step: 5, nonce: Date.now() });
    if (anchorId) {
      window.setTimeout(() => {
        document.getElementById(anchorId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
    }
  };

  const nextStepGuide = useMemo(() => {
    const feeStatus = budgetBreakdown.effectiveFeeStatus;
    if (folderItems.length === 0 && folderReservations.length === 0) {
      return {
        stepLabel: 'Étape 1 sur 3 · Préparer',
        title: 'Choisissez vos dates et ajoutez vos premières prestations',
        subtitle:
          'Renseignez votre arrivée ci-dessous puis ajoutez un hôtel, un transport ou une activité.',
        buttonLabel: 'Voir le catalogue',
        tone: 'neutral' as const,
        onAction: () =>
          onOpenExplorer?.(activeFolder?.primaryCityId || currentCountry.cities[0]?.id),
      };
    }

    if (
      plannedEnvisagedCount > 0 &&
      ['pending', 'not_required', 'rejected', 'unpaid'].includes(feeStatus)
    ) {
      return {
        stepLabel: 'Étape suivante · Ouvrir le dossier',
        title: `Réglez les frais d’ouverture (${formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')})`,
        subtitle: `Vous avez ${plannedEnvisagedCount} étape(s) prête(s). Ce montant est intégralement déduit de votre séjour final.`,
        buttonLabel: 'Régler mes frais maintenant',
        tone: 'action' as const,
        onAction: () => jumpToGuidedStep5('dossier-fee-box'),
      };
    }

    if (
      plannedEnvisagedCount > 0 &&
      (feeStatus === 'declared' || feeStatus === 'in_verification')
    ) {
      return {
        stepLabel: 'En cours de vérification',
        title: 'Votre versement de frais de dossier est bien reçu',
        subtitle:
          'Notre équipe valide la réception puis vous pourrez envoyer vos demandes aux établissements.',
        buttonLabel: subTab !== 'agenda' ? 'Voir mon récapitulatif' : undefined,
        tone: 'waiting' as const,
        onAction: () => jumpToGuidedStep5('dossier-fee-box'),
      };
    }

    if (plannedEnvisagedCount > 0 && feeStatus === 'validated') {
      return {
        stepLabel: 'Prêt à envoyer',
        title: `Envoyez vos ${plannedEnvisagedCount} demande(s) de disponibilité`,
        subtitle:
          'Vos frais de dossier sont validés. Cliquez pour transmettre votre séjour aux établissements.',
        buttonLabel: 'Envoyer mes demandes',
        tone: 'ready' as const,
        onAction: () => jumpToGuidedStep5('submit-planned-items-box'),
      };
    }

    if (actionRequiredCount > 0) {
      return {
        stepLabel: 'Action attendue',
        title: `Vous avez ${actionRequiredCount} réservation(s) prête(s) à valider ou payer`,
        subtitle:
          'Des disponibilités ont été confirmées. Consultez vos réservations pour finaliser.',
        buttonLabel: subTab !== 'reservations' ? 'Voir et payer maintenant' : undefined,
        tone: 'action' as const,
        onAction: () => setSubTab('reservations'),
      };
    }

    if (folderReservations.length > 0 && paidOrConfirmedCount < folderReservations.length) {
      return {
        stepLabel: 'En attente de réponse',
        title: 'Vos demandes sont transmises aux établissements',
        subtitle:
          'Aucune action requise pour le moment : vous serez averti dès qu’une disponibilité est confirmée.',
        buttonLabel: subTab !== 'reservations' ? 'Suivre mes demandes' : undefined,
        tone: 'waiting' as const,
        onAction: () => setSubTab('reservations'),
      };
    }

    if (hasPaidBalance || isCompletedLocked) {
      return {
        stepLabel: 'Séjour confirmé',
        title: 'Tout est prêt pour votre voyage',
        subtitle:
          'Retrouvez vos reçus officiels et votre carnet de voyage accessible même sans connexion.',
        buttonLabel: subTab !== 'journal' ? 'Ouvrir carnet & reçus' : undefined,
        tone: 'ready' as const,
        onAction: () => setSubTab('journal'),
      };
    }

    return {
      stepLabel: 'Dossier suivi',
      title: 'Suivez vos réservations',
      subtitle: 'Consultez l’avancement et les notifications de votre dossier.',
      buttonLabel: subTab !== 'reservations' ? 'Voir mes réservations' : undefined,
      tone: 'waiting' as const,
      onAction: () => setSubTab('reservations'),
    };
  }, [
    activeFolder?.primaryCityId,
    actionRequiredCount,
    budgetBreakdown.dossierFeeAmountXof,
    budgetBreakdown.effectiveFeeStatus,
    currentCountry.cities,
    folderItems.length,
    folderReservations.length,
    onOpenExplorer,
    paidOrConfirmedCount,
    plannedEnvisagedCount,
    subTab,
  ]);

  if (!isSignedIn) {
    return (
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 sm:py-8 pb-24 space-y-6">
        {sessionDraft && (
          <div className="p-4 sm:p-5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <span className="font-bold text-amber-900 dark:text-amber-300">
                Proposition de l’onglet Aide prête : {sessionDraft.title}
              </span>
              <p className="text-slate-600 dark:text-slate-300">
                Connectez-vous pour la transformer en dossier permanent ({sessionDraft.daysCount} jours).
              </p>
            </div>
            <button
              type="button"
              onClick={onRequireSignIn}
              className="min-h-[42px] px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl"
            >
              Se connecter
            </button>
          </div>
        )}

        <GuidedStayBuilder
          locale={locale}
          displayCurrency={displayCurrency}
          rateInfo={rateInfo}
          countryCode={selectedCountryCode}
          countrySetting={countrySetting}
          isSignedIn={false}
          authUserUid={null}
          onRequireSignIn={onRequireSignIn}
          activeFolder={null}
          items={guestDraft.items}
          clientReservations={[]}
          catalogue={catalogue}
          effectiveFeeStatus="pending"
          dossierFeeAmountXof={countrySetting?.dossierFeeXof ?? countrySetting?.dossierFeeAmount ?? 20000}
          guestDraft={guestDraft}
          onUpdateGuestDraft={onUpdateGuestDraft}
          onOpenExplorer={(cityId, category, serviceId, options) =>
            onOpenExplorer?.(cityId, category, serviceId, options)
          }
          onUpdateItem={onUpdateGuestItem}
          onDeleteItem={onDeleteGuestItem}
          onExportPdf={() => window.print()}
          onRequestConciergeInterpreter={onRequestConciergeInterpreter}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 pb-24 md:pb-12 space-y-5">
      {/* Clean Header Bar + "Options du dossier" Drawer */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            Mon séjour · {currentCountry.nameFr}
            {activeFolder ? ` · ${activeFolder.startDate} → ${activeFolder.endDate}` : ''}
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">
            {activeFolder ? activeFolder.title : `Préparer mon séjour — ${currentCountry.nameFr}`}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowOptionsDrawer((v) => !v)}
          aria-expanded={showOptionsDrawer}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl hover:border-slate-400 whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Plus d’options</span>
        </button>
      </div>

      {/* Explicit user choice when a previous folder exists for this signed-in account */}
      {!activeFolder && resumableFolderCandidate && (
        <section
          data-testid="resume-folder-choice-banner"
          className="no-print p-4 sm:p-5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              Dossier enregistré sur votre compte
            </p>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Reprendre mon dossier du {resumableFolderCandidate.startDate} →{' '}
              {resumableFolderCandidate.endDate} ?
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              « {resumableFolderCandidate.title} » · Statut :{' '}
              <strong>
                {FOLDER_STATUS_LABELS[resumableFolderCandidate.status] ||
                  resumableFolderCandidate.status}
              </strong>
              . Vous démarrez actuellement sur un nouveau dossier vide à l’étape 1.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectFolder(resumableFolderCandidate.id)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
            >
              <ArrowRight className="w-4 h-4" />
              <span>Reprendre ce dossier</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDismissResumePrompt?.();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              <span>Nouveau dossier</span>
            </button>
          </div>
        </section>
      )}

      {/* Streamlined 3-Tab Sub-Navigation (Locked to Carnet Only when Completed — A5) */}
      {activeFolder && (
        <div className="no-print space-y-3">
          {!isCompletedLocked ? (
            <div
              role="tablist"
              aria-label="Navigation du dossier de séjour"
              className="flex items-center gap-2 overflow-x-auto pb-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'agenda'}
                onClick={() => setSubTab('agenda')}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'agenda'
                    ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>1. Mon programme ({folderItems.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'reservations'}
                onClick={() => setSubTab('reservations')}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  subTab === 'reservations'
                    ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  2. Réserver &amp; Payer ({folderReservations.length})
                </span>
                {actionRequiredCount > 0 && (
                  <span className="font-mono text-xs text-amber-500 dark:text-amber-300 font-bold tabular-nums">
                    · {actionRequiredCount} à valider
                  </span>
                )}
              </button>

              {(hasPaidBalance || isCompletedLocked) && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={subTab === 'journal'}
                  onClick={() => setSubTab('journal')}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                    subTab === 'journal'
                      ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>
                    3. Carnet &amp; Reçus ({logbookSummary.progressPct} %)
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Dossier terminé — Carnet de voyage souvenir
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Vos réservations sont closes. Consultez, téléchargez ou partagez votre carnet, contactez AMARO ou demandez de l’aide si besoin.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
                >
                  <Printer className="w-4 h-4" />
                  <span>Télécharger le carnet (PDF)</span>
                </button>
                {onCreateFolderShare && (
                  <button
                    type="button"
                    onClick={() => void onCreateFolderShare(activeFolder.id)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-teal-700 text-white"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Partager mon carnet</span>
                  </button>
                )}
                {cleanAmaroWhatsapp.length >= 8 && (
                  <a
                    href={`https://wa.me/${cleanAmaroWhatsapp}?text=${encodeURIComponent(
                      `Bonjour AMARO, j'ai une question concernant mon carnet « ${activeFolder.title} » [Réf. dossier : ${activeFolder.id}].`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-700 text-white"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Contacter AMARO</span>
                  </a>
                )}
                {amaroSupportEmail && (
                  <a
                    href={`mailto:${amaroSupportEmail}?subject=${encodeURIComponent(`Carnet AMARO — ${activeFolder.title} [Réf. dossier : ${activeFolder.id}]`)}`}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <span>E-mail AMARO</span>
                  </a>
                )}
                {onOpenAssistant && (
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                  >
                    <span>Demander de l’aide</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!isCompletedLocked && (
          <div
            className={`p-4 sm:p-5 rounded-2xl border flex flex-wrap items-center justify-between gap-4 ${
              nextStepGuide.tone === 'ready'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/80'
                : nextStepGuide.tone === 'action'
                ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/80'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="space-y-1 max-w-2xl">
              <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                {nextStepGuide.stepLabel}
              </p>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {nextStepGuide.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {nextStepGuide.subtitle}
              </p>
            </div>
            {nextStepGuide.buttonLabel && (
              <button
                type="button"
                onClick={nextStepGuide.onAction}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{nextStepGuide.buttonLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
          )}

          {/* 8-Step Clear Client Dossier Timeline */}
          {(() => {
            const feeStatus = budgetBreakdown.effectiveFeeStatus;
            const feeDeclared = ['declared', 'in_verification', 'validated'].includes(feeStatus);
            const feeValidated = feeStatus === 'validated';
            const hasReqs = folderReservations.length > 0;
            const anyConfirmedOrAccepted = folderReservations.some((r) =>
              ['accepted', 'awaiting_payment', 'confirmed'].includes(r.status)
            );
            const balancePaid =
              folderReservations.some((r) => r.paymentStatus === 'succeeded') ||
              activeFolder.status === 'paid' ||
              activeFolder.status === 'active' ||
              activeFolder.status === 'completed';
            const inProgress =
              activeFolder.status === 'active' ||
              activeFolder.status === 'completed' ||
              (balancePaid && Date.now() >= Date.parse(activeFolder.startDate));
            const hasReview =
              activeFolder.status === 'completed' ||
              travelerReviews.some((rv) => rv.folderId === activeFolder.id);
            const timelineSteps = [
              { id: 1, label: 'Dossier créé', done: true },
              { id: 2, label: 'Frais déclarés', done: feeDeclared },
              { id: 3, label: 'Frais validés', done: feeValidated },
              { id: 4, label: 'Demandes envoyées', done: hasReqs },
              { id: 5, label: 'Prestataires confirmés', done: anyConfirmedOrAccepted },
              { id: 6, label: 'Solde payé & Bon', done: balancePaid },
              { id: 7, label: 'Séjour en cours', done: inProgress },
              { id: 8, label: 'Avis post-séjour', done: hasReview },
            ];
            return (
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Chronologie de votre dossier
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeFolder.isUrgent && (
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 font-semibold">
                        Départ imminent (&lt; 72 h) — Suivi prioritaire
                      </span>
                    )}
                    {!feeDeclared && activeFolder.dossierFeeDueAt && (
                      <span className="font-mono text-amber-800 dark:text-amber-300">
                        Frais à régler avant le {activeFolder.dossierFeeDueAt.replace('T', ' ').slice(0, 16)} UTC
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                  {timelineSteps.map((st) => (
                    <div
                      key={st.id}
                      className={`p-2 rounded-xl border text-[11px] leading-tight ${
                        st.done
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200 font-semibold'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="font-mono block text-[10px] opacity-75">Étape {st.id}</span>
                      <span>{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Collapsible Secondary Drawer: Carnet souvenir, Historique, Partage famille, Budget détaillé, PDF, Suppression */}
      {showOptionsDrawer && (
        <section className="no-print p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Options du dossier (carnet, historique, partage, paramètres)
            </h2>
            <button
              type="button"
              onClick={() => setShowOptionsDrawer(false)}
              aria-label="Fermer les options du dossier"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {folders.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Historique / Changer de dossier
                </label>
                <select
                  value={activeFolder?.id || ''}
                  onChange={(e) => onSelectFolder(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      [{FOLDER_STATUS_LABELS[f.status]}] {f.title} ({f.startDate})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeFolder && hasValidatedPayment && activeFolder.status !== 'archived' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Avancement du séjour
                </label>
                <select
                  value={activeFolder.status}
                  onChange={(e) =>
                    void onUpdateFolderStatus(
                      activeFolder.id,
                      e.target.value as JourneyFolderDoc['status']
                    )
                  }
                  className="w-full min-h-[42px] px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                >
                  <option value="paid">Payé / Prêt</option>
                  <option value="active">Voyage en cours</option>
                  <option value="completed">Terminé (Carnet souvenir)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {activeFolder && (
              <>
                {(hasPaidBalance || isCompletedLocked) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab('journal');
                      setShowOptionsDrawer(false);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Carnet souvenir ({logbookSummary.progressPct} %)</span>
                  </button>
                )}

                {!isCompletedLocked && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSubTab('reservations');
                        setShowOptionsDrawer(false);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Réservations &amp; Notifications ({folderReservations.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAdvancedLifecycle((v) => !v)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>
                        {showAdvancedLifecycle
                          ? 'Masquer budget & partage avancé'
                          : 'Budget détaillé, dépenses & partage famille'}
                      </span>
                    </button>
                  </>
                )}

                {hasPaidBalance && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-teal-700 text-white"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Exporter PDF</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setShowNewFolderForm((v) => !v);
                setShowOptionsDrawer(false);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Nouveau dossier</span>
            </button>

            {activeFolder && onDeleteFolder && (
              <button
                type="button"
                onClick={() => setDeleteFolderConfirmOpen(true)}
                data-testid="delete-journey-folder-btn"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer ce dossier</span>
              </button>
            )}
          </div>
        </section>
      )}

      {deletedFolderFeedback && (
        <section
          role="status"
          data-testid="folder-deleted-summary"
          className="no-print p-5 bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-2xl space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Dossier supprimé et données de réservation effacées
              </p>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Le dossier « {deletedFolderFeedback.title} » a été supprimé définitivement
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong>{deletedFolderFeedback.reservationsCount}</strong> réservation(s) associée(s), vos étapes d’itinéraire et vos pièces liées ont été supprimées.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeletedFolderFeedback(null)}
              aria-label="Fermer cette confirmation"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-emerald-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Lifecycle & Dossier Details (accessible on demand via Options du dossier) */}
      {activeFolder && showAdvancedLifecycle && (
        <section className="no-print p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'avant', label: '1. Avant le voyage (Intention, Frais & Préparation)' },
                  { id: 'pendant', label: '2. Pendant le voyage (Terrain, Imprévus & Dépenses)' },
                  { id: 'apres', label: '3. Après le voyage (Bilan, Remerciements & Réutilisation)' },
                ] as const
              ).map((ph) => (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => setLifecyclePhase(ph.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    lifecyclePhase === ph.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {ph.label}
                </button>
              ))}
            </div>

            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                dossierGlobalConfirmation.tone === 'emerald'
                  ? 'bg-emerald-100 text-emerald-900'
                  : dossierGlobalConfirmation.tone === 'rose'
                  ? 'bg-rose-100 text-rose-900'
                  : dossierGlobalConfirmation.tone === 'amber'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              Statut global : {dossierGlobalConfirmation.badge}
            </span>
          </div>

          {/* Phase 1: Avant le voyage -> Pourquoi ce voyage ? (9.2) + Frais de dossier (Bloc 2) + Assurance & Sécurité (6.1, 6.2) */}
          {lifecyclePhase === 'avant' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Optional Travel Intention (9.2) */}
              <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Pourquoi ce voyage ? (Facultatif &amp; strictement privé)
                  </h3>
                  {onSaveFolderIntention && !folderIntention?.skipped && (
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveFolderIntention({
                          motivations: [],
                          personalNote: '',
                          skipped: true,
                        })
                      }
                      className="text-xs underline text-slate-500 hover:text-slate-800"
                    >
                      Passer cette étape
                    </button>
                  )}
                </div>

                {folderIntention?.skipped ? (
                  <p className="text-xs text-slate-500">
                    Étape passée selon votre choix. Vos notes d’intention ne sont jamais transmises aux prestataires.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {INTENTION_OPTIONS_FR.map((opt) => {
                        const savedReasons =
                          folderIntention?.reasons?.length
                            ? folderIntention.reasons
                            : folderIntention?.motivations || [];
                        const currentList =
                          selectedMotivations.length > 0
                            ? selectedMotivations
                            : savedReasons;
                        const active = currentList.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? currentList.filter((x) => x !== opt)
                                : [...currentList, opt];
                              setSelectedMotivations(next);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                              active
                                ? 'bg-[#0B192C] text-white border-[#0B192C]'
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={
                        intentionNote ||
                        folderIntention?.freeNote ||
                        folderIntention?.personalNote ||
                        ''
                      }
                      onChange={(e) => setIntentionNote(e.target.value)}
                      placeholder="Ce qui compte vraiment pour vous durant ce séjour..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    {onSaveFolderIntention && (
                      <button
                        type="button"
                        disabled={savingIntention}
                        onClick={async () => {
                          setSavingIntention(true);
                          try {
                            const savedReasons =
                              folderIntention?.reasons?.length
                                ? folderIntention.reasons
                                : folderIntention?.motivations || [];
                            await onSaveFolderIntention({
                              motivations:
                                selectedMotivations.length > 0
                                  ? selectedMotivations
                                  : savedReasons,
                              personalNote:
                                intentionNote ||
                                folderIntention?.freeNote ||
                                folderIntention?.personalNote ||
                                '',
                              skipped: false,
                            });
                          } finally {
                            setSavingIntention(false);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B192C] text-white text-xs font-semibold"
                      >
                        {savingIntention ? 'Enregistrement...' : 'Enregistrer mon intention privée'}
                      </button>
                    )}
                  </>
                )}

                {/* Insurance & Regional Security Checklist (6.1 & 6.2) */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={insuranceChecked}
                      onChange={(e) => setInsuranceChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="text-slate-700 dark:text-slate-300">
                      Checklist départ : j’ai vérifié mon{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegalDoc?.('assurance_voyage')}
                        className="underline font-semibold text-teal-700 dark:text-teal-400"
                      >
                        assurance voyage / rapatriement
                      </button>{' '}
                      et consulté les{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegalDoc?.('avis_securite_regions')}
                        className="underline font-semibold text-teal-700 dark:text-teal-400"
                      >
                        recommandations de sécurité par région
                      </button>
                      .
                    </span>
                  </label>
                </div>
              </div>

              {/* Dossier Fee Gate & Balance Workflow (Bloc 2) */}
              <div className="lg:col-span-7 p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                    Frais d’ouverture &amp; de coordination de dossier ({formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')})
                  </h3>
                  <span className="px-2.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 text-xs font-bold">
                    Statut :{' '}
                    {budgetBreakdown.effectiveFeeStatus === 'validated'
                      ? 'Validé (déductible du total final)'
                      : budgetBreakdown.effectiveFeeStatus === 'in_verification' ||
                        budgetBreakdown.effectiveFeeStatus === 'declared'
                      ? 'Déclaré · En vérification Admin'
                      : budgetBreakdown.effectiveFeeStatus === 'refund_pending'
                      ? 'Remboursement manuel dû'
                      : budgetBreakdown.effectiveFeeStatus === 'refunded'
                      ? 'Remboursé'
                      : 'Non réglé'}
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong>Règle transparente :</strong> l’exploration, l’agenda et l’assistant sont 100 % gratuits. Pour lancer les démarches réelles de réservation auprès des établissements, des frais de dossier de{' '}
                  <strong>{formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')}</strong> sont demandés : ils sont{' '}
                  <strong>intégralement déduits de votre facture finale</strong>, remboursés manuellement si AMARO n’obtient aucune prestation, et conservés uniquement si vous abandonnez le dossier après obtention des confirmations.
                </p>

                {(() => {
                  const waveNum = cleanClientSettingValue(countrySetting?.waveNumber);
                  const omNum = cleanClientSettingValue(countrySetting?.orangeMoneyNumber);
                  const mtnNum = cleanClientSettingValue(countrySetting?.mtnMoneyNumber);
                  const fallbackNum = cleanClientSettingValue(countrySetting?.amaroMobileMoneyNumber);
                  const holder = cleanClientSettingValue(countrySetting?.amaroMobileMoneyHolder);
                  const hasAnyNum = Boolean(waveNum || omNum || mtnNum || fallbackNum);
                  return (
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          Montant à régler : {formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')}
                        </span>
                        {holder && (
                          <span className="text-slate-600 dark:text-slate-300">
                            Titulaire : <strong>{holder}</strong>
                          </span>
                        )}
                      </div>
                      {hasAnyNum ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-slate-700 dark:text-slate-300">
                          {waveNum && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                              <span className="font-sans text-slate-500 block">Wave</span>
                              <strong>{waveNum}</strong>
                            </div>
                          )}
                          {omNum && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                              <span className="font-sans text-slate-500 block">Orange Money</span>
                              <strong>{omNum}</strong>
                            </div>
                          )}
                          {mtnNum && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                              <span className="font-sans text-slate-500 block">MTN Money</span>
                              <strong>{mtnNum}</strong>
                            </div>
                          )}
                          {!waveNum && !omNum && !mtnNum && fallbackNum && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 sm:col-span-3">
                              <span className="font-sans text-slate-500 block">Mobile Money AMARO</span>
                              <strong>{fallbackNum}</strong>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-slate-600 dark:text-slate-400">
                          Utilisez Wave, Orange Money ou MTN Mobile Money vers le numéro indiqué par votre conseiller AMARO, puis saisissez ci-dessous la référence de votre transaction.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {(budgetBreakdown.effectiveFeeStatus === 'declared' ||
                  budgetBreakdown.effectiveFeeStatus === 'in_verification') && (
                  <div className="p-3.5 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                      <span>Paiement en attente de validation</span>
                    </p>
                    <p>
                      Votre règlement ({formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')})
                      {activeFolder.dossierTxRef ? (
                        <>
                          {' '}
                          sous la référence <strong className="font-mono">{activeFolder.dossierTxRef}</strong>
                        </>
                      ) : null}{' '}
                      est bien enregistré. Notre équipe vérifie la réception puis débloque l’envoi de vos réservations.
                    </p>
                  </div>
                )}

                {['pending', 'not_required', 'rejected', 'unpaid'].includes(
                  budgetBreakdown.effectiveFeeStatus
                ) && (
                  <form onSubmit={(e) => void handleDeclareDossierFee(e)} className="space-y-2.5">
                    {!canPayDossierFee && (
                      <div className="p-3 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Paiement bloqué avant validation du récapitulatif</span>
                        </p>
                        <p>
                          Renseignez votre arrivée et au moins 1 hébergement, puis cliquez sur « Confirmer mon récapitulatif et débloquer le paiement » à l’étape 5.
                        </p>
                      </div>
                    )}
                    {feeFormErrors.gate && (
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        {feeFormErrors.gate}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Moyen de paiement
                        </label>
                        <select
                          value={feePaymentMethod}
                          onChange={(e) => setFeePaymentMethod(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          {Array.from(
                            new Set([
                              'Wave',
                              ...(currentCountry.paymentMethods || []),
                              'Virement bancaire',
                              'Carte bancaire',
                            ])
                          ).map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Votre numéro de téléphone *
                        </label>
                        <input
                          type="tel"
                          required
                          value={feePayerPhone}
                          onChange={(e) => {
                            setFeePayerPhone(e.target.value);
                            if (feeFormErrors.payerPhone) {
                              setFeeFormErrors((p) => ({ ...p, payerPhone: undefined }));
                            }
                          }}
                          placeholder="Ex. +225 07 01 02 03 04"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                        />
                        {feeFormErrors.payerPhone && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.payerPhone}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Montant payé (FCFA) *
                        </label>
                        <NumericField
                          min={budgetBreakdown.dossierFeeAmountXof}
                          step={500}
                          value={feePaidAmountXof}
                          onValueChange={(v) => {
                            setFeePaidAmountXof(v);
                            if (feeFormErrors.paidAmount) {
                              setFeeFormErrors((p) => ({ ...p, paidAmount: undefined }));
                            }
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                        />
                        {feeFormErrors.paidAmount && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.paidAmount}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Nom du payeur (optionnel)
                        </label>
                        <input
                          type="text"
                          value={feePayerName}
                          onChange={(e) => {
                            setFeePayerName(e.target.value);
                            if (feeFormErrors.payerName) {
                              setFeeFormErrors((p) => ({ ...p, payerName: undefined }));
                            }
                          }}
                          placeholder="Ex. Koné Awa"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        {feeFormErrors.payerName && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.payerName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                        Preuve de paiement (choisissez une des deux options) *
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Option A : Capture d’écran du paiement
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleProofFileChange(e.target.files?.[0] || null)}
                            className="w-full text-xs file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:font-semibold"
                          />
                          {feeProofBusy && (
                            <p className="text-[11px] text-slate-500">Préparation de la capture...</p>
                          )}
                          {feeProofImageDataUrl && (
                            <div className="flex items-center gap-2 pt-1">
                              <img
                                src={feeProofImageDataUrl}
                                alt="Capture de paiement"
                                className="w-12 h-12 rounded-lg object-cover border border-slate-300"
                              />
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold truncate max-w-[160px]">
                                {feeProofFileName || 'Capture prête'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleProofFileChange(null)}
                                className="text-[11px] text-rose-600 underline"
                              >
                                Retirer
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Option B : Référence de paiement
                          </label>
                          <input
                            type="text"
                            value={feeTxRef}
                            onChange={(e) => {
                              setFeeTxRef(e.target.value);
                              if (feeFormErrors.txRef) {
                                setFeeFormErrors((p) => ({ ...p, txRef: undefined }));
                              }
                            }}
                            placeholder="Ex. WAVE-CI-849201"
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                      </div>
                      {feeFormErrors.txRef && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {feeFormErrors.txRef}
                        </p>
                      )}
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={acceptedCgvForFee}
                        onChange={(e) => {
                          setAcceptedCgvForFee(e.target.checked);
                          if (feeFormErrors.cgv) {
                            setFeeFormErrors((p) => ({ ...p, cgv: undefined }));
                          }
                        }}
                        className="mt-0.5"
                      />
                      <span>
                        J’ai lu et j’accepte les{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegalDoc?.('cgv_client')}
                          className="underline font-bold"
                        >
                          CGV Client
                        </button>{' '}
                        et la{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegalDoc?.('politique_annulation')}
                          className="underline font-bold"
                        >
                          Politique d’annulation
                        </button>{' '}
                        avant tout versement.
                      </span>
                    </label>
                    {feeFormErrors.cgv && (
                      <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {feeFormErrors.cgv}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={!acceptedCgvForFee || declaringFee || !canPayDossierFee}
                      className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-bold disabled:opacity-50"
                    >
                      {declaringFee ? 'Transmission...' : 'Valider'}
                    </button>
                  </form>
                )}

                {(activeFolder.balanceDueAt || activeFolder.balanceDueDeadlineAt) && (
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                    Échéance règlement du solde (48 h après confirmation) :{' '}
                    <span className="font-mono">
                      {(activeFolder.balanceDueAt || activeFolder.balanceDueDeadlineAt || '')
                        .replace('T', ' ')
                        .slice(0, 16)}{' '}
                      UTC
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Phase 2: Pendant le voyage -> Imprévu & Dépenses réelles sur place */}
          {lifecyclePhase === 'pendant' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-900 dark:text-rose-300">
                  Signaler un imprévu sur place (retard, météo, fatigue, fermeture)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Décrivez l’imprévu ou ouvrez directement vos réservations pour demander jusqu’à 3 alternatives réelles dans la même ville sans pénalité arbitraire.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={incidentNote}
                    onChange={(e) => setIncidentNote(e.target.value)}
                    placeholder={`Ex. : Retard de trajet à ${currentCountry.cities[0]?.name || currentCountry.nameFr}, besoin de décaler la visite...`}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab('reservations');
                      if (onNotify && incidentNote.trim()) {
                        onNotify(
                          'Sélectionnez la prestation concernée ci-dessous pour afficher jusqu’à 3 alternatives réelles.'
                        );
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold shrink-0"
                  >
                    Trouver une alternative
                  </button>
                </div>
              </div>

              {onAddFolderExpense && (
                <form
                  noValidate
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const nextExpErrors: typeof expenseFormErrors = {};
                    const labelCheck = sanitizePlainText(expLabel, {
                      fieldLabel: 'Libellé de la dépense',
                      minLength: 2,
                      maxLength: 140,
                      required: true,
                      example: 'Ex. : Déjeuner maquis',
                    });
                    if (!labelCheck.valid) nextExpErrors.label = labelCheck.error;

                    const amountCheck = validatePositiveExpenseAmount(
                      expAmount,
                      activeFolder.currency,
                      activeFolder.totalBudget
                    );
                    if (!amountCheck.valid) nextExpErrors.amount = amountCheck.error;

                    const dateCheck = validateDateWithinStayOrFuture({
                      date: expDate,
                      stayStartDate: activeFolder.startDate,
                      stayEndDate: activeFolder.endDate,
                    });
                    if (!dateCheck.valid) nextExpErrors.date = dateCheck.error;

                    if (Object.keys(nextExpErrors).length > 0) {
                      setExpenseFormErrors(nextExpErrors);
                      return;
                    }
                    setExpenseFormErrors({});

                    const res = await onAddFolderExpense({
                      label: labelCheck.value || expLabel.trim(),
                      category: expCategory,
                      amount: amountCheck.value || 0,
                      currency: activeFolder.currency,
                      date: dateCheck.value || expDate,
                    });
                    if (res && res.ok === false) {
                      setExpenseFormErrors({ general: res.error || 'Dépense refusée par le serveur.' });
                      return;
                    }
                    setExpLabel('');
                  }}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Saisir une dépense réelle sur place ({folderExpenses.length} enregistrée(s))
                  </h3>
                  {expenseFormErrors.general && (
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                      {expenseFormErrors.general}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2 space-y-1">
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={expLabel}
                        onChange={(e) => {
                          setExpLabel(e.target.value);
                          if (expenseFormErrors.label) setExpenseFormErrors((p) => ({ ...p, label: undefined }));
                        }}
                        placeholder="Ex. : Déjeuner maquis"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      {expenseFormErrors.label && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {expenseFormErrors.label}
                        </p>
                      )}
                    </div>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ServiceCategory)}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {(Object.keys(t.categories) as ServiceCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {t.categories[cat]}
                        </option>
                      ))}
                    </select>
                    <div className="space-y-1">
                      <NumericField
                        min={1}
                        value={expAmount}
                        onValueChange={(v) => {
                          setExpAmount(v);
                          if (expenseFormErrors.amount) setExpenseFormErrors((p) => ({ ...p, amount: undefined }));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      {expenseFormErrors.amount && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {expenseFormErrors.amount}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <input
                        type="date"
                        min={activeFolder.startDate || getTodayIso()}
                        max={activeFolder.endDate}
                        value={expDate}
                        onChange={(e) => {
                          setExpDate(e.target.value);
                          if (expenseFormErrors.date) setExpenseFormErrors((p) => ({ ...p, date: undefined }));
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      {expenseFormErrors.date && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {expenseFormErrors.date}
                        </p>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#0B192C] text-white text-xs font-bold"
                    >
                      Ajouter aux dépenses réelles
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Phase 3: Après le voyage -> Réutiliser comme modèle, Partage familial en lecture seule & Suggestion discrète (10.4) */}
          {lifecyclePhase === 'apres' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Continuité &amp; Partage familial en lecture seule (10.4)
                </h3>
                <div className="flex flex-wrap gap-2">
                  {onDuplicateFolderAsTemplate && (
                    <button
                      type="button"
                      onClick={() => void onDuplicateFolderAsTemplate(activeFolder)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B192C] text-white text-xs font-bold"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Réutiliser ce voyage comme modèle
                    </button>
                  )}
                  {isCarnetFinished && onCreateFolderShare && (
                    <button
                      type="button"
                      onClick={() => void onCreateFolderShare(activeFolder.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Partager mon carnet
                    </button>
                  )}
                </div>

                {folderShares.filter((s) => s.folderId === activeFolder.id && !s.revoked).map((sh) => {
                  const shareToken = sh.shareToken || sh.id;
                  const shareUrl = `${window.location.origin}/?share=${encodeURIComponent(shareToken)}`;
                  return (
                    <div
                      key={sh.id}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono truncate max-w-xs">{shareUrl}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(shareUrl);
                            onNotify?.('Lien de lecture seule copié.');
                          }}
                          className="underline font-semibold text-teal-700"
                        >
                          Copier
                        </button>
                        {onRevokeFolderShare && (
                          <button
                            type="button"
                            onClick={() => void onRevokeFolderShare(sh.id)}
                            className="underline font-semibold text-rose-700"
                          >
                            Révoquer
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!dismissedNextTripHint && (
                <div className="p-4 rounded-xl bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800/60 flex items-start justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-teal-900 dark:text-teal-200">
                      Idée discrète pour un prochain séjour en {currentCountry.nameFr}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      Après {activeFolder.primaryCityId}, explorez à votre rythme{' '}
                      <strong>
                        {currentCountry.cities.length > 1
                          ? `${currentCountry.cities[1].name} (${currentCountry.cities[1].region})`
                          : 'de nouvelles régions'}
                      </strong>
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedNextTripHint(true)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                    aria-label="Masquer cette suggestion"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Create New Journey Folder Form (only opened when explicitly requested via Options du dossier) */}
      {showNewFolderForm && (
        <form
          id="create-new-folder-form"
          onSubmit={handleCreateSubmit}
          className="no-print p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {folders.length === 0
                ? `Activer mon Premier Dossier & Agenda Automatique (${currentCountry.nameFr})`
                : 'Créer un Nouveau Dossier de Voyage Intelligent'}
            </h2>
            {folders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewFolderForm(false)}
                className="min-h-[44px] px-2 text-xs text-slate-500"
              >
                Fermer
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nom du voyage
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (createFormErrors.title) setCreateFormErrors((p) => ({ ...p, title: undefined }));
                }}
                required
                minLength={2}
                maxLength={130}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.title && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.title}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Pays &amp; Ville principale
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCountryCode(next);
                    const c = countriesRegistry.find((x) => x.code === next);
                    if (c?.cities[0]) setPrimaryCityId(c.cities[0].id);
                    if (c?.currency) setFolderCurrency(c.currency as CurrencyCode);
                  }}
                  className="min-h-[44px] px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                >
                  {countriesRegistry.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.nameFr}
                    </option>
                  ))}
                </select>
                <select
                  value={primaryCityId}
                  onChange={(e) => {
                    setPrimaryCityId(e.target.value);
                    if (createFormErrors.primaryCityId) {
                      setCreateFormErrors((p) => ({ ...p, primaryCityId: undefined }));
                    }
                  }}
                  className="min-h-[44px] px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                >
                  {selectedCountry.cities.map((city) => {
                    const readiness =
                      catalogue.length > 0
                        ? evaluateCityBookability(countryCode, city.id, catalogue)
                        : null;
                    const unready = Boolean(readiness && !readiness.bookable);
                    return (
                      <option
                        key={city.id}
                        value={city.id}
                        disabled={unready && city.id !== primaryCityId}
                      >
                        {city.name}
                        {unready ? ' (Bientôt disponible)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              {createFormErrors.primaryCityId && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.primaryCityId}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date d’arrivée
              </label>
              <input
                type="date"
                min={minAllowedArrivalIso}
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (endDate <= nextStart) {
                    setEndDate(addDaysIso(nextStart, 1));
                  }
                  setCreateFormErrors((p) => ({ ...p, startDate: undefined, endDate: undefined }));
                }}
                required
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.startDate && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.startDate}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date de départ
              </label>
              <input
                type="date"
                min={addDaysIso(startDate || minAllowedArrivalIso, 1)}
                max={addDaysIso(startDate || minAllowedArrivalIso, maxStayNights)}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCreateFormErrors((p) => ({ ...p, endDate: undefined }));
                }}
                required
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.endDate && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.endDate}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Adultes (min. 1)
                  </label>
                  <NumericField
                    min={1}
                    max={maxTravelers}
                    value={adultsCount}
                    onValueChange={(v) => {
                      const nextAdults = Math.max(1, Math.round(v));
                      setAdultsCount(nextAdults);
                      setTravelersCount(nextAdults + Math.max(0, childrenCount));
                      setCreateFormErrors((p) => ({
                        ...p,
                        adultsCount: undefined,
                        travelersCount: undefined,
                      }));
                    }}
                    required
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Enfants
                  </label>
                  <NumericField
                    min={0}
                    max={maxTravelers - 1}
                    value={childrenCount}
                    onValueChange={(v) => {
                      const nextChildren = Math.max(0, Math.round(v));
                      setChildrenCount(nextChildren);
                      setTravelersCount(Math.max(1, adultsCount) + nextChildren);
                      setCreateFormErrors((p) => ({
                        ...p,
                        childrenCount: undefined,
                        travelersCount: undefined,
                      }));
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                Total : <strong>{travelersCount}</strong> voyageur(s) (max {maxTravelers})
              </p>
              {(createFormErrors.travelersCount ||
                createFormErrors.adultsCount ||
                createFormErrors.childrenCount) && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.travelersCount ||
                    createFormErrors.adultsCount ||
                    createFormErrors.childrenCount}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Budget total du séjour (champ de référence · {folderCurrency})
              </label>
              <NumericField
                min={1}
                value={totalBudget}
                onValueChange={(v) => {
                  setTotalBudget(v);
                  if (createFormErrors.totalBudget) {
                    setCreateFormErrors((p) => ({ ...p, totalBudget: undefined }));
                  }
                }}
                required
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.totalBudget && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.totalBudget}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Budget par jour (calculé automatiquement)
              </label>
              <div className="w-full min-h-[44px] px-3 py-2.5 text-xs font-mono bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200">
                {computedDailyBudget.toLocaleString('fr-FR')} {folderCurrency} / jour ({createStayDaysCount} jours)
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Devise du dossier
              </label>
              <select
                value={folderCurrency}
                onChange={(e) => setFolderCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              >
                {Array.from(
                  new Set([
                    selectedCountry.currency,
                    'XOF',
                    'XAF',
                    'MAD',
                    'TND',
                    'GHS',
                    'NGN',
                    'EGP',
                    'ZAR',
                    'KES',
                    'TZS',
                    'RWF',
                    'ETB',
                    'EUR',
                    'TRY',
                    'AED',
                    'USD',
                  ])
                ).map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                    {cur === selectedCountry.currency
                      ? ` (Devise locale · ${selectedCountry.nameFr})`
                      : cur === 'EUR'
                      ? ' (Euro)'
                      : cur === 'USD'
                      ? ' (Dollar US)'
                      : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Heure d’atterrissage prévue (optionnel, ex. 14:30)
              </label>
              <input
                type="time"
                value={arrivalFlightTime}
                onChange={(e) => {
                  setArrivalFlightTime(e.target.value);
                  setCreateFormErrors((p) => ({ ...p, arrivalFlightTime: undefined }));
                }}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.arrivalFlightTime && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.arrivalFlightTime}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Heure du vol retour prévue (optionnel, ex. 18:30)
              </label>
              <input
                type="time"
                value={returnFlightTime}
                onChange={(e) => {
                  setReturnFlightTime(e.target.value);
                  setCreateFormErrors((p) => ({ ...p, returnFlightTime: undefined }));
                }}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              {createFormErrors.returnFlightTime && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {createFormErrors.returnFlightTime}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Préférences et rythme souhaité
            </label>
            <input
              type="text"
              value={preferencesNotes}
              onChange={(e) => {
                setPreferencesNotes(e.target.value);
                if (createFormErrors.preferencesNotes) {
                  setCreateFormErrors((p) => ({ ...p, preferencesNotes: undefined }));
                }
              }}
              maxLength={950}
              className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            />
            {createFormErrors.preferencesNotes && (
              <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                {createFormErrors.preferencesNotes}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="min-h-[44px] px-6 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
          >
            {isCreating ? 'Enregistrement Cloud...' : 'Enregistrer le Dossier de Voyage'}
          </button>
        </form>
      )}

      {/* Last Journey Brain Server Diagnostic Banner — uniquement en cas de conflit réel */}
      {lastBrainDiagnostic &&
        Array.isArray(lastBrainDiagnostic.conflicts) &&
        lastBrainDiagnostic.conflicts.length > 0 && (
          <div className="no-print p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-900 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Point d’attention sur votre programme</span>
            </div>
            {Array.from(new Set(lastBrainDiagnostic.conflicts)).map((c, idx) => (
              <p key={`c-${idx}`} className="text-xs text-rose-800 dark:text-rose-200 font-medium">
                {c}
              </p>
            ))}
          </div>
        )}

      {!activeFolder && offlineSnapshot && hasAnyPaidInOffline && (
        <section className="no-print p-5 rounded-2xl bg-slate-900 text-slate-100 border border-slate-700 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="font-display text-sm font-bold text-white">
                Carnet Hors-Ligne de Sécurité ({offlineSnapshot.countryName})
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-300">
              Synchronisé le {new Date(offlineSnapshot.savedAtIso).toLocaleString('fr-FR')}
            </span>
          </div>
          {offlineSnapshot.emergencyNumbers.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {offlineSnapshot.emergencyNumbers.map((em, idx) => (
                <a
                  key={`${em.serviceFr}-${idx}`}
                  href={`tel:${em.number.replace(/\s+/g, '')}`}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <span className="font-medium text-slate-200 truncate">{em.serviceFr}</span>
                  <span className="font-mono font-bold text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <Phone className="w-3.5 h-3.5" />
                    {em.number}
                  </span>
                </a>
              ))}
            </div>
          )}
          {offlineSnapshot.confirmedReservations.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-teal-300">
                Références de réservations enregistrées ({offlineSnapshot.confirmedReservations.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {offlineSnapshot.confirmedReservations.map((res) => (
                  <div
                    key={res.id}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-0.5"
                  >
                    <p className="font-bold text-white">{res.serviceTitle}</p>
                    <p className="font-mono text-slate-300">
                      {res.scheduledDate} · {res.scheduledTime} · {res.paymentStatus}
                    </p>
                    {(res.onlinePaymentRef || res.clientTxRef) && (
                      <p className="font-mono text-amber-300">
                        Réf : {res.onlinePaymentRef || res.clientTxRef}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {isSignedIn && (!activeFolder || isCompletedLocked) && showFallbackNotifications && (
        <section
          id="journey-notifications-fallback"
          className="no-print p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500" />
              <span>Mes notifications ({notifications.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              {onMarkAllNotificationsRead && notifications.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={() => void onMarkAllNotificationsRead()}
                  className="min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  Tout marquer lu
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFallbackNotifications(false)}
                aria-label="Fermer mes notifications"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune notification pour le moment.</p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {notifications.slice(0, 20).map((n) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    n.read
                      ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
                      : 'bg-amber-50/70 dark:bg-slate-950 border-amber-300 dark:border-amber-700 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-semibold">{n.title}</strong>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(n.id)}
                        className="text-xs font-semibold text-[#0B192C] dark:text-amber-400 underline shrink-0"
                      >
                        Marquer lu
                      </button>
                    )}
                  </div>
                  <p className="leading-relaxed">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          SUB-TAB 1: PARCOURS GUIDÉ CHRONOLOGIQUE EN 5 ÉTAPES
         ===================================================================== */}
      {subTab === 'agenda' && (
        <GuidedStayBuilder
          locale={locale}
          displayCurrency={displayCurrency}
          rateInfo={rateInfo}
          countryCode={selectedCountryCode}
          countrySetting={countrySetting}
          isSignedIn={isSignedIn}
          authUserUid={authUserUid}
          onRequireSignIn={onRequireSignIn}
          activeFolder={activeFolder}
          items={folderItems}
          clientReservations={clientReservations}
          catalogue={catalogue}
          effectiveFeeStatus={budgetBreakdown.effectiveFeeStatus}
          dossierFeeAmountXof={budgetBreakdown.dossierFeeAmountXof}
          guestDraft={guestDraft}
          onUpdateGuestDraft={onUpdateGuestDraft}
          onOpenExplorer={(cityId, category, serviceId, options) =>
            onOpenExplorer?.(cityId, category, serviceId, options)
          }
          onDeleteItem={onDeleteJourneyItem}
          onUpdateItem={onUpdateJourneyItem}
          onUpdateFolderDatesOrCity={
            activeFolder && onUpdateFolderDatesOrCity
              ? (payload) => onUpdateFolderDatesOrCity(activeFolder.id, payload)
              : undefined
          }
          onConfirmFolderRecap={onConfirmFolderRecap}
          onSubmitPlannedItems={onSubmitPlannedItems}
          onOpenReservationsTab={() => setSubTab('reservations')}
          onOpenJournalTab={() => setSubTab('journal')}
          onExportPdf={() => window.print()}
          forcedStepRequest={guidedStepRequest}
          lastValidatedStage={lastValidatedStage}
          onRequestConciergeInterpreter={onRequestConciergeInterpreter}
          dossierFeeSection={
            activeFolder ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800/70 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Frais d’ouverture de dossier ({formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')})
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Montant déduit à 100 % de votre facture finale (remboursé si aucune prestation n’est disponible).
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-xs font-bold">
                    {budgetBreakdown.effectiveFeeStatus === 'validated'
                      ? 'Validé et déduit'
                      : budgetBreakdown.effectiveFeeStatus === 'in_verification' ||
                        budgetBreakdown.effectiveFeeStatus === 'declared'
                      ? 'Reçu · Vérification en cours'
                      : 'À régler pour lancer'}
                  </span>
                </div>

                {(() => {
                  const waveNum = cleanClientSettingValue(countrySetting?.waveNumber);
                  const omNum = cleanClientSettingValue(countrySetting?.orangeMoneyNumber);
                  const mtnNum = cleanClientSettingValue(countrySetting?.mtnMoneyNumber);
                  const fallbackNum = cleanClientSettingValue(countrySetting?.amaroMobileMoneyNumber);
                  const holder = cleanClientSettingValue(countrySetting?.amaroMobileMoneyHolder);
                  const hasAnyNum = Boolean(waveNum || omNum || mtnNum || fallbackNum);
                  return hasAnyNum ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono text-slate-700 dark:text-slate-300">
                      {waveNum && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="font-sans text-slate-500 block">Wave {holder ? `(${holder})` : ''}</span>
                          <strong>{waveNum}</strong>
                        </div>
                      )}
                      {omNum && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="font-sans text-slate-500 block">Orange Money</span>
                          <strong>{omNum}</strong>
                        </div>
                      )}
                      {mtnNum && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="font-sans text-slate-500 block">MTN Money</span>
                          <strong>{mtnNum}</strong>
                        </div>
                      )}
                      {!waveNum && !omNum && !mtnNum && fallbackNum && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 sm:col-span-3">
                          <span className="font-sans text-slate-500 block">Mobile Money AMARO</span>
                          <strong>{fallbackNum}</strong>
                        </div>
                      )}
                    </div>
                  ) : null;
                })()}

                {(budgetBreakdown.effectiveFeeStatus === 'declared' ||
                  budgetBreakdown.effectiveFeeStatus === 'in_verification') && (
                  <p className="text-xs text-amber-800 dark:text-amber-200 font-medium">
                    Votre versement est bien enregistré et en cours de vérification. Dès confirmation, vous pourrez envoyer vos demandes ci-dessous.
                  </p>
                )}

                {['pending', 'not_required', 'rejected', 'unpaid'].includes(
                  budgetBreakdown.effectiveFeeStatus
                ) && (
                  <form onSubmit={(e) => void handleDeclareDossierFee(e)} className="space-y-3">
                    {!canPayDossierFee && (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                        <strong>Étape requise :</strong> validez le récapitulatif complet ci-dessus (arrivée + au moins 1 hébergement) pour activer ce règlement.
                      </div>
                    )}
                    {feeFormErrors.gate && (
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        {feeFormErrors.gate}
                      </p>
                    )}
                    {!gatewayStatus?.configured && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        1. Envoyez {formatMoney(budgetBreakdown.dossierFeeAmountXof, 'XOF')} via Wave, Orange Money ou MTN, puis 2. saisissez votre numéro, le montant payé et votre preuve de paiement (capture d’écran ou référence) :
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Moyen utilisé
                        </label>
                        <select
                          value={feePaymentMethod}
                          onChange={(e) => setFeePaymentMethod(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          {Array.from(
                            new Set([
                              'Wave',
                              ...(currentCountry.paymentMethods || []),
                              'Virement bancaire',
                              'Carte bancaire',
                            ])
                          ).map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          Votre numéro de téléphone *
                        </label>
                        <input
                          type="tel"
                          required
                          value={feePayerPhone}
                          onChange={(e) => {
                            setFeePayerPhone(e.target.value);
                            if (feeFormErrors.payerPhone) {
                              setFeeFormErrors((p) => ({ ...p, payerPhone: undefined }));
                            }
                          }}
                          placeholder="Ex. +225 07 01 02 03 04"
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                        />
                        {feeFormErrors.payerPhone && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.payerPhone}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          Montant payé (FCFA) *
                        </label>
                        <NumericField
                          min={budgetBreakdown.dossierFeeAmountXof}
                          step={500}
                          value={feePaidAmountXof}
                          onValueChange={(v) => {
                            setFeePaidAmountXof(v);
                            if (feeFormErrors.paidAmount) {
                              setFeeFormErrors((p) => ({ ...p, paidAmount: undefined }));
                            }
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                        />
                        {feeFormErrors.paidAmount && (
                          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.paidAmount}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Votre nom (optionnel)
                        </label>
                        <input
                          type="text"
                          value={feePayerName}
                          onChange={(e) => {
                            setFeePayerName(e.target.value);
                            if (feeFormErrors.payerName) {
                              setFeeFormErrors((p) => ({ ...p, payerName: undefined }));
                            }
                          }}
                          placeholder="Ex. Kouadio Yao"
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        {feeFormErrors.payerName && (
                          <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {feeFormErrors.payerName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                        Preuve de paiement (capture d’écran OU référence) *
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Capture d’écran du reçu
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleProofFileChange(e.target.files?.[0] || null)}
                            className="w-full text-xs file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:font-semibold"
                          />
                          {feeProofBusy && (
                            <p className="text-[11px] text-slate-500">Préparation de la capture...</p>
                          )}
                          {feeProofImageDataUrl && (
                            <div className="flex items-center gap-2 pt-1">
                              <img
                                src={feeProofImageDataUrl}
                                alt="Capture de paiement"
                                className="w-12 h-12 rounded-lg object-cover border border-slate-300"
                              />
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold truncate max-w-[160px]">
                                {feeProofFileName || 'Capture prête'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleProofFileChange(null)}
                                className="text-[11px] text-rose-600 underline"
                              >
                                Retirer
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Ou référence de paiement
                          </label>
                          <input
                            type="text"
                            value={feeTxRef}
                            onChange={(e) => {
                              setFeeTxRef(e.target.value);
                              if (feeFormErrors.txRef) {
                                setFeeFormErrors((p) => ({ ...p, txRef: undefined }));
                              }
                            }}
                            placeholder="Ex. WAVE-CI-849201"
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                      </div>
                      {feeFormErrors.txRef && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {feeFormErrors.txRef}
                        </p>
                      )}
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={acceptedCgvForFee}
                        onChange={(e) => {
                          setAcceptedCgvForFee(e.target.checked);
                          if (feeFormErrors.cgv) {
                            setFeeFormErrors((p) => ({ ...p, cgv: undefined }));
                          }
                        }}
                        className="mt-0.5"
                      />
                      <span>
                        J’accepte les{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegalDoc?.('cgv_client')}
                          className="underline font-bold"
                        >
                          Conditions générales
                        </button>{' '}
                        et la{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegalDoc?.('politique_annulation')}
                          className="underline font-bold"
                        >
                          Politique d’annulation
                        </button>
                        .
                      </span>
                    </label>
                    {feeFormErrors.cgv && (
                      <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {feeFormErrors.cgv}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {gatewayStatus?.configured && (
                        <button
                          type="button"
                          disabled={!acceptedCgvForFee || onlineFeeCheckoutBusy || !canPayDossierFee}
                          onClick={() => void handleStartOnlineDossierFeeCheckout()}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>
                            {onlineFeeCheckoutBusy
                              ? 'Ouverture du paiement...'
                              : `Payer en ligne maintenant (${gatewayStatus.modeLabel})`}
                          </span>
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={!acceptedCgvForFee || declaringFee || !canPayDossierFee}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold disabled:opacity-50"
                      >
                        {declaringFee ? 'Enregistrement...' : 'Valider'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : undefined
          }
        />
      )}

      {activeFolder && subTab === 'agenda' && (
        <FolderMessagesPanel
          folderId={activeFolder.id}
          folderTitle={activeFolder.title}
          viewerRole="client"
          locale={locale}
        />
      )}

      {activeFolder && subTab === 'agenda' && showAdvancedLifecycle && (
        <>
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Wallet className="w-4 h-4" />
                  <span>Suivi budgétaire · Transparence Financière</span>
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Suivi Budgétaire en 7 Indicateurs ({budgetBreakdown.targetCur})
                </h2>
              </div>

              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  Plafond global :{' '}
                  <strong className="font-mono">
                    {formatMoney(activeFolder.totalBudget, activeFolder.currency)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Cible / jour :{' '}
                  <strong className="font-mono">
                    {formatMoney(activeFolder.dailyBudget, activeFolder.currency)}
                  </strong>
                </span>
                {!isFolderReadOnly && (
                  <button
                    type="button"
                    onClick={startBudgetEdit}
                    className="min-h-[44px] px-3 py-1 font-semibold text-[#0B192C] dark:text-amber-400 bg-slate-100 dark:bg-slate-800 rounded-lg"
                  >
                    Ajuster
                  </button>
                )}
              </div>
            </div>

            {!isFolderReadOnly && editingBudget && (
              <form
                onSubmit={(e) => void handleSaveBudgetEdit(e)}
                className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
              >
                {budgetEditErrors.general && (
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {budgetEditErrors.general}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Budget global (référence · {activeFolder.currency})
                    </label>
                    <NumericField
                      min={1}
                      value={Number(editTotal) || 0}
                      onValueChange={(v) => {
                        setEditTotal(String(v));
                        if (budgetEditErrors.totalBudget) {
                          setBudgetEditErrors((p) => ({ ...p, totalBudget: undefined, general: undefined }));
                        }
                      }}
                      className="w-full min-h-[44px] px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    {budgetEditErrors.totalBudget && (
                      <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        {budgetEditErrors.totalBudget}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Budget par jour (calculé auto · {activeFolder.currency})
                    </label>
                    <div className="w-full min-h-[44px] px-3 py-2.5 text-xs font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200">
                      {computeAutoDailyBudget(Number(editTotal) || 0, activeFolderDaysCount).toLocaleString('fr-FR')}{' '}
                      {activeFolder.currency}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Notes dossier</label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => {
                        setEditNotes(e.target.value);
                        if (budgetEditErrors.notes) {
                          setBudgetEditErrors((p) => ({ ...p, notes: undefined }));
                        }
                      }}
                      maxLength={950}
                      className="w-full min-h-[44px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    {budgetEditErrors.notes && (
                      <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        {budgetEditErrors.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 sm:pt-5">
                    <button
                      type="submit"
                      disabled={savingBudgetEdit}
                      className="min-h-[44px] px-4 py-1.5 text-xs font-semibold text-white bg-[#0B192C] rounded-lg disabled:opacity-50"
                    >
                      {savingBudgetEdit ? 'Enregistrement...' : 'Sauvegarder'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBudget(false)}
                      className="min-h-[44px] px-3 py-1.5 text-xs text-slate-500"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* RÈGLE 4 : AFFICHAGE DU PRIX GLOBAL — DEUX TOTAUX DISTINCTS */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#0B192C] text-white dark:bg-slate-950 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Transparence Financière Amaro · Deux Totaux Séparés
                  </span>
                  <h3 className="font-display text-base sm:text-lg font-bold text-white">
                    Structure de Règlement du Dossier de Voyage
                  </h3>
                </div>
                <span className="text-xs text-slate-400 font-mono">
                  Règle stricte : Le client voit les deux totaux avant de valider
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. À PAYER EN LIGNE */}
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      À PAYER EN LIGNE
                    </span>
                    <strong className="font-mono text-xl sm:text-2xl font-bold text-white">
                      {formatMoney(globalJourneyPaymentTotals.payNowTotal, globalJourneyPaymentTotals.targetCur)}
                    </strong>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Transport + Hébergement + {CLIENT_TAXES_AND_FEES_LABEL} (réglés une seule fois par dossier).
                  </p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-700/60 text-xs font-mono text-slate-300">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">Hôtels / Hébergements :</span>
                      <span>{formatMoney(globalJourneyPaymentTotals.hotelTotal, globalJourneyPaymentTotals.targetCur)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">Transports :</span>
                      <span>{formatMoney(globalJourneyPaymentTotals.transportTotal, globalJourneyPaymentTotals.targetCur)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="font-sans text-slate-400">{CLIENT_TAXES_AND_FEES_LABEL} :</span>
                      <span className="shrink-0">
                        {globalJourneyPaymentTotals.dossierFeeAlreadyValidated
                          ? '0 (déjà validés)'
                          : formatMoney(globalJourneyPaymentTotals.dossierFeeToPayNow, globalJourneyPaymentTotals.targetCur)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. À PAYER SUR PLACE */}
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      À PAYER SUR PLACE
                    </span>
                    <strong className="font-mono text-xl sm:text-2xl font-bold text-white">
                      {globalJourneyPaymentTotals.payOnSiteTotal > 0
                        ? formatMoney(globalJourneyPaymentTotals.payOnSiteTotal, globalJourneyPaymentTotals.targetCur)
                        : 'Selon consommations'}
                    </strong>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Restauration et visites sont réservées pour vous : vous réglez directement sur place.
                  </p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-700/60 text-xs font-mono text-slate-300">
                    {globalJourneyPaymentTotals.visitOnSiteTotal > 0 && (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-400">Visites &amp; guides (tarif convenu) :</span>
                        <span>{formatMoney(globalJourneyPaymentTotals.visitOnSiteTotal, globalJourneyPaymentTotals.targetCur)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">Restauration :</span>
                      <span className="font-sans text-xs text-slate-300">
                        Selon ce que vous consommez sur place
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">Visites &amp; Activités :</span>
                      <span className="font-sans text-xs text-slate-300">Selon tarif convenu avec le prestataire</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {budgetBreakdown.hasEstimationItems && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 rounded-xl text-xs text-amber-950 dark:text-amber-200">
                <strong>Estimation :</strong> ce dossier inclut au moins une offre « Prix à vérifier » ou « Tarif sur demande ». Le total affiché reste une estimation jusqu’à confirmation écrite du tarif exact.
              </div>
            )}

            {budgetBreakdown.overrun > 0 && (
              <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-800 dark:text-red-300 font-medium tabular-nums">
                Alerte dépassement budgétaire : le cumul engagé et estimé dépasse votre plafond global de{' '}
                <strong className="font-mono">
                  {formatMoney(budgetBreakdown.overrun, budgetBreakdown.targetCur)}
                </strong>
                . Aucune dépense estimée n’est débitée sans validation.
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 tabular-nums">
              {[
                {
                  label: '1. Estimées (agenda)',
                  val: budgetBreakdown.estimated,
                  sub: 'Non demandées',
                },
                {
                  label: '2. En attente',
                  val: budgetBreakdown.proposed,
                  sub: 'Attente prestataire',
                },
                {
                  label: '3. Acceptées',
                  val: budgetBreakdown.accepted,
                  sub: 'À régler',
                },
                {
                  label: '4. Confirmées',
                  val: budgetBreakdown.confirmed,
                  sub: 'Hors ligne',
                },
                {
                  label: '5. Payées',
                  val: budgetBreakdown.paid,
                  sub: 'Règlement vérifié',
                },
                {
                  label: '6. Remboursées',
                  val: budgetBreakdown.refunded,
                  sub: 'Restituées',
                },
                {
                  label: '7. Terrain (réel)',
                  val: budgetBreakdown.realRecordedExpenses,
                  sub: 'Dépenses sur place',
                },
                {
                  label: '8. Reste à payer',
                  val: budgetBreakdown.remainingToPay,
                  sub:
                    budgetBreakdown.dossierFeeDeducted > 0
                      ? 'Frais dossier déduits'
                      : 'Accepté + confirmé dû',
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl space-y-1"
                >
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                    {metric.label}
                  </span>
                  <span className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 block">
                    {formatMoney(metric.val, budgetBreakdown.targetCur)}
                  </span>
                  <span className="text-xs text-slate-400 block">{metric.sub}</span>
                </div>
              ))}
            </div>

            {budgetBreakdown.dossierFeeDeducted > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs font-mono text-emerald-900 dark:text-emerald-200">
                <span className="font-sans font-semibold">
                  Frais de dossier déduits du total final :
                </span>
                <strong>-{formatMoney(budgetBreakdown.dossierFeeDeducted, budgetBreakdown.targetCur)}</strong>
              </div>
            )}

            {/* 3 Real Catalogue Budget Scenarios (5.3) */}
            {realBudgetScenarios.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Repères budgétaires réels basés sur le catalogue {currentCountry.nameFr} ({activeFolder.primaryCityId}) :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {realBudgetScenarios.map((sc) => (
                    <div
                      key={sc.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-0.5"
                    >
                      <span className="font-bold text-slate-900 dark:text-slate-100 block">
                        {sc.label}
                      </span>
                      <span className="font-mono text-teal-700 dark:text-teal-400 font-bold block">
                        {formatMoney(sc.totalAmount, sc.currency)}
                        {budgetBreakdown.targetCur !== sc.currency
                          ? ` (≈ ${formatMoney(
                              convertValue(sc.totalAmount, sc.currency, budgetBreakdown.targetCur, rateInfo?.rates),
                              budgetBreakdown.targetCur
                            )})`
                          : ''}
                      </span>
                      <span className="text-xs text-slate-500 block truncate">{sc.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-gradient-to-r from-amber-50 to-amber-100/60 dark:from-amber-950/40 dark:to-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-2xl shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                    <Calendar className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                      Programme jour par jour
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Synchronisation automatique de vos étapes par jour, horaires et ville d'hébergement.
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 pl-10">
                  Règles harmonisées : max {countrySetting?.maxVisitsCityChangeDay ?? 1} visite un jour de changement de ville · max {countrySetting?.maxVisitsSameCityDay ?? 2} visites/jour sans changement de ville · temps libre préservé chaque jour.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTransportProvider && (
                  <div className="px-3.5 py-2 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-xl text-xs text-teal-900 dark:text-teal-300">
                    Transporteur principal du dossier : <strong>{activeTransportProvider.title}</strong>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const cityMap = Object.fromEntries(
                      currentCountry.cities.map((c) => [c.id, c.name])
                    );
                    const ics = buildTripIcsContent({
                      folderTitle: activeFolder.title,
                      countryName: currentCountry.nameFr,
                      items: folderItems,
                      reservations: folderReservations,
                      cityNameById: cityMap,
                    });
                    downloadIcsFile(`amaro-${activeFolder.title || activeFolder.id}.ics`, ics);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-teal-600 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Exporter mon agenda (.ics)</span>
                </button>
              </div>
            </div>

            {groupedDays.length === 0 ? (
              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
                <Calendar className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aucune étape planifiée dans ce dossier
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rendez-vous dans <strong>Explorer</strong> pour ajouter un hôtel, un site patrimonial ou un véhicule.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {groupedDays.map((day) => (
                  <div
                    key={day.date}
                    className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        Journée du {day.date}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Villes : <strong className="capitalize">{day.cities.join(' → ')}</strong> ·{' '}
                        {day.involvesCityChange
                          ? `Changement de ville (${day.siteVisitsCount}/${countrySetting?.maxVisitsCityChangeDay ?? 1} visite max)`
                          : `Même ville (${day.siteVisitsCount}/${countrySetting?.maxVisitsSameCityDay ?? 2} visites max · temps libre préservé)`}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {day.items.map((it) => {
                        const isEditingStep = editingStepId === it.id;
                        return (
                          <div
                            key={it.id}
                            className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 rounded-xl space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                    {it.startTime}–{it.endTime}
                                  </span>
                                  <span>·</span>
                                  <span>{t.categories[it.category]}</span>
                                  <span>·</span>
                                  <span className="capitalize flex items-center gap-0.5">
                                    <MapPin className="w-3 h-3" />
                                    {it.cityId}
                                  </span>
                                </div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {it.serviceTitle}
                                </h3>
                                {(() => {
                                  const selLines = parseSelectedOffersJson(it.selectedOffersJson);
                                  if (selLines.length === 0 && !it.checkOutDate && !it.pickupLocation) {
                                    return null;
                                  }
                                  return (
                                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
                                      {selLines.length > 0 && (
                                        <p>
                                          Offres sélectionnées :{' '}
                                          <strong>
                                            {selLines
                                              .map((l) => `${l.quantity}× ${l.offerName}`)
                                              .join(' · ')}
                                          </strong>
                                        </p>
                                      )}
                                      {it.checkOutDate && (
                                        <p>
                                          Séjour : du <span className="font-mono">{it.date}</span> au{' '}
                                          <span className="font-mono">{it.checkOutDate}</span>
                                        </p>
                                      )}
                                      {(it.pickupLocation || it.dropoffLocation) && (
                                        <p>
                                          Trajet : {it.pickupLocation || 'Non précisé'} →{' '}
                                          {it.dropoffLocation || 'Non précisé'}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })()}
                                {it.notes && (
                                  <p className="text-xs text-slate-600 dark:text-slate-400">
                                    Note : {it.notes}
                                  </p>
                                )}
                                <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                                  {it.estimatedCost > 0
                                    ? `Coût ${it.hasPriceToVerify ? 'estimé (à vérifier)' : 'estimé'} : ${formatMoney(it.estimatedCost, it.currency)}`
                                    : 'Tarif sur demande / à confirmer'}{' '}
                                  · Statut agenda : <strong>{it.stage}</strong>
                                </p>
                              </div>

                              {!isFolderReadOnly && (
                                <div className="flex items-center gap-1">
                                  {onUpdateJourneyItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isEditingStep) {
                                          setEditingStepId(null);
                                        } else {
                                          setEditingStepId(it.id);
                                          setStepEditDate(it.date);
                                          setStepEditTime(it.startTime);
                                          setStepEditNotes(it.notes || '');
                                        }
                                      }}
                                      aria-label="Modifier la date ou l'horaire de l'étape"
                                      className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0B192C] dark:hover:text-amber-400 rounded-lg"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span className="hidden sm:inline">
                                        {isEditingStep ? 'Fermer' : 'Décaler'}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteJourneyItem(it.id)}
                                    aria-label="Retirer de l'agenda"
                                    className="min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {!isFolderReadOnly && isEditingStep && onUpdateJourneyItem && (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  const dateCheck = validateDateWithinStayOrFuture({
                                    date: stepEditDate,
                                    stayStartDate: activeFolder?.startDate,
                                    stayEndDate: activeFolder?.endDate,
                                  });
                                  const timeCheck = validateTimeHhMm(stepEditTime, 'Nouvel horaire');
                                  const noteCheck = sanitizePlainText(stepEditNotes, {
                                    fieldLabel: 'Option / note',
                                    maxLength: 580,
                                    required: false,
                                  });
                                  const err = dateCheck.error || timeCheck.error || noteCheck.error;
                                  if (err) {
                                    setStepEditError(err);
                                    return;
                                  }
                                  setStepEditError('');
                                  setSavingStepEdit(true);
                                  try {
                                    await onUpdateJourneyItem(
                                      it,
                                      dateCheck.value || stepEditDate,
                                      timeCheck.value || stepEditTime,
                                      noteCheck.value || ''
                                    );
                                    setEditingStepId(null);
                                  } finally {
                                    setSavingStepEdit(false);
                                  }
                                }}
                                className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2"
                              >
                                {stepEditError && (
                                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                                    {stepEditError}
                                  </p>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                                  <div>
                                    <label className="block text-xs font-medium mb-1">
                                      Nouvelle date
                                    </label>
                                    <input
                                      type="date"
                                      min={activeFolder?.startDate || getTodayIso()}
                                      max={activeFolder?.endDate}
                                      value={stepEditDate}
                                      onChange={(e) => {
                                        const nextD = e.target.value;
                                        setStepEditDate(nextD);
                                        setStepEditError('');
                                        if (it.category !== 'accommodation') {
                                          const svcEdit = catalogue.find((c) => c.id === it.serviceId);
                                          const nextSlots = getAvailableTimeSlotsForDay({
                                            existingItems: occupiedFolderItems,
                                            excludeItemId: it.id,
                                            date: nextD,
                                            cityId: it.cityId,
                                            category: it.category,
                                            durationMinutes: it.durationMinutes,
                                            folderStartDate: activeFolder?.startDate,
                                            folderEndDate: activeFolder?.endDate,
                                            arrivalFlightTime: activeFolder?.arrivalFlightTime,
                                            returnFlightTime: activeFolder?.returnFlightTime,
                                            openingHours: svcEdit?.openingHours,
                                            serviceId: it.serviceId,
                                            serviceTitle: it.serviceTitle,
                                          });
                                          setStepEditTime(nextSlots[0]?.startTime || '');
                                        }
                                      }}
                                      required
                                      className="w-full min-h-[44px] px-2.5 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                    />
                                  </div>
                                  {it.category === 'accommodation' ? (
                                    <div className="text-xs text-slate-600 dark:text-slate-400 py-2">
                                      Check-in 14:00 (standard hôtelier)
                                    </div>
                                  ) : (() => {
                                    const svcEdit = catalogue.find((c) => c.id === it.serviceId);
                                    const stepSlots = getAvailableTimeSlotsForDay({
                                      existingItems: occupiedFolderItems,
                                      excludeItemId: it.id,
                                      date: stepEditDate || it.date,
                                      cityId: it.cityId,
                                      category: it.category,
                                      durationMinutes: it.durationMinutes,
                                      folderStartDate: activeFolder?.startDate,
                                      folderEndDate: activeFolder?.endDate,
                                      arrivalFlightTime: activeFolder?.arrivalFlightTime,
                                      returnFlightTime: activeFolder?.returnFlightTime,
                                      openingHours: svcEdit?.openingHours,
                                      serviceId: it.serviceId,
                                      serviceTitle: it.serviceTitle,
                                    });
                                    return (
                                      <div>
                                        <label className="block text-xs font-medium mb-1">
                                          Créneau disponible ({stepSlots.length})
                                        </label>
                                        {stepSlots.length > 0 ? (
                                          <select
                                            value={
                                              stepSlots.some((s) => s.startTime === stepEditTime)
                                                ? stepEditTime
                                                : stepSlots[0].startTime
                                            }
                                            onChange={(e) => {
                                              setStepEditTime(e.target.value);
                                              setStepEditError('');
                                            }}
                                            required
                                            className="w-full min-h-[44px] px-2.5 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                          >
                                            {stepSlots.map((slot) => (
                                              <option key={slot.startTime} value={slot.startTime}>
                                                {slot.label}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <p className="text-xs text-rose-600 dark:text-rose-400 py-2">
                                            Aucun créneau libre ce jour.
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })()}
                                  <div>
                                    <label className="block text-xs font-medium mb-1">
                                      Option / note
                                    </label>
                                    <input
                                      type="text"
                                      value={stepEditNotes}
                                      onChange={(e) => {
                                        setStepEditNotes(e.target.value);
                                        setStepEditError('');
                                      }}
                                      maxLength={580}
                                      className="w-full min-h-[44px] px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                    />
                                  </div>
                                  <button
                                    type="submit"
                                    disabled={
                                      savingStepEdit ||
                                      (it.category !== 'accommodation' &&
                                        !getAvailableTimeSlotsForDay({
                                          existingItems: occupiedFolderItems,
                                          excludeItemId: it.id,
                                          date: stepEditDate || it.date,
                                          cityId: it.cityId,
                                          category: it.category,
                                          durationMinutes: it.durationMinutes,
                                          folderStartDate: activeFolder?.startDate,
                                          folderEndDate: activeFolder?.endDate,
                                          arrivalFlightTime: activeFolder?.arrivalFlightTime,
                                          returnFlightTime: activeFolder?.returnFlightTime,
                                          openingHours: catalogue.find((c) => c.id === it.serviceId)?.openingHours,
                                          serviceId: it.serviceId,
                                          serviceTitle: it.serviceTitle,
                                        }).some((s) => s.startTime === stepEditTime))
                                    }
                                    className="min-h-[44px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-lg disabled:opacity-45"
                                  >
                                    {savingStepEdit ? 'Vérification...' : 'Revalider l’étape'}
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* =====================================================================
          SUB-TAB 2: CARNET DE VOYAGE ÉLECTRONIQUE & EXPORT PDF SOUVENIR
          (Strictement réservé aux dossiers payés ou terminés)
         ===================================================================== */}

      {activeFolder && subTab === 'journal' && (hasPaidBalance || isCompletedLocked) && (
        <div className="space-y-6 print-souvenir-sheet">
          {offlineSnapshot && (
            <section className="no-print p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-teal-700 dark:text-teal-400">
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>Carnet Hors-Ligne de Sécurité ({offlineSnapshot.countryName})</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Mémorisé localement pour un accès sans réseau le{' '}
                    <span className="font-mono">
                      {new Date(offlineSnapshot.savedAtIso).toLocaleString('fr-FR')}
                    </span>
                    .
                  </p>
                </div>
                {onClearOfflineSnapshot && (
                  <button
                    type="button"
                    onClick={onClearOfflineSnapshot}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Effacer le cache hors-ligne de cet appareil
                  </button>
                )}
              </div>

              {offlineSnapshot.emergencyNumbers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Numéros d’urgence accessibles hors-ligne
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {offlineSnapshot.emergencyNumbers.map((em, idx) => (
                      <a
                        key={`${em.serviceFr}-${idx}`}
                        href={`tel:${em.number.replace(/\s+/g, '')}`}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs hover:border-teal-500 transition-colors"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {em.serviceFr}
                        </span>
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1 shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                          {em.number}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {offlineSnapshot.confirmedReservations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Références et reçus disponibles hors-ligne ({offlineSnapshot.confirmedReservations.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {offlineSnapshot.confirmedReservations.map((res) => (
                      <div
                        key={res.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-0.5"
                      >
                        <p className="font-bold text-slate-900 dark:text-slate-100">
                          {res.serviceTitle}
                        </p>
                        <p className="font-mono text-slate-600 dark:text-slate-400">
                          {res.scheduledDate} · {res.scheduledTime} · {formatMoney(res.totalAmount, res.currency)}
                        </p>
                        <p className="font-mono text-teal-700 dark:text-teal-400">
                          Statut : {res.status} / Paiement : {res.paymentStatus}
                          {(res.onlinePaymentRef || res.clientTxRef)
                            ? ` · Réf ${res.onlinePaymentRef || res.clientTxRef}`
                            : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Souvenir Print Header (Visible on screen & formatted cleanly on PDF export) */}
          <section className="p-6 sm:p-8 bg-[#0B192C] text-white rounded-2xl border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                  AMARO.VOYAGE · Carnet de Voyage Électronique &amp; Mémoire de Séjour
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold">
                  {activeFolder.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 font-mono">
                  Séjour du {activeFolder.startDate} au {activeFolder.endDate} ·{' '}
                  {activeFolder.travelersCount} voyageur(s) · Statut :{' '}
                  {FOLDER_STATUS_LABELS[activeFolder.status]}
                </p>
              </div>

              <div className="text-right tabular-nums">
                <span className="text-xs text-slate-300 block">Progression du voyage</span>
                <strong className="font-mono text-2xl sm:text-3xl font-bold text-amber-400">
                  {logbookSummary.progressPct} %
                </strong>
                <span className="text-xs text-slate-400 block">
                  {logbookSummary.completedCount} / {logbookSummary.totalCount} étapes vécues
                </span>
              </div>
            </div>

            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-400 transition-all duration-300"
                style={{ width: `${logbookSummary.progressPct}%` }}
              />
            </div>

            {activeFolder.preferencesNotes && (
              <p className="text-xs text-slate-300 italic">
                Fil conducteur du séjour : « {activeFolder.preferencesNotes} »
              </p>
            )}
          </section>

          {/* Steps & Souvenirs Checklist */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Étapes effectuées, souvenirs personnels &amp; contacts utiles
              </h3>
            </div>

            {logbookSummary.allRows.length === 0 ? (
              <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500">
                Votre carnet se remplit automatiquement avec les étapes de votre itinéraire, ou via le formulaire ci-dessous pour vos découvertes spontanées en {currentCountry.nameFr}.
              </div>
            ) : (
              <div className="space-y-3">
                {logbookSummary.allRows.map((row) => {
                  const isEditing = editingEntryKey === row.key;
                  return (
                    <article
                      key={row.key}
                      className="print-avoid-break p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            disabled={savingJournal}
                            onClick={async () => {
                              setSavingJournal(true);
                              try {
                                await onSaveJournalEntry(row.entryId, {
                                  linkedItemId: row.linkedItemId || undefined,
                                  stepTitle: row.stepTitle,
                                  cityId: row.cityId,
                                  date: row.date,
                                  completed: !row.completed,
                                  personalNote: row.personalNote,
                                  photoUrl: row.photoUrl,
                                  providerContactNote: row.providerContactNote,
                                });
                              } finally {
                                setSavingJournal(false);
                              }
                            }}
                            aria-label={
                              row.completed
                                ? 'Marquer comme non effectuée'
                                : 'Marquer cette étape comme effectuée'
                            }
                            className={`min-h-[44px] min-w-[36px] mt-0.5 rounded-xl border flex items-center justify-center transition-colors ${
                              row.completed
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                              <span>{row.date}</span>
                              <span>·</span>
                              <span>{row.timeLabel}</span>
                              <span>·</span>
                              <span className="capitalize font-sans font-medium text-teal-700 dark:text-teal-400">
                                {row.cityId}
                              </span>
                              {row.completed && (
                                <span className="font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                                  ✓ Étape vécue
                                </span>
                              )}
                            </div>
                            <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                              {row.stepTitle}
                            </h4>
                          </div>
                        </div>

                        <div className="no-print flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingEntryKey(null);
                              } else {
                                setEditingEntryKey(row.key);
                                setDraftNote(row.personalNote);
                                setDraftPhotoUrl(row.photoUrl);
                                setDraftProviderContact(row.providerContactNote);
                              }
                            }}
                            className="min-h-[44px] px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg"
                          >
                            {isEditing ? 'Fermer' : 'Annoter / Souvenir'}
                          </button>
                          {!row.isLinkedToItem && (
                            <button
                              type="button"
                              onClick={() => void onDeleteJournalEntry(row.entryId)}
                              aria-label="Supprimer cette note libre"
                              className="min-h-[44px] px-2 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {row.personalNote && !isEditing && (
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed pl-12">
                          <strong>Souvenir &amp; ressenti :</strong> {row.personalNote}
                        </p>
                      )}

                      {row.providerContactNote && !isEditing && (
                        <p className="text-xs text-slate-500 font-mono pl-12">
                          Mémo contact sur place : {row.providerContactNote}
                        </p>
                      )}

                      {row.photoUrl && !isEditing && (
                        <div className="pl-12 pt-1">
                          <img
                            src={row.photoUrl}
                            alt={row.stepTitle}
                            className="max-h-48 rounded-xl object-cover border border-slate-200 dark:border-slate-800"
                          />
                        </div>
                      )}

                      {isEditing && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingJournal(true);
                            try {
                              await onSaveJournalEntry(row.entryId, {
                                linkedItemId: row.linkedItemId || undefined,
                                stepTitle: row.stepTitle,
                                cityId: row.cityId,
                                date: row.date,
                                completed: row.completed,
                                personalNote: draftNote.trim(),
                                photoUrl: draftPhotoUrl.trim(),
                                providerContactNote: draftProviderContact.trim(),
                              });
                              setEditingEntryKey(null);
                            } finally {
                              setSavingJournal(false);
                            }
                          }}
                          className="no-print pl-0 sm:pl-12 pt-2 space-y-3"
                        >
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              Notes personnelles &amp; souvenirs de visite
                            </label>
                            <textarea
                              rows={3}
                              value={draftNote}
                              onChange={(e) => setDraftNote(e.target.value)}
                              maxLength={2400}
                              placeholder="Impressions, rencontres, conseils à retenir..."
                              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">
                                Lien photo souvenir (URL https optionnelle)
                              </label>
                              <input
                                type="url"
                                value={draftPhotoUrl}
                                onChange={(e) => setDraftPhotoUrl(e.target.value)}
                                maxLength={580}
                                placeholder="https://..."
                                className="w-full min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">
                                Contact guide / accueil sur place (mémo privé)
                              </label>
                              <input
                                type="text"
                                value={draftProviderContact}
                                onChange={(e) => setDraftProviderContact(e.target.value)}
                                maxLength={380}
                                placeholder="Nom du guide, horaire convenu..."
                                className="w-full min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                              />
                            </div>
                          </div>
                          <button
                            type="submit"
                            disabled={savingJournal}
                            className="min-h-[44px] px-4 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-xl"
                          >
                            {savingJournal ? 'Synchronisation...' : 'Enregistrer dans mon carnet'}
                          </button>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Add Spontaneous Souvenir Milestone (Hidden on PDF Print) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const titleCheck = sanitizePlainText(customStepTitle, {
                fieldLabel: 'Titre du souvenir',
                minLength: 2,
                maxLength: 170,
                required: true,
                example: 'Ex. : Coucher de soleil à Assinie',
              });
              const noteCheck = sanitizePlainText(customPersonalNote, {
                fieldLabel: 'Récit souvenir',
                maxLength: 2400,
                required: false,
              });
              const contactCheck = sanitizePlainText(customContactNote, {
                fieldLabel: 'Contact local',
                maxLength: 380,
                required: false,
              });
              const nextErrs: typeof customJournalErrors = {};
              if (!titleCheck.valid) nextErrs.title = titleCheck.error;
              if (!noteCheck.valid) nextErrs.note = noteCheck.error;
              if (!customDate) nextErrs.date = 'Choisissez une date valide.';
              if (Object.keys(nextErrs).length > 0) {
                setCustomJournalErrors(nextErrs);
                return;
              }
              setCustomJournalErrors({});
              setSavingJournal(true);
              try {
                await onSaveJournalEntry(null, {
                  stepTitle: titleCheck.value || customStepTitle.trim(),
                  cityId: customCityId,
                  date: customDate,
                  completed: true,
                  personalNote: noteCheck.value || '',
                  photoUrl: customPhotoUrl.trim(),
                  providerContactNote: contactCheck.value || '',
                });
                setCustomStepTitle('');
                setCustomPersonalNote('');
                setCustomPhotoUrl('');
                setCustomContactNote('');
              } finally {
                setSavingJournal(false);
              }
            }}
            className="no-print p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Ajouter un moment fort ou souvenir spontané au carnet
              </h3>
            </div>
            {(customJournalErrors.title || customJournalErrors.date || customJournalErrors.note) && (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                {customJournalErrors.title || customJournalErrors.date || customJournalErrors.note}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={customStepTitle}
                onChange={(e) => setCustomStepTitle(e.target.value)}
                required
                maxLength={170}
                placeholder="Ex: Coucher de soleil à Assinie"
                className="sm:col-span-1 min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              <select
                value={customCityId}
                onChange={(e) => setCustomCityId(e.target.value)}
                className="min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              >
                {currentCountry.cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                required
                className="min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <textarea
              rows={2}
              value={customPersonalNote}
              onChange={(e) => setCustomPersonalNote(e.target.value)}
              maxLength={2400}
              placeholder="Racontez ce souvenir pour votre carnet PDF..."
              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="url"
                value={customPhotoUrl}
                onChange={(e) => setCustomPhotoUrl(e.target.value)}
                maxLength={580}
                placeholder="URL photo souvenir (optionnel)"
                className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
              <input
                type="text"
                value={customContactNote}
                onChange={(e) => setCustomContactNote(e.target.value)}
                maxLength={380}
                placeholder="Contact local / artisan rencontré (optionnel)"
                className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={savingJournal}
              className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
            >
              Ajouter à mon Carnet de Voyage
            </button>
          </form>

          {/* 4 Modifiable Post-Stay Reflection Questions (9.4) */}
          <section className="no-print p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Questions de bilan personnel (facultatives, cliquez pour pré-remplir une note libre)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LOGBOOK_REFLECTION_QUESTIONS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCustomStepTitle(q.question);
                    setCustomDate(activeFolder.endDate);
                  }}
                  className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  « {q.question} »
                </button>
              ))}
            </div>
          </section>
          {/* Export PDF + Partager mon carnet (partage réservé au carnet terminé) */}
          <section className="no-print p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {isCarnetFinished
                    ? 'Partager mon carnet avec d’autres voyageurs (anonymisé)'
                    : 'Télécharger votre carnet de voyage (PDF)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isCarnetFinished
                    ? 'Vos coordonnées (téléphone, e-mail, références de paiement) sont retirées automatiquement avant vérification par l’équipe AMARO.'
                    : 'Le partage public de votre carnet sera disponible une fois votre séjour terminé.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const cityMap = Object.fromEntries(
                      currentCountry.cities.map((c) => [c.id, c.name])
                    );
                    const ics = buildTripIcsContent({
                      folderTitle: activeFolder.title,
                      countryName: currentCountry.nameFr,
                      items: folderItems,
                      reservations: folderReservations,
                      cityNameById: cityMap,
                    });
                    downloadIcsFile(`amaro-${activeFolder.title || activeFolder.id}.ics`, ics);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                >
                  <Download className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Agenda (.ics)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-700 text-white"
                >
                  <Printer className="w-4 h-4" />
                  <span>Télécharger mon carnet (PDF)</span>
                </button>
              </div>
            </div>

            {isCarnetFinished && onSharePublicCarnet && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!publicShareConsent || !publicShareContent.trim()) return;
                  setSharingPublic(true);
                  try {
                    const created = await onSharePublicCarnet({
                      folderId: activeFolder.id,
                      title: publicShareTitle.trim() || `Carnet de séjour — ${activeFolder.primaryCityId}`,
                      content: publicShareContent.trim(),
                      cityId: activeFolder.primaryCityId,
                    });
                    if (created) {
                      setPublicShareTitle('');
                      setPublicShareContent('');
                      setPublicShareConsent(false);
                    }
                  } finally {
                    setSharingPublic(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  value={publicShareTitle}
                  onChange={(e) => setPublicShareTitle(e.target.value)}
                  maxLength={140}
                  placeholder={`Titre du récit (ex. : Mes 4 jours à ${activeFolder.primaryCityId})`}
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
                <textarea
                  rows={3}
                  value={publicShareContent}
                  onChange={(e) => setPublicShareContent(e.target.value)}
                  required
                  maxLength={2000}
                  placeholder="Partagez vos coups de cœur, conseils pratiques et étapes marquantes..."
                  className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
                {publicShareContent.trim().length > 0 && (() => {
                  const preview = stripPiiForPublicCarnet(publicShareContent, activeFolder.title);
                  return (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <p className="font-semibold text-teal-800 dark:text-teal-300">
                        Aperçu public anonymisé (signé « {preview.anonymizedAuthorName} ») :
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{preview.sanitizedText}</p>
                    </div>
                  );
                })()}
                <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicShareConsent}
                    onChange={(e) => setPublicShareConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    J’accepte de publier ce carnet anonymisé pour inspirer les voyageurs (retirable à tout moment en un clic).
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={!publicShareConsent || !publicShareContent.trim() || sharingPublic}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 disabled:opacity-45 rounded-xl"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{sharingPublic ? 'Envoi...' : 'Partager mon carnet'}</span>
                </button>
              </form>
            )}

            {publicCommunityPosts.filter((p) => p.sourceFolderId === activeFolder.id && !p.revoked).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Vos partages publics liés à ce dossier :
                </p>
                {publicCommunityPosts
                  .filter((p) => p.sourceFolderId === activeFolder.id && !p.revoked)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="block text-slate-900 dark:text-white">{p.title}</strong>
                        <span className="text-slate-500">
                          Statut :{' '}
                          <strong>
                            {p.moderationStatus === 'approved'
                              ? 'Publié'
                              : p.moderationStatus === 'rejected'
                              ? 'Refusé'
                              : 'En attente de validation'}
                          </strong>
                        </span>
                      </div>
                      {onRevokePublicCarnet && (
                        <button
                          type="button"
                          onClick={() => void onRevokePublicCarnet(p.id)}
                          className="min-h-[40px] px-3 py-1 font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 rounded-lg"
                        >
                          Retirer du fil public
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {publicCommunityPosts.filter((p) => p.moderationStatus === 'approved' && !p.revoked).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Carnets partagés par la communauté :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {publicCommunityPosts
                    .filter((p) => p.moderationStatus === 'approved' && !p.revoked)
                    .slice(0, 4)
                    .map((p) => (
                      <article
                        key={p.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                      >
                        <strong className="block text-slate-900 dark:text-white">{p.title}</strong>
                        <p className="text-slate-500 capitalize">
                          Par {p.authorName} · {p.cityId}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300 line-clamp-3">
                          {p.content}
                        </p>
                      </article>
                    ))}
                </div>
              </div>
            )}
          </section>

          {(() => {
            const todayIso = new Date().toISOString().slice(0, 10);
            const completedRes = folderReservations.filter((r) => {
              const isConfirmedPaid = r.status === 'confirmed' && r.paymentStatus === 'succeeded';
              const isEnded =
                isCompletedLocked ||
                (Boolean(activeFolder.endDate) && activeFolder.endDate < todayIso) ||
                r.scheduledDate < todayIso;
              return isConfirmedPaid && isEnded;
            });
            if (completedRes.length === 0) return null;
            return (
              <section className="no-print p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Vos avis « Séjour vérifié » après votre voyage</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Seuls les voyageurs ayant réellement effectué et réglé leur prestation peuvent publier un avis vérifié.
                </p>
                <div className="space-y-3">
                  {completedRes.map((res) => {
                    const existing = travelerReviews.find((rv) => rv.reservationId === res.id);
                    if (existing) {
                      return (
                        <div
                          key={res.id}
                          className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-slate-950 border border-emerald-200/70 dark:border-slate-800 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-slate-900 dark:text-white">
                              {res.serviceTitle} · {existing.rating}/5 · Séjour vérifié
                            </strong>
                            <span className="text-slate-600 dark:text-slate-400">
                              {existing.moderationStatus === 'approved'
                                ? 'Publié'
                                : existing.moderationStatus === 'rejected'
                                ? 'Non retenu'
                                : 'En attente de modération'}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">« {existing.comment} »</p>
                          {existing.providerReply && (
                            <div className="pl-2.5 border-l-2 border-amber-500 text-slate-700 dark:text-slate-300">
                              <p className="font-semibold text-amber-800 dark:text-amber-300">
                                Réponse {existing.providerReplyAuthorName || 'du prestataire'} :
                              </p>
                              <p>{existing.providerReply}</p>
                            </div>
                          )}
                        </div>
                      );
                    }
                    if (!onSubmitTravelerReview) return null;
                    return (
                      <div
                        key={res.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2"
                      >
                        <strong className="block text-slate-900 dark:text-white">
                          {res.serviceTitle} ({res.scheduledDate})
                        </strong>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={journalReviewRatingByRes[res.id] || 5}
                            onChange={(e) =>
                              setJournalReviewRatingByRes((p) => ({
                                ...p,
                                [res.id]: Number(e.target.value),
                              }))
                            }
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n}/5
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={journalReviewTextByRes[res.id] || ''}
                            onChange={(e) =>
                              setJournalReviewTextByRes((p) => ({
                                ...p,
                                [res.id]: e.target.value,
                              }))
                            }
                            placeholder="Partagez votre expérience réelle..."
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={submittingJournalReviewId === res.id}
                          onClick={async () => {
                            const txt = (journalReviewTextByRes[res.id] || '').trim();
                            if (txt.length < 4) return;
                            setSubmittingJournalReviewId(res.id);
                            try {
                              await onSubmitTravelerReview({
                                reservation: res,
                                rating: journalReviewRatingByRes[res.id] || 5,
                                comment: txt,
                              });
                              setJournalReviewTextByRes((p) => ({ ...p, [res.id]: '' }));
                            } finally {
                              setSubmittingJournalReviewId(null);
                            }
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B192C] text-white font-semibold disabled:opacity-50"
                        >
                          {submittingJournalReviewId === res.id
                            ? 'Envoi...'
                            : 'Publier mon avis vérifié'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}
          <ContactAmaroBlock
            countrySetting={countrySetting}
            folderId={activeFolder.id}
            folderTitle={activeFolder.title}
            countryName={currentCountry.nameFr}
            className="no-print"
          />
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: SUIVRE MES RÉSERVATIONS, REÇUS ÉLECTRONIQUES & MES NOTIFICATIONS
         ===================================================================== */}
      {activeFolder && subTab === 'reservations' && !isCompletedLocked && (
        <div className="space-y-4">
          <JourneyReservationsPanel
            activeFolderExists={Boolean(activeFolder)}
            activeFolderStatus={activeFolder.status}
            activeFolderStartDate={activeFolder.startDate}
            activeFolderEndDate={activeFolder.endDate}
            activeFolderArrivalTime={activeFolder.arrivalFlightTime}
            activeFolderReturnTime={activeFolder.returnFlightTime}
            folderItems={folderItems}
          folderReservations={folderReservations}
          dossierGlobalConfirmation={dossierGlobalConfirmation}
          catalogue={catalogue}
          providerOffers={providerOffers}
          countrySetting={countrySetting}
          activeTransportProvider={activeTransportProvider}
          identityByReservation={identityByReservation}
          notifications={notifications}
          userSavedPrefs={userSavedPrefs}
          serverChannelDiag={serverChannelDiag}
          recentChannelDispatches={recentChannelDispatches}
          loadingChannelDispatches={loadingChannelDispatches}
          loadingReceiptId={loadingReceiptId}
          travelerReviews={travelerReviews}
          gatewayStatus={gatewayStatus}
          onStartOnlineReservationCheckout={handleStartOnlineReservationCheckout}
          onlineCheckoutBusyId={onlineCheckoutBusyId}
          onRefreshChannelDispatches={loadMyChannelDispatches}
          onToggleNotificationChannel={onToggleNotificationChannel}
          onToggleMuteNonEssential={onToggleMuteNonEssential}
          onMarkNotificationRead={onMarkNotificationRead}
          onMarkAllNotificationsRead={onMarkAllNotificationsRead}
          onClientValidateReservation={onClientValidateReservation}
          onClientInitiatePayment={onClientInitiatePayment}
          onClientCancelReservation={onClientCancelReservation}
          onRequestAlternativeItem={onRequestAlternativeItem}
          onClientUpdateReservationOffers={onClientUpdateReservationOffers}
          onRequestReservationModification={onRequestReservationModification}
          onClientUpdateTransportDetails={onClientUpdateTransportDetails}
          onSubmitTravelerReview={onSubmitTravelerReview}
          onSendProviderThankYou={onSendProviderThankYou}
          onOpenElectronicReceipt={handleOpenElectronicReceipt}
          onOpenIdentityModal={(res) => setIdentityModalRes(res)}
          onOpenNewFolderForm={() => {
            setShowNewFolderForm(true);
            setTimeout(() => {
              document
                .getElementById('create-new-folder-form')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          }}
          onAbandonFolder={() => {
            if (activeFolder) {
              void onUpdateFolderStatus(activeFolder.id, 'cancelled_by_client');
            }
          }}
          onFetchSmartAlternatives={handleFetchSmartAlternatives}
          altDrawerRes={altDrawerRes}
          setAltDrawerRes={setAltDrawerRes}
          broadenAltSearch={broadenAltSearch}
          loadingAlts={loadingAlts}
          serverAlternatives={serverAlternatives}
          altEmptyReason={altEmptyReason}
          recalcPreview={recalcPreview}
          setRecalcPreview={(val) => setRecalcPreview(val)}
          onPreviewRecalculation={handlePreviewRecalculation}
          onApplyRecalculationAlternative={async () => {
            if (!recalcPreview) return;
            if (activeFolder) {
              await authorizedFetch(
                `/api/amaro/folders/${encodeURIComponent(activeFolder.id)}/recalculate`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    confirmApply: true,
                    replacedServiceId: recalcPreview.forReservation.serviceId,
                    replacementServiceId: recalcPreview.candidate.id,
                    scheduledDate: recalcPreview.forReservation.scheduledDate,
                    scheduledTime: recalcPreview.forReservation.scheduledTime,
                    participants: recalcPreview.forReservation.participants,
                  }),
                }
              ).catch(() => {});
            }
            await onRequestAlternativeItem(
              recalcPreview.candidate,
              recalcPreview.forReservation.scheduledDate,
              recalcPreview.forReservation.scheduledTime,
              recalcPreview.forReservation.participants
            );
            setAltDrawerRes(null);
            setRecalcPreview(null);
          }}
          formatMoney={formatMoney}
          isPriceOnRequestSnapshot={isPriceOnRequestSnapshot}
          onRequestInterpreterChange={
            onRequestConciergeInterpreter
              ? (reservation, reason) =>
                  onRequestConciergeInterpreter({
                    requestType: 'interpreter_change',
                    date: reservation.scheduledDate,
                    cityId: reservation.cityId,
                    reservationId: reservation.id,
                    reason,
                  })
              : undefined
          }
          onNotify={onNotify}
        />
        <FolderMessagesPanel
          folderId={activeFolder.id}
          folderTitle={activeFolder.title}
          viewerRole="client"
          locale={locale}
        />
        <ContactAmaroBlock
          countrySetting={countrySetting}
          folderId={activeFolder.id}
          folderTitle={activeFolder.title}
          countryName={currentCountry.nameFr}
        />
        </div>
      )}

      {/* Printable Official Electronic Receipt Modal (Partie 17) */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5 print-souvenir-sheet">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  AMARO.VOYAGE · Reçu Électronique Officiel Vérifié
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeReceipt.receiptNumber}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  Code de contrôle serveur : {activeReceipt.verificationCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="no-print min-h-[44px] min-w-[38px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-500 block">Prestation confirmée</span>
                <strong className="text-slate-900 dark:text-slate-100 block">
                  {activeReceipt.serviceTitle}
                </strong>
                <span className="capitalize text-slate-600 dark:text-slate-400 block">
                  Localité : {activeReceipt.cityId} · {activeReceipt.participants} participant(s)
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 font-mono">
                <span className="font-sans text-slate-500 block">Créneau &amp; Dossier</span>
                <strong className="text-slate-900 dark:text-slate-100 block">
                  {activeReceipt.scheduledDate} à {activeReceipt.scheduledTime}
                </strong>
                <span className="text-slate-600 dark:text-slate-400 block">
                  Réservation : {activeReceipt.reservationId}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-400">
                  Montant prestataire
                </span>
                <span>{formatMoney(activeReceipt.providerPrice, activeReceipt.currency)}</span>
              </div>
              {activeReceipt.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600 dark:text-slate-400">Taxes</span>
                  <span>{formatMoney(activeReceipt.taxAmount, activeReceipt.currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                <span className="font-sans">Total payé et confirmé</span>
                <span>
                  {formatMoney(
                    activeReceipt.providerPrice + activeReceipt.taxAmount,
                    activeReceipt.currency
                  )}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {activeReceipt.conditionsSummary} · Émis le {activeReceipt.issuedAt}.
            </p>

            <div className="no-print flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-xl"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer / PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {budgetOverrunModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-300">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold">
                  Plafond budgétaire dépassé
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {budgetOverrunModal.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBudgetOverrunModal(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetRes = budgetOverrunModal.res;
                  setBudgetOverrunModal(null);
                  void handleStartOnlineReservationCheckout(targetRes, true);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
              >
                Confirmer le dépassement et payer
              </button>
            </div>
          </div>
        </div>
      )}

      {identityModalRes && (
        <IdentityVerificationModal
          reservation={identityModalRes}
          viewerRole="traveler"
          initialMetadata={identityByReservation[identityModalRes.id] || null}
          onClose={() => setIdentityModalRes(null)}
          onNotify={(msg) => {
            if (onNotify) onNotify(msg);
          }}
        />
      )}

      {deleteFolderConfirmOpen && activeFolder && onDeleteFolder && (() => {
        const hasProtectedPayments =
          folderReservations.some(
            (r) =>
              r.paymentStatus === 'initiated' ||
              r.paymentStatus === 'succeeded' ||
              r.paymentStatus === 'refunded'
          ) || activeFolder.dossierFeeStatus === 'in_verification';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-folder-modal-title"
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          >
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Suppression du dossier de voyage
                  </p>
                  <h3
                    id="delete-folder-modal-title"
                    className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
                  >
                    Supprimer « {activeFolder.title} » ?
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={deletingFolder}
                  onClick={() => setDeleteFolderConfirmOpen(false)}
                  aria-label="Fermer la fenêtre de suppression"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                <p>
                  <strong>Contenu qui sera effacé :</strong>
                </p>
                <p>
                  • Ce dossier de voyage ({activeFolder.startDate} → {activeFolder.endDate})
                </p>
                <p>• {folderItems.length} étape(s) d’agenda et notes de carnet</p>
                <p>
                  • <strong>{folderReservations.length}</strong> donnée(s) de réservation liée(s) et pièces d’identité associées
                </p>
              </div>

              {hasProtectedPayments ? (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
                  <p className="font-bold">
                    Protection financière activée — Suppression impossible en l’état
                  </p>
                  <p>
                    Ce dossier contient au moins une réservation avec un paiement payé, remboursé ou en cours de vérification (ou des frais de dossier en attente de validation). Pour protéger l’intégrité comptable et vos justificatifs, veuillez d’abord annuler/résoudre ces paiements ou contacter l’assistance.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Toutes vos données de réservation associées seront supprimées et les créneaux prestataires seront automatiquement libérés. Vous pourrez ensuite créer un nouveau dossier de voyage immédiatement.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deletingFolder}
                  onClick={() => setDeleteFolderConfirmOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={deletingFolder || hasProtectedPayments}
                  data-testid="confirm-delete-journey-folder-btn"
                  onClick={async () => {
                    setDeletingFolder(true);
                    try {
                      const result = await onDeleteFolder(activeFolder.id);
                      if (result) {
                        setDeleteFolderConfirmOpen(false);
                        setDeletedFolderFeedback({
                          title: result.deletedFolderTitle,
                          reservationsCount: result.deletedReservationsCount,
                        });
                        setShowNewFolderForm(true);
                      }
                    } finally {
                      setDeletingFolder(false);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {deletingFolder
                      ? 'Suppression en cours...'
                      : 'Confirmer la suppression définitive'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

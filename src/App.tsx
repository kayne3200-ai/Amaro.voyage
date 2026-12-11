import React, { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
  OperationType,
  reportFirestoreListenerError,
  verifyFirestoreConnectivity,
} from './lib/firebase';
import { authorizedFetch } from './lib/apiClient';
import {
  computeAutoDailyBudget,
  computeStayInclusiveDays,
  getDefaultStayDates,
} from './lib/formValidation';
import { mergeOccupiedReservationsIntoItems } from './lib/scheduleSlotHelper';
import {
  PENDING_ASSISTANT_DRAFT_KEY,
  PENDING_ASSISTANT_PACK_KEY,
  getScopedPendingAssistantDraftKey,
  type AssistantDraftItinerary,
  type CatalogueItem,
  type CommunityCommentDoc,
  type CommunityPostDoc,
  type CulturalStoryDoc,
  type CurrencyCode,
  type DataOriginType,
  type EmergencyNumberEntry,
  type ExplorerLastAdditionFeedback,
  type FolderExpenseEntry,
  type FolderShareDoc,
  type IdentityVerificationDoc,
  type JournalEntryDoc,
  type JourneyFolderDoc,
  type JourneyIntentionDoc,
  type JourneyItemDoc,
  type LocaleCode,
  type NotificationDoc,
  type PartnerActivationLevel,
  type PartnerCommissionStatus,
  type PartnerProfileDoc,
  type PartnerReferralDoc,
  type PilotPartnerDoc,
  type PilotStockDoc,
  type PlatformContentDoc,
  type ProviderApplicationPhoto,
  type ProviderOfferDoc,
  type ProviderProfileDoc,
  type ProviderThankYouDoc,
  type ReservationDispatchChannel,
  type ReservationDoc,
  type ServiceCategory,
  type SystemSettingDoc,
  type TravelerReviewDoc,
  type UserSavedPreferencesDoc,
  type VerificationLevel,
} from './types/amaro';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  UN_193_COUNTRIES,
  getUNCountryByCode,
  isCountryOpen,
  type CountryOperationalState,
} from './data/unCountries';
import {
  DEFAULT_EMERGENCY_NUMBERS_BJ,
  DEFAULT_PLATFORM_CONTENT,
} from './data/amaroGovernanceDefaults';
import { getPilotZoneCountry } from './data/pilotConventioningData';
import { AmaroHeader, type AmaroTab } from './components/amaro/AmaroHeader';
import type { ExplorerBookingExtras } from './components/amaro/ExplorerView';
import type { LegalDocKey } from './components/amaro/LegalAndCharterModal';
import {
  GUEST_GUIDED_DRAFT_KEY,
  createDefaultGuestGuidedDraft,
  getGuestGuidedDraftKey,
  getGuidedMetaStorageKey,
  type GuestGuidedStayDraft,
} from './components/amaro/GuidedStayBuilder';
import { CoteDivoireHomeShowcase } from './components/amaro/CoteDivoireHomeShowcase';
import { ExplorerPageSkeleton } from './components/amaro/ExplorerSkeletons';
import { COTE_DIVOIRE_COUNTRY_DEF } from './data/coteDivoireCountryDef';
import { resolveItemEditorialImage } from './data/editorialMedia';
import { setLoadedCountriesRegistry } from './data/lightCountriesRegistry';
import { OfflineIndicator } from './components/amaro/PWAControls';
import {
  buildOfflineTravelSnapshot,
  clearOfflineTravelSnapshot,
  loadOfflineTravelSnapshot,
  saveOfflineTravelSnapshot,
  type OfflineTravelSnapshot,
} from './lib/offlineTravelVault';
import { GlobalServiceSearchModal } from './components/amaro/GlobalServiceSearchModal';
import type { PartnerRegistrationInput } from './components/amaro/AmaroPartnersView';

type AmaroRegistryModule = typeof import('./data/amaroRegistry');
let cachedRegistryPromise: Promise<AmaroRegistryModule> | null = null;
let cachedCiRegistryPromise: Promise<CatalogueItem[]> | null = null;

function loadAmaroRegistry(): Promise<AmaroRegistryModule> {
  if (!cachedRegistryPromise) {
    cachedRegistryPromise = import('./data/amaroRegistry').then((mod) => {
      setLoadedCountriesRegistry(mod.COUNTRIES_REGISTRY);
      return mod;
    });
  }
  return cachedRegistryPromise;
}

function loadCiRegistry(): Promise<CatalogueItem[]> {
  if (!cachedCiRegistryPromise) {
    cachedCiRegistryPromise = Promise.all([
      import('./data/coteDivoireRegistry'),
      import('./data/lot1CountriesCatalogueA'),
    ]).then(([ciMod, lot1Mod]) => [
      ...ciMod.COTE_DIVOIRE_PUBLIC_DIRECTORY,
      ...lot1Mod.LOT1_CATALOGUE_A.filter((item) => item.countryCode === 'CI'),
    ]);
  }
  return cachedCiRegistryPromise;
}

async function getCountriesForCode(countryCode: string) {
  if ((countryCode || 'CI').toUpperCase() === 'CI') {
    return [COTE_DIVOIRE_COUNTRY_DEF];
  }
  const mod = await loadAmaroRegistry();
  return mod.COUNTRIES_REGISTRY;
}

const ExplorerView = lazy(() =>
  import('./components/amaro/ExplorerView').then((m) => ({ default: m.ExplorerView }))
);
const JourneyHubView = lazy(() =>
  import('./components/amaro/JourneyHubView').then((m) => ({ default: m.JourneyHubView }))
);
const AssistantRescueView = lazy(() =>
  import('./components/amaro/AssistantRescueView').then((m) => ({
    default: m.AssistantRescueView,
  }))
);
const PromoteServicesView = lazy(() =>
  import('./components/amaro/PromoteServicesView').then((m) => ({
    default: m.PromoteServicesView,
  }))
);
const WorkspacesAdminView = lazy(() =>
  import('./components/amaro/WorkspacesAdminView').then((m) => ({
    default: m.WorkspacesAdminView,
  }))
);
const AuthModal = lazy(() =>
  import('./components/amaro/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const LegalAndCharterModal = lazy(() =>
  import('./components/amaro/LegalAndCharterModal').then((m) => ({
    default: m.LegalAndCharterModal,
  }))
);
const SharedFolderReadOnlyView = lazy(() =>
  import('./components/amaro/SharedFolderReadOnlyView').then((m) => ({
    default: m.SharedFolderReadOnlyView,
  }))
);

const LazyViewFallback = <ExplorerPageSkeleton />;

const BOOTSTRAPPED_ADMIN_EMAIL = 'kayne3200@gmail.com';
const REFERRAL_STORAGE_KEY = 'amaro_referral_attribution';

function readRequestedCountryFromLocation(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const qCountry = (params.get('country') || params.get('pays') || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(qCountry)) return qCountry;

    const pathMatch = window.location.pathname.match(/^\/(?:country|pays)\/([a-zA-Z]{2})(?:\/|$)/i);
    if (pathMatch?.[1]) return pathMatch[1].toUpperCase();

    const hashMatch = window.location.hash.match(/(?:^|[#&?])(?:country|pays)=([a-zA-Z]{2})\b/i);
    if (hashMatch?.[1]) return hashMatch[1].toUpperCase();
  } catch {
    // ignore URL errors
  }
  return null;
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

function formatFirestoreIso(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (typeof (raw as any)?.toDate === 'function') {
    try {
      return (raw as any).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

function getFolderStorageKey(uid: string): string {
  return `amaro_selected_folder_${uid}`;
}

function purgeBrowserDraftsForSession(uid?: string | null): void {
  const prefixesToPurge = [
    'amaro_guided_',
    'amaro_selected_folder_',
    'amaro_assistant_chat_',
    'amaro_pending_',
    'amaro_offline_travel_vault_',
  ];
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k === GUEST_GUIDED_DRAFT_KEY ||
        prefixesToPurge.some((p) => k.startsWith(p))
      ) {
        if (!uid || !k.includes(`_${uid}`) || prefixesToPurge.some((p) => k.startsWith(p))) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch {
    // ignore storage restrictions
  }
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (
        k === PENDING_ASSISTANT_DRAFT_KEY ||
        k === PENDING_ASSISTANT_PACK_KEY ||
        prefixesToPurge.some((p) => k.startsWith(p))
      ) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage restrictions
  }
}

interface StoredReferralAttribution {
  code: string;
  capturedAt: number;
}

function readValidStoredReferral(windowDays = 30): StoredReferralAttribution | null {
  try {
    const raw = localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredReferralAttribution;
    if (
      !parsed ||
      typeof parsed.code !== 'string' ||
      !/^[A-Z0-9_-]{3,40}$/.test(parsed.code) ||
      typeof parsed.capturedAt !== 'number'
    ) {
      return null;
    }
    const maxAgeMs = Math.max(1, windowDays) * 24 * 60 * 60 * 1000;
    if (Date.now() - parsed.capturedAt > maxAgeMs) {
      localStorage.removeItem(REFERRAL_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readInitialShareToken(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('share') || '').trim();
    return /^[a-zA-Z0-9_-]{4,120}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function canUserAccessFirestore(user: User | null): boolean {
  if (!user) return false;
  if (user.emailVerified) return true;
  const usesPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  return (
    usesPasswordProvider &&
    (user.email || '').toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AmaroErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    return { hasError: true, message: raw };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-lg w-full p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <h1 className="font-display text-xl font-bold">
              Une erreur d’exécution a été interceptée
            </h1>
            <p className="text-xs font-mono break-all text-slate-600 dark:text-slate-400">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] rounded-xl"
            >
              Reprendre la navigation
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface RateInfo {
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
  source: string;
  status: string;
  updatedAt: string;
}

function AmaroPlatform() {
  const [sharedFolderToken, setSharedFolderToken] = useState<string | null>(() =>
    readInitialShareToken()
  );
  const [activeTab, setActiveTab] = useState<AmaroTab>('explorer');
  const [explorerJump, setExplorerJump] = useState<{
    cityId?: string;
    category?: ServiceCategory;
    itemId?: string;
    date?: string;
    targetStep?: number;
    targetDayLabel?: string;
    nonce: number;
  } | null>(null);
  const [locale, setLocale] = useState<LocaleCode>('fr');
  const [currency, setCurrency] = useState<CurrencyCode>('XOF');
  const [requestedUrlCountry, setRequestedUrlCountry] = useState<string | null>(() =>
    readRequestedCountryFromLocation()
  );
  const [publicCountryStates, setPublicCountryStates] = useState<
    Record<string, CountryOperationalState>
  >({});
  const [entryMode, setEntryMode] = useState<'home' | 'country' | 'locked_country'>(() => {
    const req = readRequestedCountryFromLocation();
    if (!req) return 'home';
    return isCountryOpen(req) ? 'country' : 'locked_country';
  });
  const [lockedAttemptCode, setLockedAttemptCode] = useState<string | null>(() => {
    const req = readRequestedCountryFromLocation();
    return req && !isCountryOpen(req) ? req : null;
  });
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(() => {
    const req = readRequestedCountryFromLocation();
    if (req && isCountryOpen(req)) return req;
    return 'CI';
  });
  const [showWaitlistModal, setShowWaitlistModal] = useState<boolean>(false);
  const [waitlistCountry, setWaitlistCountry] = useState<string>('Bénin');
  const [waitlistContact, setWaitlistContact] = useState<string>('');
  const [waitlistNote, setWaitlistNote] = useState<string>('');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState<boolean>(false);
  const [waitlistDoneMsg, setWaitlistDoneMsg] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKey | null>(null);

  // Non-blocking feedback toast (no window.alert)
  const [toastMsg, setToastMsg] = useState<string>('');
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(''), 5200);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Auth & Cloud Connectivity State
  const [authUser, setAuthUser] = useState<User | null>(null);
  const lastSignedInUidRef = useRef<string | null>(null);
  const pendingPaymentReturnRef = useRef<boolean>(false);
  const [offlineSnapshot, setOfflineSnapshot] = useState<OfflineTravelSnapshot | null>(null);
  const [forceJournalSubTabNonce, setForceJournalSubTabNonce] = useState<number>(0);
  const [forceReservationsSubTabNonce, setForceReservationsSubTabNonce] = useState<number>(0);
  const [forceAgendaSubTabNonce, setForceAgendaSubTabNonce] = useState<number>(0);
  const [forceNotificationsNonce, setForceNotificationsNonce] = useState<number>(0);
  const [lastValidatedStage, setLastValidatedStage] = useState<{
    category: ServiceCategory;
    nonce: number;
  } | null>(null);
  const [userReferralBinding, setUserReferralBinding] = useState<{
    referredByCode: string | null;
    referredPartnerId: string | null;
    locked: boolean;
  } | null>(null);
  const referralBindAttemptRef = useRef<string>('');
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState<boolean>(false);
  const [isSigningIn] = useState<boolean>(false);
  const [hasAdminDoc, setHasAdminDoc] = useState<boolean>(false);
  const [isAuthResolved, setIsAuthResolved] = useState<boolean>(false);
  const [firestoreProbe, setFirestoreProbe] = useState<{
    reachable: boolean;
    checkedAt: string;
    error?: string;
  } | null>(null);
  const [rateInfo, setRateInfo] = useState<RateInfo | null>(null);

  // Public & Shared Data
  const [publishedServices, setPublishedServices] = useState<CatalogueItem[]>([]);
  const [isServicesLoading, setIsServicesLoading] = useState<boolean>(true);
  const [publicActiveStocks, setPublicActiveStocks] = useState<PilotStockDoc[]>([]);
  const [isStocksLoading, setIsStocksLoading] = useState<boolean>(true);
  const [providerOffers, setProviderOffers] = useState<ProviderOfferDoc[]>([]);
  const [approvedStories, setApprovedStories] = useState<CulturalStoryDoc[]>([]);
  const [approvedReviews, setApprovedReviews] = useState<TravelerReviewDoc[]>([]);
  const [lastExplorerAddition, setLastExplorerAddition] =
    useState<ExplorerLastAdditionFeedback | null>(null);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostDoc[]>([]);
  const [serverPublicCommunityPosts, setServerPublicCommunityPosts] = useState<CommunityPostDoc[]>([]);
  const [adminAllCommunityPosts, setAdminAllCommunityPosts] = useState<CommunityPostDoc[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const checkedLikePostIdsRef = useRef<Set<string>>(new Set());
  const checkedLikeUidRef = useRef<string>('');
  const [commentsByPostId, setCommentsByPostId] = useState<
    Record<string, CommunityCommentDoc[]>
  >({});
  const commentUnsubsRef = useRef<Record<string, () => void>>({});
  const commentListenerOrderRef = useRef<string[]>([]);
  const [firestorePlatformContents, setFirestorePlatformContents] = useState<
    Record<string, PlatformContentDoc>
  >({});
  const [countrySetting, setCountrySetting] = useState<SystemSettingDoc | null>(null);
  const [ciDirectory, setCiDirectory] = useState<CatalogueItem[] | null>(null);
  const [registryModule, setRegistryModule] = useState<AmaroRegistryModule | null>(null);
  const [isRegistryLoading, setIsRegistryLoading] = useState<boolean>(false);
  const [activeReferralCode, setActiveReferralCode] = useState<string | null>(() => {
    const existing = readValidStoredReferral(30);
    return existing?.code || null;
  });

  // Signed-in User Data
  const [userPublic, setUserPublic] = useState<{
    uid: string;
    displayName: string;
    accountType: 'traveler' | 'provider';
    preferredLocale: LocaleCode;
    preferredCurrency: CurrencyCode;
  } | null>(null);
  const [userPrivate, setUserPrivate] = useState<{
    uid: string;
    email: string;
    phone: string;
    phoneVerified?: boolean;
    emergencyContact: string;
  } | null>(null);
  const [userSavedPrefs, setUserSavedPrefs] = useState<UserSavedPreferencesDoc | null>(null);

  const [folders, setFolders] = useState<JourneyFolderDoc[]>([]);
  const [selectedFolderId, setSelectedFolderIdState] = useState<string>('');
  const [folderItems, setFolderItems] = useState<JourneyItemDoc[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntryDoc[]>([]);
  const [folderIntention, setFolderIntention] = useState<JourneyIntentionDoc | null>(null);
  const [folderExpenses, setFolderExpenses] = useState<FolderExpenseEntry[]>([]);
  const [folderShares, setFolderShares] = useState<FolderShareDoc[]>([]);
  const [myTravelerReviews, setMyTravelerReviews] = useState<TravelerReviewDoc[]>([]);
  const [clientReservations, setClientReservations] = useState<ReservationDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [adminInboxNotifications, setAdminInboxNotifications] = useState<NotificationDoc[]>([]);
  const [sessionDraft, setSessionDraft] = useState<AssistantDraftItinerary | null>(() => {
    try {
      const stored = sessionStorage.getItem(getScopedPendingAssistantDraftKey(null));
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [dismissedResumePrompt, setDismissedResumePrompt] = useState<boolean>(false);

  const handleUpdateSessionDraft = useCallback(
    (draft: AssistantDraftItinerary | null) => {
      setSessionDraft(draft);
      try {
        const key = getScopedPendingAssistantDraftKey(authUser?.uid || null);
        if (draft) {
          sessionStorage.setItem(key, JSON.stringify(draft));
        } else {
          sessionStorage.removeItem(key);
        }
      } catch {
        // ignore storage quota errors
      }
    },
    [authUser?.uid]
  );

  const [guestGuidedDraft, setGuestGuidedDraft] = useState<GuestGuidedStayDraft>(() => {
    try {
      // Remove legacy unscoped v1 draft key if present so guest/accounts never cross-contaminate
      localStorage.removeItem(GUEST_GUIDED_DRAFT_KEY);
      const raw = localStorage.getItem(getGuestGuidedDraftKey(null));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GuestGuidedStayDraft>;
        if (parsed && typeof parsed === 'object') {
          return {
            ...createDefaultGuestGuidedDraft(parsed.countryCode || 'CI'),
            ...parsed,
            items: Array.isArray(parsed.items) ? parsed.items : [],
          };
        }
      }
    } catch {
      // ignore storage read error
    }
    return createDefaultGuestGuidedDraft('CI');
  });

  const handleUpdateGuestDraft = useCallback(
    (
      updater:
        | GuestGuidedStayDraft
        | ((prev: GuestGuidedStayDraft) => GuestGuidedStayDraft)
    ) => {
      setGuestGuidedDraft((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        try {
          localStorage.setItem(
            getGuestGuidedDraftKey(authUser?.uid || null),
            JSON.stringify(next)
          );
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [authUser?.uid]
  );

  const handleDeleteGuestItem = useCallback(
    async (itemId: string) => {
      handleUpdateGuestDraft((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== itemId),
      }));
      showToast('Prestation retirée de votre séjour.');
    },
    [handleUpdateGuestDraft, showToast]
  );

  const handleUpdateGuestItem = useCallback(
    async (
      item: JourneyItemDoc,
      nextDate: string,
      nextStartTime: string,
      nextNotes: string,
      extras?: {
        checkOutDate?: string;
        pickupLocation?: string;
        dropoffLocation?: string;
      }
    ) => {
      const otherItems = guestGuidedDraft.items.filter((it) => it.id !== item.id);
      const nextCheckOut = extras?.checkOutDate ?? item.checkOutDate;
      if (item.category === 'accommodation' && nextCheckOut && nextCheckOut <= nextDate) {
        showToast('La date de départ de l’hébergement doit être postérieure à l’arrivée.');
        return;
      }
      const brainRes = await fetch('/api/amaro/brain/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId: 'guest-draft',
          excludeItemId: item.id,
          folderStartDate: guestGuidedDraft.arrivalDate,
          folderEndDate: guestGuidedDraft.departureDate,
          arrivalFlightTime: guestGuidedDraft.arrivalTime,
          returnFlightTime: guestGuidedDraft.departureTime,
          travelersCount: guestGuidedDraft.travelersCount,
          existingItems: otherItems,
          candidate: {
            id: item.id,
            serviceId: item.serviceId,
            providerId: item.providerId,
            serviceTitle: item.serviceTitle,
            category: item.category,
            cityId: item.cityId,
            date: nextDate,
            startTime: nextStartTime,
            checkOutDate: nextCheckOut,
            durationMinutes: item.durationMinutes,
          },
        }),
      });
      const brainData = await brainRes.json().catch(() => ({ valid: false }));

      if (!brainData.valid) {
        setLastBrainDiagnostic(brainData);
        showToast(
          brainData.conflicts?.[0] ||
            'Modification bloquée : ce créneau est déjà occupé ou incompatible avec vos déplacements.'
        );
        return;
      }
      setLastBrainDiagnostic(null);

      handleUpdateGuestDraft((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === item.id
            ? {
                ...it,
                date: nextDate,
                startTime: nextStartTime,
                endTime: String(brainData.computedEndTime || it.endTime),
                notes: nextNotes.slice(0, 580),
                ...(nextCheckOut !== undefined ? { checkOutDate: nextCheckOut.slice(0, 20) } : {}),
                ...(extras?.pickupLocation !== undefined
                  ? { pickupLocation: extras.pickupLocation.slice(0, 195) }
                  : {}),
                ...(extras?.dropoffLocation !== undefined
                  ? { dropoffLocation: extras.dropoffLocation.slice(0, 195) }
                  : {}),
              }
            : it
        ),
      }));
      showToast('Étape mise à jour dans votre séjour.');
    },
    [guestGuidedDraft, handleUpdateGuestDraft, showToast]
  );

  const [lastBrainDiagnostic, setLastBrainDiagnostic] = useState<{
    valid: boolean;
    involvesCityChange: boolean;
    conflicts: string[];
    warnings: string[];
  } | null>(null);

  // Provider Data
  const [myProvider, setMyProvider] = useState<ProviderProfileDoc | null>(null);
  const [myProviderPrivate, setMyProviderPrivate] = useState<{
    ownerId: string;
    contactEmail: string;
    contactPhone: string;
    payoutChannel: string;
    payoutNumber?: string;
    registrationRef: string;
  } | null>(null);
  const [myServices, setMyServices] = useState<CatalogueItem[]>([]);
  const [providerReservations, setProviderReservations] = useState<ReservationDoc[]>([]);
  const [providerThankYous, setProviderThankYous] = useState<ProviderThankYouDoc[]>([]);

  // Partner / Affiliate Data
  const [myPartner, setMyPartner] = useState<PartnerProfileDoc | null>(null);
  const [myReferrals, setMyReferrals] = useState<PartnerReferralDoc[]>([]);

  // Admin Data
  const [allCatalogueServices, setAllCatalogueServices] = useState<CatalogueItem[]>([]);
  const [allProviders, setAllProviders] = useState<ProviderProfileDoc[]>([]);
  const [adminProviderPrivateMap, setAdminProviderPrivateMap] = useState<
    Record<
      string,
      {
        payoutChannel?: string;
        payoutNumber?: string;
        contactPhone?: string;
        contactEmail?: string;
        registrationRef?: string;
      }
    >
  >({});
  const [allReservations, setAllReservations] = useState<ReservationDoc[]>([]);
  const [allFolders, setAllFolders] = useState<JourneyFolderDoc[]>([]);
  const [allStories, setAllStories] = useState<CulturalStoryDoc[]>([]);
  const [allReviews, setAllReviews] = useState<TravelerReviewDoc[]>([]);
  const [allThankYous, setAllThankYous] = useState<ProviderThankYouDoc[]>([]);
  const [allPartners, setAllPartners] = useState<PartnerProfileDoc[]>([]);
  const [allReferrals, setAllReferrals] = useState<PartnerReferralDoc[]>([]);
  const [adminPilotPartners, setAdminPilotPartners] = useState<PilotPartnerDoc[]>([]);
  const [adminPilotStocks, setAdminPilotStocks] = useState<PilotStockDoc[]>([]);
  const [adminsList, setAdminsList] = useState<
    Array<{ id: string; email?: string; role?: string }>
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      actorId: string;
      action: string;
      targetId: string;
      summary: string;
    }>
  >([]);

  // Scoped Identity Verification Metadata Maps (Zero raw images in Firestore root docs)
  const [clientIdentityByRes, setClientIdentityByRes] = useState<
    Record<string, IdentityVerificationDoc>
  >({});
  const [providerIdentityByRes, setProviderIdentityByRes] = useState<
    Record<string, IdentityVerificationDoc>
  >({});
  const [adminIdentityByRes, setAdminIdentityByRes] = useState<
    Record<string, IdentityVerificationDoc>
  >({});
  const [pendingBudgetOverride, setPendingBudgetOverride] = useState<{
    res: ReservationDoc;
    paymentDetails?: { paymentMethod?: string; transactionRef?: string };
    message: string;
  } | null>(null);

  const [adminPreviewCountryCode, setAdminPreviewCountryCode] = useState<string | null>(null);

  const isBootstrappedAdmin =
    Boolean(authUser?.emailVerified) &&
    authUser?.email?.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  const isAdmin = isBootstrappedAdmin || (Boolean(authUser?.emailVerified) && hasAdminDoc);
  const hasFirestoreSession = canUserAccessFirestore(authUser);

  const effectiveCountryStates = useMemo<Record<string, CountryOperationalState>>(
    () => ({
      ...publicCountryStates,
      ...(countrySetting?.countryOperationalStates || {}),
    }),
    [publicCountryStates, countrySetting?.countryOperationalStates]
  );

  // Sync public operational states from server on load & handle browser URL navigation
  useEffect(() => {
    let active = true;
    fetch('/api/amaro/country-states')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.countries || !Array.isArray(data.countries)) return;
        const nextMap: Record<string, CountryOperationalState> = {};
        for (const c of data.countries) {
          if (c?.code && c?.state) {
            nextMap[String(c.code).toUpperCase()] = c.state as CountryOperationalState;
          }
        }
        setPublicCountryStates(nextMap);
      })
      .catch(() => {
        // Offline fallback uses unCountries defaults + Firestore snapshot
      });

    const onUrlChange = () => {
      const req = readRequestedCountryFromLocation();
      setRequestedUrlCountry(req);
    };
    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);
    return () => {
      active = false;
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
    };
  }, []);

  // Clear admin preview if admin logs out
  useEffect(() => {
    if (!isAdmin && adminPreviewCountryCode !== null) {
      setAdminPreviewCountryCode(null);
    }
  }, [isAdmin, adminPreviewCountryCode]);

  // Conditional bundle loading: keep CI Home ultra-lightweight; load CI catalogue on navigation;
  // load full world directories ONLY for Admin or non-CI countries.
  useEffect(() => {
    const needsFullWorld =
      isAdmin ||
      activeTab === 'workspace' ||
      selectedCountryCode !== 'CI' ||
      Boolean(requestedUrlCountry && requestedUrlCountry !== 'CI');

    if (needsFullWorld && !registryModule) {
      let cancelled = false;
      setIsRegistryLoading(true);
      loadAmaroRegistry()
        .then((mod) => {
          if (!cancelled) setRegistryModule(mod);
        })
        .catch(() => {
          // handled gracefully if offline
        })
        .finally(() => {
          if (!cancelled) setIsRegistryLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    const needsCiCatalogue =
      !registryModule &&
      ciDirectory === null &&
      (entryMode !== 'home' || activeTab !== 'explorer' || Boolean(authUser));

    if (needsCiCatalogue) {
      let cancelled = false;
      setIsRegistryLoading(true);
      loadCiRegistry()
        .then((items) => {
          if (!cancelled) setCiDirectory(items);
        })
        .catch(() => {
          // handled gracefully if offline
        })
        .finally(() => {
          if (!cancelled) setIsRegistryLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [
    activeTab,
    authUser,
    ciDirectory,
    entryMode,
    isAdmin,
    registryModule,
    requestedUrlCountry,
    selectedCountryCode,
  ]);

  // Enforce URL country lock dynamically when states or admin privileges change
  useEffect(() => {
    if (requestedUrlCountry) {
      const canAccessRequested =
        isCountryOpen(requestedUrlCountry, effectiveCountryStates, isAdmin) ||
        (isAdmin && adminPreviewCountryCode === requestedUrlCountry);
      if (canAccessRequested) {
        setSelectedCountryCode(requestedUrlCountry);
        setLockedAttemptCode(null);
        setEntryMode('country');
        const targetCountry = registryModule?.COUNTRIES_REGISTRY.find(
          (c) => c.code === requestedUrlCountry
        );
        if (targetCountry?.currency) {
          setCurrency(targetCountry.currency);
        }
      } else {
        setLockedAttemptCode(requestedUrlCountry);
        setEntryMode('locked_country');
      }
      return;
    }

    const canAccessCurrent =
      isCountryOpen(selectedCountryCode, effectiveCountryStates, isAdmin) ||
      (isAdmin && adminPreviewCountryCode === selectedCountryCode);

    if (entryMode === 'country' && !canAccessCurrent) {
      setLockedAttemptCode(selectedCountryCode);
      setEntryMode('locked_country');
    } else if (
      entryMode === 'locked_country' &&
      lockedAttemptCode &&
      (isCountryOpen(lockedAttemptCode, effectiveCountryStates, isAdmin) ||
        (isAdmin && adminPreviewCountryCode === lockedAttemptCode))
    ) {
      setSelectedCountryCode(lockedAttemptCode);
      setLockedAttemptCode(null);
      setEntryMode('country');
    }
  }, [
    requestedUrlCountry,
    effectiveCountryStates,
    isAdmin,
    adminPreviewCountryCode,
    entryMode,
    selectedCountryCode,
    lockedAttemptCode,
    registryModule,
  ]);

  const handleGoHome = useCallback(() => {
    setAdminPreviewCountryCode(null);
    setRequestedUrlCountry(null);
    setLockedAttemptCode(null);
    setLastExplorerAddition(null);
    setExplorerJump(null);
    setEntryMode('home');
    setActiveTab('explorer');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('country');
      url.searchParams.delete('pays');
      if (/^\/(?:country|pays)\/[a-zA-Z]{2}(?:\/|$)/i.test(url.pathname)) {
        url.pathname = '/';
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const handleAdminPreviewCountry = useCallback(
    async (nextCode: string) => {
      if (!isAdmin) return;
      const norm = String(nextCode || '').toUpperCase().trim();
      if (!norm) return;
      const registry = await loadAmaroRegistry();
      const targetCountry = registry.COUNTRIES_REGISTRY.find((c) => c.code === norm);
      if (isCountryOpen(norm, effectiveCountryStates, isAdmin)) {
        setAdminPreviewCountryCode(null);
      } else {
        setAdminPreviewCountryCode(norm);
        showToast(
          `Aperçu administrateur actif sur ${norm} — ce pays reste « En préparation » pour le public.`
        );
      }
      setRequestedUrlCountry(norm);
      setLockedAttemptCode(null);
      setSelectedCountryCode(norm);
      setEntryMode('country');
      setActiveTab('explorer');
      if (targetCountry?.currency) {
        setCurrency(targetCountry.currency);
      } else if (norm === 'CI' || norm === 'BJ') {
        setCurrency('XOF');
      }
    },
    [effectiveCountryStates, isAdmin, showToast]
  );

  const handleSelectCountry = useCallback(
    (nextCode: string) => {
      const norm = String(nextCode || '').toUpperCase().trim();
      if (!isCountryOpen(norm, effectiveCountryStates, isAdmin)) {
        showToast('Ce pays est actuellement « En préparation ». Ouverture progressive pays par pays.');
        return;
      }
      setAdminPreviewCountryCode(null);
      setRequestedUrlCountry(norm);
      setLockedAttemptCode(null);
      setSelectedCountryCode(norm);
      setEntryMode('country');
      setActiveTab('explorer');
      const targetCountry = registryModule?.COUNTRIES_REGISTRY.find((c) => c.code === norm);
      if (targetCountry?.currency) {
        setCurrency(targetCountry.currency);
      } else if (norm === 'CI' || norm === 'BJ') {
        setCurrency('XOF');
      }
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('country', norm);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore
      }
    },
    [effectiveCountryStates, isAdmin, registryModule, showToast]
  );

  const setSelectedFolderId = useCallback(
    (folderId: string) => {
      setSelectedFolderIdState(folderId);
      setLastBrainDiagnostic(null);
      setLastExplorerAddition(null);
      if (authUser?.uid) {
        try {
          if (folderId) {
            localStorage.setItem(getFolderStorageKey(authUser.uid), folderId);
          } else {
            localStorage.removeItem(getFolderStorageKey(authUser.uid));
          }
        } catch {
          // ignore storage limits
        }
      }
    },
    [authUser?.uid]
  );

  // Capture ?ref=CODE affiliate attribution across navigation & sign-in
  useEffect(() => {
    const windowDays = countrySetting?.attributionWindowDays ?? 30;
    const model = countrySetting?.attributionModel || 'last_touch';
    const currentStored = readValidStoredReferral(windowDays);

    try {
      const params = new URLSearchParams(window.location.search);
      const rawRef = (params.get('ref') || '').trim().toUpperCase();
      if (/^[A-Z0-9_-]{3,40}$/.test(rawRef)) {
        if (model === 'last_touch' || !currentStored) {
          const next: StoredReferralAttribution = {
            code: rawRef,
            capturedAt: Date.now(),
          };
          localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(next));
          setActiveReferralCode(rawRef);
          return;
        }
      }
    } catch {
      // ignore URL / storage restrictions
    }

    setActiveReferralCode(currentStored?.code || null);
  }, [countrySetting?.attributionModel, countrySetting?.attributionWindowDays]);

  const handleReferralCodeChange = useCallback((rawCode: string) => {
    const clean = String(rawCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (!clean) {
      setActiveReferralCode(null);
      try {
        localStorage.removeItem(REFERRAL_STORAGE_KEY);
      } catch {
        // ignore storage restrictions
      }
      return;
    }
    setActiveReferralCode(clean);
    try {
      const next: StoredReferralAttribution = {
        code: clean,
        capturedAt: Date.now(),
      };
      localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage restrictions
    }
  }, []);

  // Capture ?payment_ref= return from payment gateway checkout, clean URL & open Mon séjour
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const paymentRef = (url.searchParams.get('payment_ref') || '').trim();
      if (paymentRef) {
        url.searchParams.delete('payment_ref');
        window.history.replaceState({}, '', url.toString());
        pendingPaymentReturnRef.current = true;
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  useEffect(() => {
    if (!pendingPaymentReturnRef.current || !authUser?.uid) return;
    pendingPaymentReturnRef.current = false;
    setEntryMode('country');
    setActiveTab('journey');
    showToast(
      'Retour de paiement enregistré : vérifiez le statut actualisé et votre reçu dans Mon séjour.'
    );
  }, [authUser?.uid, showToast]);

  const runFirestoreProbe = useCallback(async () => {
    const res = await verifyFirestoreConnectivity();
    setFirestoreProbe(res);
  }, []);

  const refreshProviderOffers = useCallback(async () => {
    try {
      const resp = await fetch('/api/amaro/offers');
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && Array.isArray(data?.offers)) {
        setProviderOffers(data.offers);
      }
    } catch {
      // Non-blocking: fallback offers remain available via offerEngine
    }
  }, []);

  // A4: Always open every tab / mode / country view at the very top of the screen
  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [activeTab, entryMode, selectedCountryCode, explorerJump?.nonce]);

  const refreshCommunityPostsServer = useCallback(async (includeAllForAdmin = false) => {
    try {
      const pubRes = await fetch('/api/amaro/community-posts');
      const pubData = await pubRes.json().catch(() => ({}));
      if (pubRes.ok && Array.isArray(pubData?.posts)) {
        setServerPublicCommunityPosts(pubData.posts as CommunityPostDoc[]);
      }
      if (includeAllForAdmin) {
        const admRes = await authorizedFetch('/api/amaro/community-posts?all=1');
        const admData = await admRes.json().catch(() => ({}));
        if (admRes.ok && Array.isArray(admData?.posts)) {
          setAdminAllCommunityPosts(admData.posts as CommunityPostDoc[]);
        }
      }
    } catch {
      // Non-blocking: Firestore snapshot remains active
    }
  }, []);

  // Boot: verify Cloud Firestore connectivity, fetch server currency rates & structured offers
  useEffect(() => {
    void runFirestoreProbe();
    void refreshProviderOffers();
    void refreshCommunityPostsServer(false);
    fetch('/api/amaro/rates')
      .then((r) => r.json())
      .then((json) => {
        if (json?.rates) setRateInfo(json);
      })
      .catch(() => {
        // Handled gracefully by BCEAO fallback in UI
      });
  }, [runFirestoreProbe, refreshProviderOffers, refreshCommunityPostsServer]);

  // Auth state listener + strict cross-account local draft isolation
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const prevUid = lastSignedInUidRef.current;
      if (!user) {
        if (prevUid) {
          clearOfflineTravelSnapshot(prevUid);
        }
        purgeBrowserDraftsForSession(prevUid);
        lastSignedInUidRef.current = null;
        setOfflineSnapshot(null);
        setSessionDraft(null);
        setGuestGuidedDraft(createDefaultGuestGuidedDraft('CI'));
        setDismissedResumePrompt(false);
        setLastValidatedStage(null);
        setLastBrainDiagnostic(null);
      } else {
        if (prevUid !== user.uid) {
          if (prevUid) {
            clearOfflineTravelSnapshot(prevUid);
          }
          purgeBrowserDraftsForSession(prevUid);
          setSelectedFolderIdState('');
          setFolderItems([]);
          setJournalEntries([]);
          setFolderIntention(null);
          setFolderExpenses([]);
          setSessionDraft(null);
          setGuestGuidedDraft(createDefaultGuestGuidedDraft('CI'));
          setDismissedResumePrompt(false);
          setLastValidatedStage(null);
          setLastBrainDiagnostic(null);
        }
        lastSignedInUidRef.current = user.uid;
        const cached = loadOfflineTravelSnapshot(user.uid);
        if (cached) setOfflineSnapshot(cached);
      }
      setAuthUser(user);
      if (!user) {
        setUserPublic(null);
        setUserPrivate(null);
        setUserSavedPrefs(null);
        setHasAdminDoc(false);
        setUserReferralBinding(null);
        referralBindAttemptRef.current = '';
        setAdminAllCommunityPosts([]);
        setFolders([]);
        setSelectedFolderIdState('');
        setFolderItems([]);
        setJournalEntries([]);
        setFolderIntention(null);
        setFolderExpenses([]);
        setFolderShares([]);
        setMyTravelerReviews([]);
        setClientReservations([]);
        setNotifications([]);
        setMyProvider(null);
        setMyProviderPrivate(null);
        setMyServices([]);
        setProviderReservations([]);
        setProviderThankYous([]);
        setMyPartner(null);
        setMyReferrals([]);
        setAllCatalogueServices([]);
        setAllProviders([]);
        setAllReservations([]);
        setAllFolders([]);
        setAllStories([]);
        setAllReviews([]);
        setAllThankYous([]);
        setAllPartners([]);
        setAllReferrals([]);
        setAdminPilotPartners([]);
        setAdminPilotStocks([]);
        setAdminsList([]);
        setAuditLogs([]);
        setIsAuthResolved(true);
        return;
      }

      if (canUserAccessFirestore(user)) {
        const readWithOfflineRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
          const delaysMs = [0, 600, 1400];
          let lastErr: unknown;
          for (let i = 0; i < delaysMs.length; i += 1) {
            if (delaysMs[i] > 0) {
              await new Promise((resolve) => setTimeout(resolve, delaysMs[i]));
            }
            try {
              return await fn();
            } catch (err) {
              lastErr = err;
              const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
              if (!isOnline || !isTransientFirestoreOfflineError(err)) {
                throw err;
              }
            }
          }
          throw lastErr;
        };

        let pubSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
        try {
          const [loadedPubSnap, adminSnap] = await Promise.all([
            readWithOfflineRetry(() => getDoc(doc(db, 'users', user.uid))),
            getDoc(doc(db, 'admins', user.uid)).catch(() => null),
          ]);
          pubSnap = loadedPubSnap;
          if (adminSnap) {
            setHasAdminDoc(adminSnap.exists());
          }
        } catch (err) {
          const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
          if (isOnline && !isTransientFirestoreOfflineError(err)) {
            reportFirestoreListenerError(err, OperationType.GET, `users/${user.uid}`);
          }
        }

        if (pubSnap && !pubSnap.exists()) {
          try {
            const pubRef = doc(db, 'users', user.uid);
            await setDoc(pubRef, {
              uid: user.uid,
              displayName: (user.displayName || 'Voyageur Amaro').slice(0, 95),
              accountType: 'traveler',
              preferredLocale: 'fr',
              preferredCurrency: 'XOF',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            reportFirestoreListenerError(err, OperationType.CREATE, `users/${user.uid}`);
          }

          try {
            const privRef = doc(db, 'users', user.uid, 'private', 'info');
            await setDoc(privRef, {
              uid: user.uid,
              email: (user.email || '').slice(0, 195),
              phone: '',
              phoneVerified: false,
              emergencyContact: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            reportFirestoreListenerError(
              err,
              OperationType.CREATE,
              `users/${user.uid}/private/info`
            );
          }
        }
      }
      setIsAuthResolved(true);
    });
    return () => unsub();
  }, []);

  // Public real-time listeners (Bounded with limit() to control mobile bandwidth & Firestore reads)
  useEffect(() => {
    const qServices = query(
      collection(db, 'services'),
      where('status', '==', 'published'),
      limit(250)
    );
    const unsubServices = onSnapshot(
      qServices,
      (snap) => {
        const list: CatalogueItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CatalogueItem, 'id'>),
        }));
        setPublishedServices(list);
        setIsServicesLoading(false);
      },
      (err) => {
        reportFirestoreListenerError(err, OperationType.LIST, 'services');
        setIsServicesLoading(false);
      }
    );

    const qStories = query(
      collection(db, 'cultural_stories'),
      where('moderationStatus', '==', 'approved'),
      limit(50)
    );
    const unsubStories = onSnapshot(
      qStories,
      (snap) => {
        setApprovedStories(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CulturalStoryDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'cultural_stories')
    );

    const qReviews = query(
      collection(db, 'traveler_reviews'),
      where('moderationStatus', '==', 'approved'),
      limit(60)
    );
    const unsubReviews = onSnapshot(
      qReviews,
      (snap) => {
        setApprovedReviews(
          snap.docs
            .map((d) => {
              const raw = d.data() as any;
              return {
                id: d.id,
                ...raw,
                createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
              } as TravelerReviewDoc;
            })
            .filter((rv) => !rv.isDemoData && rv.moderationStatus === 'approved')
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'traveler_reviews')
    );

    const unsubPlatformContent = onSnapshot(
      query(collection(db, 'platform_content'), limit(40)),
      (snap) => {
        const map: Record<string, PlatformContentDoc> = {};
        for (const d of snap.docs) {
          const raw = d.data() as any;
          map[d.id] = {
            id: d.id,
            slug: raw.slug || d.id,
            title: raw.title || d.id,
            body: raw.body ?? raw.bodyMarkdown ?? '',
            structuredJson: raw.structuredJson,
            version: raw.version || '1.0',
            isProvisional:
              typeof raw.isProvisional === 'boolean'
                ? raw.isProvisional
                : !Boolean(raw.ownerValidated),
            ownerValidated: Boolean(raw.ownerValidated),
            updatedBy: raw.updatedBy || 'admin',
            updatedAtIso: formatFirestoreIso(raw.updatedAt),
          };
        }
        setFirestorePlatformContents(map);
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'platform_content')
    );

    const unsubSettings = onSnapshot(
      doc(db, 'system_settings', 'CI'),
      async (snap) => {
        if (snap.exists()) {
          setCountrySetting({
            id: snap.id,
            ...(snap.data() as Omit<SystemSettingDoc, 'id'>),
          });
        } else {
          try {
            const legacySnap = await getDoc(doc(db, 'system_settings', 'BJ'));
            if (legacySnap.exists()) {
              setCountrySetting({
                id: legacySnap.id,
                ...(legacySnap.data() as Omit<SystemSettingDoc, 'id'>),
              });
            } else {
              setCountrySetting(null);
            }
          } catch {
            setCountrySetting(null);
          }
        }
      },
      (err) => reportFirestoreListenerError(err, OperationType.GET, 'system_settings/CI')
    );

    const qActiveStocks = query(
      collection(db, 'pilot_stocks'),
      where('status', '==', 'active'),
      limit(100)
    );
    const unsubStocks = onSnapshot(
      qActiveStocks,
      (snap) => {
        setPublicActiveStocks(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              updatedAtIso: formatFirestoreIso(raw.updatedAt),
            } as PilotStockDoc;
          })
        );
        setIsStocksLoading(false);
      },
      (err) => {
        reportFirestoreListenerError(err, OperationType.LIST, 'pilot_stocks');
        setIsStocksLoading(false);
      }
    );

    const qCommunityPosts = query(
      collection(db, 'community_posts'),
      where('moderationStatus', '==', 'approved'),
      limit(30)
    );
    const unsubCommunityPosts = onSnapshot(
      qCommunityPosts,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              authorId: String(raw.authorId || ''),
              authorName: String(raw.authorName || 'Voyageur AMARO'),
              countryCode: String(raw.countryCode || 'CI'),
              cityId: String(raw.cityId || 'abidjan'),
              siteOrPlace: String(raw.siteOrPlace || ''),
              title: String(raw.title || ''),
              content: String(raw.content || ''),
              photoDataUrl: String(raw.photoDataUrl || ''),
              likesCount: Number(raw.likesCount || 0),
              commentsCount: Number(raw.commentsCount || 0),
              moderationStatus:
                raw.moderationStatus === 'rejected'
                  ? 'rejected'
                  : raw.moderationStatus === 'pending'
                  ? 'pending'
                  : 'approved',
              isPublicCarnet: Boolean(raw.isPublicCarnet),
              sourceFolderId: raw.sourceFolderId ? String(raw.sourceFolderId) : undefined,
              revoked: Boolean(raw.revoked),
              createdAtIso: formatFirestoreIso(raw.createdAt),
            } as CommunityPostDoc;
          })
          .filter((p) => !p.revoked && p.moderationStatus === 'approved');
        list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        setCommunityPosts(list);
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'community_posts')
    );

    const loadingSafetyTimer = window.setTimeout(() => {
      setIsServicesLoading(false);
      setIsStocksLoading(false);
    }, 4500);

    return () => {
      window.clearTimeout(loadingSafetyTimer);
      unsubServices();
      unsubStories();
      unsubReviews();
      unsubPlatformContent();
      unsubSettings();
      unsubStocks();
      unsubCommunityPosts();
      Object.values(commentUnsubsRef.current).forEach((fn) => fn());
      commentUnsubsRef.current = {};
      commentListenerOrderRef.current = [];
    };
  }, []);

  // Load current user's likes ONLY for newly visible community posts (eliminates N+1 burst on post updates)
  useEffect(() => {
    if (!authUser?.uid || !hasFirestoreSession) {
      checkedLikeUidRef.current = '';
      checkedLikePostIdsRef.current.clear();
      setLikedPostIds({});
      return;
    }
    const uid = authUser.uid;
    if (checkedLikeUidRef.current !== uid) {
      checkedLikeUidRef.current = uid;
      checkedLikePostIdsRef.current.clear();
      setLikedPostIds({});
    }
    const uncheckedPosts = communityPosts.filter(
      (post) => !checkedLikePostIdsRef.current.has(post.id)
    );
    if (uncheckedPosts.length === 0) return;

    let cancelled = false;
    void Promise.all(
      uncheckedPosts.map(async (post) => {
        try {
          const snap = await getDoc(doc(db, 'community_posts', post.id, 'likes', uid));
          checkedLikePostIdsRef.current.add(post.id);
          return [post.id, snap.exists()] as const;
        } catch {
          return [post.id, false] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      setLikedPostIds((prev) => {
        const next = { ...prev };
        for (const [postId, liked] of entries) {
          if (liked) {
            next[postId] = true;
          } else {
            delete next[postId];
          }
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [authUser?.uid, communityPosts, hasFirestoreSession]);

  // Authenticated user real-time listeners
  useEffect(() => {
    if (!authUser?.uid || !hasFirestoreSession) return;
    const uid = authUser.uid;

    const unsubUserPub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          setUserPublic({
            uid: d.uid,
            displayName: d.displayName,
            accountType: d.accountType,
            preferredLocale: d.preferredLocale,
            preferredCurrency: d.preferredCurrency,
          });
        }
      },
      (err) => reportFirestoreListenerError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubUserPriv = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          setUserPrivate({
            uid: d.uid,
            email: d.email,
            phone: d.phone,
            phoneVerified: Boolean(d.phoneVerified),
            emergencyContact: d.emergencyContact,
          });
        }
      },
      (err) => reportFirestoreListenerError(err, OperationType.GET, `users/${uid}/private/info`)
    );

    const unsubUserPrefs = onSnapshot(
      doc(db, 'users', uid, 'private', 'preferences'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          setUserSavedPrefs({
            userId: uid,
            consentEnabled:
              typeof d.consentEnabled === 'boolean' ? d.consentEnabled : true,
            preferredStanding: d.preferredStanding || d.budgetStyle || 'equilibre',
            travelPace: d.travelPace || d.preferredPace || 'equilibre',
            dietaryNotes: d.dietaryNotes || '',
            favoriteInterests: Array.isArray(d.favoriteInterests) ? d.favoriteInterests : [],
            muteNonEssentialNotifications: Boolean(d.muteNonEssentialNotifications),
            notifyEmail: typeof d.notifyEmail === 'boolean' ? d.notifyEmail : true,
            notifySms: typeof d.notifySms === 'boolean' ? d.notifySms : true,
            notifyWhatsapp: typeof d.notifyWhatsapp === 'boolean' ? d.notifyWhatsapp : true,
            phoneNumberDeclared: d.phoneNumberDeclared || '',
            phoneVerified: Boolean(d.phoneVerified),
            updatedAtIso: formatFirestoreIso(d.updatedAt),
          });
        } else {
          setUserSavedPrefs(null);
        }
      },
      () => setUserSavedPrefs(null)
    );

    const unsubAdminDoc = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => setHasAdminDoc(snap.exists()),
      () => setHasAdminDoc(false)
    );

    const unsubFolders = onSnapshot(
      query(collection(db, 'journey_folders'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list: JourneyFolderDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<JourneyFolderDoc, 'id'>),
        }));
        setFolders(list);
        // Never auto-select an unfinished dossier without explicit user choice;
        // only keep a folder selected if it is still owned by this user or already active/paid.
        setSelectedFolderIdState((prev) => {
          if (prev && list.some((f) => f.id === prev)) return prev;
          return '';
        });
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'journey_folders')
    );

    const unsubFolderShares = onSnapshot(
      query(collection(db, 'folder_shares'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        setFolderShares(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              suggestions: Array.isArray(raw.suggestions) ? raw.suggestions : [],
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as FolderShareDoc;
          })
        );
      },
      () => setFolderShares([])
    );

    const unsubMyReviews = onSnapshot(
      query(collection(db, 'traveler_reviews'), where('clientId', '==', uid), limit(50)),
      (snap) => {
        setMyTravelerReviews(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as TravelerReviewDoc;
          })
        );
      },
      () => setMyTravelerReviews([])
    );

    const unsubClientRes = onSnapshot(
      query(collection(db, 'reservations'), where('clientId', '==', uid), limit(100)),
      (snap) => {
        setClientReservations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReservationDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'reservations(client)')
    );

    const unsubProvRes = onSnapshot(
      query(collection(db, 'reservations'), where('providerOwnerId', '==', uid), limit(100)),
      (snap) => {
        setProviderReservations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReservationDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'reservations(provider)')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(60)),
      (snap) => {
        setNotifications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'notifications')
    );

    const unsubMyProvider = onSnapshot(
      query(collection(db, 'providers'), where('ownerId', '==', uid), limit(5)),
      (snap) => {
        const first = snap.docs[0];
        if (first) {
          setMyProvider({
            id: first.id,
            ...(first.data() as Omit<ProviderProfileDoc, 'id'>),
          });
        } else {
          setMyProvider(null);
        }
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'providers(owner)')
    );

    const unsubMyServices = onSnapshot(
      query(collection(db, 'services'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        setMyServices(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CatalogueItem, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'services(owner)')
    );

    const unsubProviderThanks = onSnapshot(
      query(
        collection(db, 'provider_thank_yous'),
        where('providerOwnerId', '==', uid),
        where('status', '==', 'transmitted_to_provider'),
        limit(50)
      ),
      (snap) => {
        setProviderThankYous(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as ProviderThankYouDoc;
          })
        );
      },
      () => setProviderThankYous([])
    );

    const unsubMyPartner = onSnapshot(
      query(collection(db, 'partners'), where('ownerId', '==', uid), limit(5)),
      (snap) => {
        const first = snap.docs[0];
        if (first) {
          setMyPartner({
            id: first.id,
            ...(first.data() as Omit<PartnerProfileDoc, 'id'>),
          });
        } else {
          setMyPartner(null);
        }
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'partners(owner)')
    );

    const unsubMyReferrals = onSnapshot(
      query(collection(db, 'partner_referrals'), where('partnerOwnerId', '==', uid), limit(100)),
      (snap) => {
        setMyReferrals(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerReferralDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'partner_referrals(owner)')
    );

    const unsubClientIdentity = onSnapshot(
      query(collection(db, 'identity_verifications'), where('clientId', '==', uid), limit(60)),
      (snap) => {
        const map: Record<string, IdentityVerificationDoc> = {};
        for (const d of snap.docs) {
          map[d.id] = {
            reservationId: d.id,
            ...(d.data() as Omit<IdentityVerificationDoc, 'reservationId'>),
          };
        }
        setClientIdentityByRes(map);
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'identity_verifications(client)')
    );

    const unsubProviderIdentity = onSnapshot(
      query(collection(db, 'identity_verifications'), where('providerOwnerId', '==', uid), limit(60)),
      (snap) => {
        const map: Record<string, IdentityVerificationDoc> = {};
        for (const d of snap.docs) {
          map[d.id] = {
            reservationId: d.id,
            ...(d.data() as Omit<IdentityVerificationDoc, 'reservationId'>),
          };
        }
        setProviderIdentityByRes(map);
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'identity_verifications(provider)')
    );

    return () => {
      unsubUserPub();
      unsubUserPriv();
      unsubUserPrefs();
      unsubAdminDoc();
      unsubFolders();
      unsubFolderShares();
      unsubMyReviews();
      unsubClientRes();
      unsubProvRes();
      unsubNotifs();
      unsubMyProvider();
      unsubMyServices();
      unsubProviderThanks();
      unsubMyPartner();
      unsubMyReferrals();
      unsubClientIdentity();
      unsubProviderIdentity();
    };
  }, [authUser?.uid, hasFirestoreSession]);

  // Provider private commercial subdocument listener
  useEffect(() => {
    if (!authUser?.uid || !hasFirestoreSession || !myProvider?.id) {
      setMyProviderPrivate(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'providers', myProvider.id, 'private', 'commercial'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          setMyProviderPrivate({
            ownerId: d.ownerId,
            contactEmail: d.contactEmail,
            contactPhone: d.contactPhone,
            payoutChannel: d.payoutChannel,
            payoutNumber: d.payoutNumber || '',
            registrationRef: d.registrationRef,
          });
        }
      },
      (err) =>
        reportFirestoreListenerError(
          err,
          OperationType.GET,
          `providers/${myProvider.id}/private/commercial`
        )
    );
    return () => unsub();
  }, [authUser?.uid, hasFirestoreSession, myProvider?.id]);

  // Active Journey Folder Items, Journal, Private Intention & Expenses subcollection listeners
  useEffect(() => {
    if (!authUser?.uid || !hasFirestoreSession || !selectedFolderId) {
      setFolderItems([]);
      setJournalEntries([]);
      setFolderIntention(null);
      setFolderExpenses([]);
      return;
    }
    const qItems = query(
      collection(db, 'journey_folders', selectedFolderId, 'items'),
      where('ownerId', '==', authUser.uid),
      limit(200)
    );
    const unsubItems = onSnapshot(
      qItems,
      (snap) => {
        setFolderItems(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<JourneyItemDoc, 'id'>),
          }))
        );
      },
      (err) =>
        reportFirestoreListenerError(
          err,
          OperationType.LIST,
          `journey_folders/${selectedFolderId}/items`
        )
    );

    const qJournal = query(
      collection(db, 'journey_folders', selectedFolderId, 'journal'),
      where('ownerId', '==', authUser.uid),
      limit(150)
    );
    const unsubJournal = onSnapshot(
      qJournal,
      (snap) => {
        setJournalEntries(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<JournalEntryDoc, 'id'>),
          }))
        );
      },
      (err) =>
        reportFirestoreListenerError(
          err,
          OperationType.LIST,
          `journey_folders/${selectedFolderId}/journal`
        )
    );

    const unsubIntention = onSnapshot(
      doc(db, 'journey_folders', selectedFolderId, 'private', 'intention'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as any;
          const parsedReasons = Array.isArray(d.reasons)
            ? d.reasons
            : Array.isArray(d.motivations)
            ? d.motivations
            : [];
          const parsedNote = d.freeNote ?? d.personalNote ?? '';
          setFolderIntention({
            folderId: selectedFolderId,
            ownerId: d.ownerId || authUser.uid,
            reasons: parsedReasons,
            freeNote: parsedNote,
            motivations: parsedReasons,
            personalNote: parsedNote,
            reflectionAnswers:
              d.reflectionAnswers && typeof d.reflectionAnswers === 'object'
                ? d.reflectionAnswers
                : {},
            skipped: Boolean(d.skipped),
            updatedAtIso: formatFirestoreIso(d.updatedAt),
          });
        } else {
          setFolderIntention(null);
        }
      },
      () => setFolderIntention(null)
    );

    const qExpenses = query(
      collection(db, 'journey_folders', selectedFolderId, 'expenses'),
      where('ownerId', '==', authUser.uid),
      limit(150)
    );
    const unsubExpenses = onSnapshot(
      qExpenses,
      (snap) => {
        setFolderExpenses(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as FolderExpenseEntry;
          })
        );
      },
      () => setFolderExpenses([])
    );

    return () => {
      unsubItems();
      unsubJournal();
      unsubIntention();
      unsubExpenses();
    };
  }, [authUser?.uid, hasFirestoreSession, selectedFolderId]);

  // Admin global listeners (supports owner admin & delegated admins in `admins/{uid}`)
  useEffect(() => {
    if (!isAdmin) {
      setAdminPilotPartners([]);
      setAdminPilotStocks([]);
      setAllFolders([]);
      setAllReviews([]);
      setAllThankYous([]);
      setAdminsList([]);
      return;
    }

    const u0 = onSnapshot(
      query(collection(db, 'services'), limit(400)),
      (snap) => {
        setAllCatalogueServices(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CatalogueItem, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'services(admin)')
    );

    const u1 = onSnapshot(
      query(collection(db, 'providers'), limit(250)),
      (snap) => {
        setAllProviders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProviderProfileDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'providers(admin)')
    );

    const u2 = onSnapshot(
      query(collection(db, 'reservations'), limit(250)),
      (snap) => {
        setAllReservations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReservationDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'reservations(admin)')
    );

    const uFolders = onSnapshot(
      query(collection(db, 'journey_folders'), limit(200)),
      (snap) => {
        setAllFolders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<JourneyFolderDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'journey_folders(admin)')
    );

    const u3 = onSnapshot(
      query(collection(db, 'cultural_stories'), limit(100)),
      (snap) => {
        setAllStories(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CulturalStoryDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'cultural_stories(admin)')
    );

    const uReviews = onSnapshot(
      query(collection(db, 'traveler_reviews'), limit(150)),
      (snap) => {
        setAllReviews(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as TravelerReviewDoc;
          })
        );
      },
      () => setAllReviews([])
    );

    const uThanks = onSnapshot(
      query(collection(db, 'provider_thank_yous'), limit(150)),
      (snap) => {
        setAllThankYous(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              createdAtIso: raw.createdAtIso || formatFirestoreIso(raw.createdAt),
            } as ProviderThankYouDoc;
          })
        );
      },
      () => setAllThankYous([])
    );

    const uAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(50)),
      (snap) => {
        setAdminsList(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as { email?: string; role?: string }),
          }))
        );
      },
      () => setAdminsList([])
    );

    const u4 = onSnapshot(
      query(collection(db, 'audit_logs'), limit(120)),
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'audit_logs')
    );

    const u5 = onSnapshot(
      query(collection(db, 'partners'), limit(200)),
      (snap) => {
        setAllPartners(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerProfileDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'partners(admin)')
    );

    const u6 = onSnapshot(
      query(collection(db, 'partner_referrals'), limit(250)),
      (snap) => {
        setAllReferrals(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerReferralDoc, 'id'>),
          }))
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'partner_referrals(admin)')
    );

    const u7 = onSnapshot(
      query(collection(db, 'identity_verifications'), limit(150)),
      (snap) => {
        const map: Record<string, IdentityVerificationDoc> = {};
        for (const d of snap.docs) {
          map[d.id] = {
            reservationId: d.id,
            ...(d.data() as Omit<IdentityVerificationDoc, 'reservationId'>),
          };
        }
        setAdminIdentityByRes(map);
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'identity_verifications(admin)')
    );

    const u8 = onSnapshot(
      query(collection(db, 'pilot_partners'), limit(200)),
      (snap) => {
        setAdminPilotPartners(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              updatedAtIso: formatFirestoreIso(raw.updatedAt),
            } as PilotPartnerDoc;
          })
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'pilot_partners(admin)')
    );

    const u9 = onSnapshot(
      query(collection(db, 'pilot_stocks'), limit(200)),
      (snap) => {
        setAdminPilotStocks(
          snap.docs.map((d) => {
            const raw = d.data() as any;
            return {
              id: d.id,
              ...raw,
              updatedAtIso: formatFirestoreIso(raw.updatedAt),
            } as PilotStockDoc;
          })
        );
      },
      (err) => reportFirestoreListenerError(err, OperationType.LIST, 'pilot_stocks(admin)')
    );

    const u10 = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', 'admin-inbox'),
        limit(80)
      ),
      (snap) => {
        setAdminInboxNotifications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationDoc, 'id'>),
          }))
        );
      },
      () => setAdminInboxNotifications([])
    );

    return () => {
      u0();
      u1();
      u2();
      uFolders();
      u3();
      uReviews();
      uThanks();
      uAdmins();
      u4();
      u5();
      u6();
      u7();
      u8();
      u9();
      u10();
    };
  }, [isAdmin]);

  const refreshAdminProviderPrivateMap = useCallback(async () => {
    if (!isAdmin) {
      setAdminProviderPrivateMap({});
      return;
    }
    try {
      const resp = await authorizedFetch('/api/amaro/admin/providers');
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      const list = Array.isArray(data?.providers) ? data.providers : [];
      const nextMap: Record<
        string,
        {
          payoutChannel?: string;
          payoutNumber?: string;
          contactPhone?: string;
          contactEmail?: string;
          registrationRef?: string;
        }
      > = {};
      for (const entry of list) {
        if (entry?.provider?.id && entry?.privateCommercial) {
          nextMap[entry.provider.id] = entry.privateCommercial;
        }
      }
      setAdminProviderPrivateMap(nextMap);
    } catch {
      // Ignore silent background sync error
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void refreshAdminProviderPrivateMap();
      void refreshCommunityPostsServer(true);
    } else {
      setAdminProviderPrivateMap({});
      setAdminInboxNotifications([]);
      setAdminAllCommunityPosts([]);
    }
  }, [isAdmin, allProviders.length, refreshAdminProviderPrivateMap, refreshCommunityPostsServer]);

  // D6: Fetch referral binding and automatically bind signup referral code once after registration
  useEffect(() => {
    if (!authUser?.uid || !hasFirestoreSession) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await authorizedFetch('/api/amaro/auth/my-referral');
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        const binding = {
          referredByCode: data?.referredByCode || null,
          referredPartnerId: data?.referredPartnerId || null,
          locked: Boolean(data?.locked),
        };
        setUserReferralBinding(binding);
        if (binding.locked || !activeReferralCode) return;
        const attemptKey = `${authUser.uid}::${activeReferralCode}`;
        if (referralBindAttemptRef.current === attemptKey) return;
        referralBindAttemptRef.current = attemptKey;
        const bindRes = await authorizedFetch('/api/amaro/auth/bind-referral', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referralCode: activeReferralCode }),
        });
        const bindData = await bindRes.json().catch(() => ({}));
        if (cancelled) return;
        if (bindRes.ok && bindData?.referredByCode) {
          setUserReferralBinding({
            referredByCode: bindData.referredByCode,
            referredPartnerId: bindData.referredPartnerId || null,
            locked: true,
          });
          showToast(
            `Code parrainage ${bindData.referredByCode} associé définitivement à votre compte AMARO.`
          );
        } else if (bindRes.status === 400 || bindRes.status === 404 || bindRes.status === 409) {
          handleReferralCodeChange('');
          if (bindData?.error && String(bindData.error).toLowerCase().includes('auto-parrainage')) {
            showToast(bindData.error);
          }
        }
      } catch {
        // Non-blocking lookup
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser?.uid, hasFirestoreSession, activeReferralCode, handleReferralCodeChange, showToast]);

  const mergedCommunityPosts = useMemo(() => {
    const byId = new Map<string, CommunityPostDoc>();
    for (const p of serverPublicCommunityPosts) {
      if (!p.revoked && p.moderationStatus === 'approved') byId.set(p.id, p);
    }
    for (const p of communityPosts) {
      if (!p.revoked && p.moderationStatus === 'approved') byId.set(p.id, p);
    }
    return Array.from(byId.values()).sort((a, b) =>
      String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''))
    );
  }, [communityPosts, serverPublicCommunityPosts]);

  // Combined Catalogue (Strict public published items only; Bloc 5.8 hides demo unless includeDemoData === true)
  const combinedCatalogue = useMemo(() => {
    const overriddenIds = new Set<string>(publishedServices.map((s) => s.id));
    for (const s of allCatalogueServices) {
      if (s.status !== 'published') {
        overriddenIds.add(s.id);
      }
    }
    const staticDirectories = registryModule?.ALL_PUBLIC_DIRECTORIES || ciDirectory || [];
    const demoDirectory = registryModule?.DEMO_REFERENCE_CATALOGUE || [];
    const mergedPublished = publishedServices.map((s) => {
      const staticMatch = staticDirectories.find((b) => b.id === s.id);
      if (!staticMatch) return s;
      return {
        ...staticMatch,
        ...s,
        siteEditorial: staticMatch.siteEditorial,
      };
    });
    const remainingDirectory = staticDirectories.filter(
      (b) => b.status === 'published' && !overriddenIds.has(b.id)
    );
    const remainingDemo = countrySetting?.includeDemoData
      ? demoDirectory.filter((d) => d.status === 'published' && !overriddenIds.has(d.id))
      : [];

    const seenIds = new Set<string>();
    const seenTitleCity = new Set<string>();
    const uniqueItems: typeof mergedPublished = [];
    for (const item of [...mergedPublished, ...remainingDirectory, ...remainingDemo]) {
      const normKey = `${item.cityId.trim().toLowerCase()}::${item.title.trim().toLowerCase()}`;
      if (seenIds.has(item.id) || seenTitleCity.has(normKey)) {
        continue;
      }
      seenIds.add(item.id);
      seenTitleCity.add(normKey);
      uniqueItems.push(item);
    }
    return uniqueItems;
  }, [allCatalogueServices, ciDirectory, countrySetting?.includeDemoData, publishedServices, registryModule]);

  // Admin-only full catalogue view (includes draft/archived overrides & static drafts so Admin can manage or re-publish hidden items)
  const adminExpandedCatalogue = useMemo(() => {
    if (!isAdmin) return combinedCatalogue;
    const staticDirectories = registryModule?.ALL_PUBLIC_DIRECTORIES || ciDirectory || [];
    const byId = new Map<string, CatalogueItem>();
    for (const item of combinedCatalogue) {
      byId.set(item.id, item);
    }
    for (const b of staticDirectories) {
      if (!byId.has(b.id) && b.status !== 'published') {
        byId.set(b.id, b);
      }
    }
    for (const srv of allCatalogueServices) {
      const staticMatch = staticDirectories.find((b) => b.id === srv.id);
      byId.set(srv.id, {
        ...(staticMatch || {}),
        ...srv,
        siteEditorial: staticMatch?.siteEditorial,
      });
    }
    return Array.from(byId.values());
  }, [allCatalogueServices, ciDirectory, combinedCatalogue, isAdmin, registryModule]);

  // Merged Platform Content (Defaults + Firestore Admin Overrides)
  const platformContentMap = useMemo(() => {
    return {
      ...DEFAULT_PLATFORM_CONTENT,
      ...firestorePlatformContents,
    };
  }, [firestorePlatformContents]);

  // Dynamic Country-Isolated Emergency Numbers (zero Benin fallback on other countries)
  const emergencyNumbers = useMemo<EmergencyNumberEntry[]>(() => {
    if (selectedCountryCode === 'BJ') {
      const docOverride = firestorePlatformContents['numeros_urgence_benin'];
      const rawEmergencyJson = docOverride?.structuredJson || docOverride?.body;
      if (rawEmergencyJson) {
        try {
          const parsed = JSON.parse(rawEmergencyJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        } catch {
          // Fallback to BJ defaults below
        }
      }
      return DEFAULT_EMERGENCY_NUMBERS_BJ;
    }

    const registries = registryModule?.COUNTRIES_REGISTRY || [COTE_DIVOIRE_COUNTRY_DEF];
    const activeDef =
      registries.find((c) => c.code === selectedCountryCode) ||
      registries.find((c) => c.code === 'CI');
    if (activeDef?.emergencyNumbers && activeDef.emergencyNumbers.length > 0) {
      return activeDef.emergencyNumbers.map((em, idx) => ({
        id: `${activeDef.code}-em-${idx}`,
        labelFr: em.serviceFr,
        zoneFr: activeDef.nameFr,
        serviceFr: em.serviceFr,
        serviceEn: em.serviceEn,
        number: em.number,
        source: em.sourceNote,
        verifiedDate: '2026',
        verifiedByOwner: !em.number.includes('vérifier'),
      }));
    }
    return [];
  }, [firestorePlatformContents, registryModule, selectedCountryCode]);

  // Real Local Contribution Total (Bloc 9.6: strictly from paid & verified reservations, never invented)
  const realLocalContributionTotalXof = useMemo(() => {
    const source = isAdmin ? allReservations : clientReservations;
    return source
      .filter((r) => r.paymentStatus === 'succeeded')
      .reduce(
        (acc, r) =>
          acc + Math.max(0, Number(r.localContributionXof ?? r.providerPrice ?? 0)),
        0
      );
  }, [allReservations, clientReservations, isAdmin]);

  // Combined Traveler Reviews for JourneyHubView (approved public + current user's own pending/approved)
  const mergedTravelerReviews = useMemo(() => {
    const map = new Map<string, TravelerReviewDoc>();
    for (const r of approvedReviews) map.set(r.id, r);
    for (const r of myTravelerReviews) map.set(r.id, r);
    return Array.from(map.values());
  }, [approvedReviews, myTravelerReviews]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) || null,
    [folders, selectedFolderId]
  );

  const resumableFolderCandidate = useMemo(() => {
    if (!authUser?.uid || activeFolder || dismissedResumePrompt) return null;
    const candidates = folders.filter(
      (f) => !['archived', 'abandoned', 'expired'].includes(f.status)
    );
    if (candidates.length === 0) return null;
    return (
      candidates.find((f) => f.status === 'active') ||
      candidates.find((f) =>
        ['planning', 'draft', 'coordinating', 'requests_in_progress'].includes(f.status)
      ) ||
      candidates[0]
    );
  }, [activeFolder, authUser?.uid, dismissedResumePrompt, folders]);

  const activeGuidedMeta = useMemo(() => {
    if (authUser?.uid && activeFolder?.id) {
      try {
        const raw = localStorage.getItem(
          getGuidedMetaStorageKey(authUser.uid, activeFolder.id)
        );
        if (raw) {
          const parsed = JSON.parse(raw) as {
            arrivalTime?: string;
            departureTime?: string;
          };
          return {
            arrivalTime:
              parsed.arrivalTime || activeFolder.arrivalFlightTime || '14:30',
            departureTime:
              parsed.departureTime || activeFolder.returnFlightTime || '18:30',
          };
        }
      } catch {
        // ignore storage parse error
      }
      return {
        arrivalTime: activeFolder.arrivalFlightTime || '14:30',
        departureTime: activeFolder.returnFlightTime || '18:30',
      };
    }
    return {
      arrivalTime: guestGuidedDraft.arrivalTime || '14:30',
      departureTime: guestGuidedDraft.departureTime || '18:30',
    };
  }, [
    authUser?.uid,
    activeFolder?.id,
    activeFolder?.arrivalFlightTime,
    activeFolder?.returnFlightTime,
    activeTab,
    guestGuidedDraft.arrivalTime,
    guestGuidedDraft.departureTime,
  ]);

  // Maintain per-UID offline travel vault (Carnet Hors-Ligne) synced with current folder & emergency info
  useEffect(() => {
    if (!authUser?.uid) return;
    if (!activeFolder && emergencyNumbers.length === 0) return;

    const registries = registryModule?.COUNTRIES_REGISTRY || [COTE_DIVOIRE_COUNTRY_DEF];
    const activeCountryObj =
      registries.find((c) => c.code === selectedCountryCode) ||
      registries.find((c) => c.code === 'CI') ||
      COTE_DIVOIRE_COUNTRY_DEF;

    const folderReservations = activeFolder
      ? clientReservations.filter((r) => r.folderId === activeFolder.id)
      : clientReservations;

    const titleById = new Map<string, string>();
    for (const item of combinedCatalogue) {
      titleById.set(item.id, item.title);
    }

    const snapshot = buildOfflineTravelSnapshot({
      uid: authUser.uid,
      countryCode: selectedCountryCode,
      countryName: activeCountryObj.nameFr,
      emergencyNumbers,
      activeFolder,
      folderItems,
      folderReservations,
      resolveServiceTitle: (serviceId) => titleById.get(serviceId) || serviceId,
    });
    saveOfflineTravelSnapshot(authUser.uid, snapshot);
    setOfflineSnapshot(snapshot);
  }, [
    authUser?.uid,
    activeFolder,
    folderItems,
    clientReservations,
    emergencyNumbers,
    selectedCountryCode,
    combinedCatalogue,
    registryModule,
  ]);

  // Smart Dynamic Primary CTA
  const smartJourneyCtaLabel = useMemo(() => {
    if (!authUser || folders.length === 0 || !activeFolder) {
      return 'Créer mon voyage';
    }
    if (activeFolder.status === 'completed') {
      return 'Consulter mon carnet';
    }
    const hasConfirmedBooking = clientReservations.some(
      (r) => r.folderId === activeFolder.id && r.status === 'confirmed'
    );
    if (
      activeFolder.status === 'active' ||
      activeFolder.status === 'fully_confirmed' ||
      hasConfirmedBooking
    ) {
      return 'Suivre mon voyage';
    }
    return 'Continuer mon voyage';
  }, [activeFolder, authUser, clientReservations, folders.length]);

  const handleSmartJourneyCta = useCallback(() => {
    if (!selectedFolderId) {
      setGuestGuidedDraft((prev) =>
        prev.items.length === 0 ? createDefaultGuestGuidedDraft(selectedCountryCode || 'CI') : prev
      );
    }
    setActiveTab('journey');
  }, [selectedCountryCode, selectedFolderId]);

  // Auth Handlers (opens Google + Email/Password + Reset Modal)
  const handleSignIn = useCallback(() => {
    setShowAuthModal(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    const uidToClear = authUser?.uid || lastSignedInUidRef.current;
    clearOfflineTravelSnapshot(uidToClear);
    purgeBrowserDraftsForSession(uidToClear);
    setOfflineSnapshot(null);
    setSelectedFolderIdState('');
    setFolders([]);
    setFolderItems([]);
    setJournalEntries([]);
    setFolderIntention(null);
    setFolderExpenses([]);
    setClientReservations([]);
    setNotifications([]);
    setSessionDraft(null);
    setGuestGuidedDraft(createDefaultGuestGuidedDraft('CI'));
    setDismissedResumePrompt(false);
    setLastValidatedStage(null);
    setLastBrainDiagnostic(null);
    setActiveTab('explorer');
    await signOut(auth);
    showToast('Session déconnectée et brouillons locaux effacés.');
  }, [authUser?.uid, showToast]);

  const createInternalNotification = async (
    recipientId: string,
    kind: NotificationDoc['kind'],
    title: string,
    body: string
  ) => {
    if (!authUser?.uid || !recipientId) return;
    const notifId = makeSafeId('notif');
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        recipientId,
        senderId: authUser.uid,
        kind,
        title: title.slice(0, 155),
        body: body.slice(0, 780),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  const writeAuditLog = async (action: string, targetId: string, summary: string) => {
    if (!authUser?.uid || !isAdmin) return;
    const logId = makeSafeId('audit');
    try {
      await setDoc(doc(db, 'audit_logs', logId), {
        actorId: authUser.uid,
        action: action.slice(0, 115),
        targetId: targetId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || 'global',
        summary: summary.slice(0, 580),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `audit_logs/${logId}`);
    }
  };

  // Materialize Free Assistant Draft Itinerary ONLY when the user explicitly clicks apply
  const handleApplyAssistantDraft = useCallback(
    async (draft: AssistantDraftItinerary) => {
      if (!authUser?.uid || !hasFirestoreSession) {
        try {
          sessionStorage.setItem(
            getScopedPendingAssistantDraftKey(null),
            JSON.stringify(draft)
          );
        } catch {
          // ignore
        }
        setShowAuthModal(true);
        return;
      }

      const loadedCountries = await getCountriesForCode(selectedCountryCode);
      const activeCountryDef =
        loadedCountries.find((c) => c.code === selectedCountryCode) ||
        loadedCountries.find((c) => c.code === 'CI') ||
        loadedCountries[0];
      const primaryCityId =
        draft.preferredCities?.[0] ||
        draft.cities?.[0] ||
        activeCountryDef.cities[0]?.id ||
        'abidjan';
      const defaultDates = getDefaultStayDates(
        Math.max(1, Number(countrySetting?.minBookingAdvanceDays ?? 1)),
        5
      );
      const startDate = draft.startDate || defaultDates.arrivalDate;
      const endDate =
        draft.endDate && draft.endDate > startDate ? draft.endDate : defaultDates.departureDate;
      const daysCount = computeStayInclusiveDays(startDate, endDate);
      const rawTotal = Math.max(
        0,
        Number(draft.estimatedTotalXof || draft.knownBudgetXof || 0)
      );
      const totalBudget =
        rawTotal > 0
          ? Math.round(rawTotal)
          : activeCountryDef.currency === 'XOF' || activeCountryDef.currency === 'XAF'
          ? 250_000
          : 800;
      const dailyBudget = computeAutoDailyBudget(totalBudget, daysCount);
      const rawSteps =
        draft.dailySteps && draft.dailySteps.length > 0
          ? draft.dailySteps
          : draft.steps || [];

      try {
        const resp = await authorizedFetch('/api/amaro/folders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: draft.title.slice(0, 135),
            countryCode: activeCountryDef.code,
            primaryCityId,
            startDate,
            endDate,
            travelersCount: Math.max(1, Math.min(30, Math.round(draft.travelersCount || 2))),
            adultsCount: Math.max(1, Math.min(30, Math.round(draft.travelersCount || 2))),
            childrenCount: 0,
            totalBudget,
            dailyBudget,
            currency: activeCountryDef.currency || 'XOF',
            preferencesNotes: `Proposition Assistant AMARO (${draft.summary || draft.intentionSummary || 'Découverte'})`.slice(
              0,
              950
            ),
          }),
        });
        const folderRes = await resp.json().catch(() => ({}));
        if (!resp.ok || !folderRes?.folder?.id) {
          showToast(
            folderRes?.error ||
              'Impossible de créer le dossier depuis cette proposition d’itinéraire.'
          );
          return;
        }
        const folderId = String(folderRes.folder.id);

        for (const step of rawSteps) {
          if ((step as any).isFreeTimeBlock || !step.serviceId) continue;
          const itemId = makeSafeId('step');
          const [hh, mm] = (step.startTime || '09:00').split(':').map(Number);
          const endTotal = ((hh || 9) * 60 + (mm || 0) + (step.durationMinutes || 90)) % 1440;
          const endTime =
            step.endTime ||
            `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(
              endTotal % 60
            ).padStart(2, '0')}`;
          const cost =
            step.priceKnown !== false
              ? Math.max(0, Number(step.priceAmount || (step as any).estimatedCostXof || 0))
              : 0;

          await setDoc(doc(db, 'journey_folders', folderId, 'items', itemId), {
            folderId,
            ownerId: authUser.uid,
            serviceId: step.serviceId,
            providerId: step.providerId || 'dir-assistant',
            serviceTitle: step.serviceTitle.slice(0, 155),
            category: step.category,
            cityId: step.cityId,
            date: step.date || startDate,
            startTime: step.startTime || '09:00',
            endTime,
            durationMinutes: Math.max(15, Math.round(step.durationMinutes || 90)),
            estimatedCost: cost,
            currency: activeCountryDef.currency || 'XOF',
            stage: 'envisaged',
            notes: (step.notes || '').slice(0, 580),
            hasPriceToVerify: Boolean(step.hasPriceToVerify),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        setSelectedFolderId(folderId);
        setDismissedResumePrompt(true);
        setSessionDraft(null);
        try {
          sessionStorage.removeItem(getScopedPendingAssistantDraftKey(authUser.uid));
          sessionStorage.removeItem(getScopedPendingAssistantDraftKey(null));
        } catch {
          // ignore
        }
        setActiveTab('journey');
        showToast(
          'Votre proposition d’itinéraire a été transformée en dossier de voyage modifiable.'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'journey_folders');
      }
    },
    [
      authUser?.uid,
      countrySetting?.minBookingAdvanceDays,
      hasFirestoreSession,
      selectedCountryCode,
      setSelectedFolderId,
      showToast,
    ]
  );

  // Create a server-validated folder ONLY when user actively submits an action requiring a folder
  const ensureActiveFolderId = async (): Promise<string> => {
    if (activeFolder?.id && activeFolder.status !== 'archived') return activeFolder.id;
    if (!authUser?.uid) throw new Error('Non authentifié');

    const loadedCountries = await getCountriesForCode(selectedCountryCode);
    const activeCountryDef =
      loadedCountries.find((c) => c.code === selectedCountryCode) ||
      loadedCountries.find((c) => c.code === 'CI') ||
      loadedCountries[0];

    const defaultDates = getDefaultStayDates(
      Math.max(1, Number(countrySetting?.minBookingAdvanceDays ?? 1)),
      6
    );
    const totalBudget =
      userSavedPrefs?.preferredStanding === 'haut_de_gamme' ? 600_000 : 300_000;
    const daysCount = computeStayInclusiveDays(
      defaultDates.arrivalDate,
      defaultDates.departureDate
    );
    const dailyBudget = computeAutoDailyBudget(totalBudget, daysCount);

    const resp = await authorizedFetch('/api/amaro/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `Mon Séjour — ${activeCountryDef.nameFr}`,
        countryCode: activeCountryDef.code,
        primaryCityId: activeCountryDef.cities[0]?.id || 'abidjan',
        startDate: defaultDates.arrivalDate,
        endDate: defaultDates.departureDate,
        travelersCount: 2,
        adultsCount: 2,
        childrenCount: 0,
        totalBudget,
        dailyBudget,
        currency: activeCountryDef.currency || 'XOF',
        preferencesNotes: userSavedPrefs?.dietaryNotes
          ? `Préférences enregistrées : ${userSavedPrefs.dietaryNotes}`.slice(0, 950)
          : 'Dossier ouvert sur sélection de prestation',
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.folder?.id) {
      const errMsg = data?.error || 'Impossible de créer ce dossier de voyage.';
      showToast(errMsg);
      throw new Error(errMsg);
    }
    const newFolderId = String(data.folder.id);
    setSelectedFolderId(newFolderId);
    setDismissedResumePrompt(true);
    return newFolderId;
  };

  // Journey Folder Handlers
  const handleCreateFolder = async (payload: {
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
  }) => {
    if (!authUser?.uid) return;
    try {
      const resp = await authorizedFetch('/api/amaro/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.folder?.id) {
        showToast(data?.error || 'Impossible de créer ce dossier de voyage.');
        return;
      }
      setSelectedFolderId(String(data.folder.id));
      setDismissedResumePrompt(true);
      showToast(
        data.folder.isUrgent
          ? 'Dossier créé (départ imminent < 72 h : équipe AMARO prévenue).'
          : 'Dossier de Voyage créé et synchronisé.'
      );
    } catch {
      showToast('Erreur réseau lors de la création du dossier de voyage.');
    }
  };

  const handleUpdateFolderBudget = async (
    folderId: string,
    totalBudget: number,
    dailyBudget: number,
    preferencesNotes: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            totalBudget,
            dailyBudget,
            preferencesNotes: preferencesNotes.slice(0, 950),
          }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const msg = data?.error || 'Budget invalide pour ce dossier.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      showToast('Plafond budgétaire enregistré et vérifié.');
      return { ok: true };
    } catch {
      const msg = 'Erreur réseau lors de la mise à jour du budget.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleUpdateFolderStatus = async (
    folderId: string,
    status: JourneyFolderDoc['status']
  ) => {
    const targetFolder = folders.find((f) => f.id === folderId);
    const hasValidatedPayment = Boolean(
      targetFolder &&
        (targetFolder.status === 'paid' ||
          clientReservations.some(
            (r) => r.folderId === folderId && r.paymentStatus === 'succeeded'
          ))
    );
    if ((status === 'active' || status === 'completed') && !hasValidatedPayment) {
      showToast('Paiement validé requis avant d’accéder au Carnet de voyage.');
      return;
    }
    try {
      await updateDoc(doc(db, 'journey_folders', folderId), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'completed'
          ? 'Voyage marqué comme terminé : votre Carnet Souvenir et vos avis post-séjour sont disponibles.'
          : status === 'active'
          ? 'Voyage passé en statut « En cours ».'
          : 'Statut du dossier mis à jour.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `journey_folders/${folderId}`);
    }
  };

  const handleUpdateFolderDatesOrCity = async (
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
  ) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Dates ou voyageurs invalides pour ce dossier.');
        return;
      }
      showToast('Dates, ville d’arrivée et voyageurs enregistrés dans votre dossier.');
    } catch {
      showToast('Erreur réseau lors de l’enregistrement des dates.');
    }
  };

  const handleConfirmFolderRecap = async (
    folderId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!authUser?.uid) {
      return { ok: false, error: 'Connectez-vous pour valider votre récapitulatif.' };
    }
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}/confirm-recap`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const msg =
          data?.error ||
          'Complétez votre arrivée et votre hébergement avant de valider le récapitulatif.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      showToast('Récapitulatif validé : le paiement des frais de dossier est maintenant débloqué.');
      return { ok: true };
    } catch {
      const msg = 'Erreur réseau lors de la validation du récapitulatif.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleAdminListFolders = useCallback(async () => {
    if (!isAdmin) return { ok: false, folders: [] as any[], error: 'Réservé administrateur.' };
    try {
      const resp = await authorizedFetch('/api/amaro/admin/folders');
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, folders: [], error: data?.error || 'Chargement impossible.' };
      }
      return {
        ok: true,
        folders: Array.isArray(data?.folders) ? data.folders : [],
      };
    } catch {
      return { ok: false, folders: [], error: 'Erreur réseau.' };
    }
  }, [isAdmin]);

  const handleAdminCleanupSelectedFolders = useCallback(
    async (folderIds: string[], _deleteReservations = true) => {
      if (!isAdmin) {
        return { ok: false, deletedFoldersCount: 0, deletedReservationsCount: 0, skipped: [] as Array<{ folderId: string; reason: string }>, error: 'Réservé administrateur.' };
      }
      try {
        const resp = await authorizedFetch('/api/amaro/admin/folders/cleanup-selected', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderIds, confirmCleanup: true }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data?.error || 'Nettoyage impossible.');
          return {
            ok: false,
            deletedFoldersCount: 0,
            deletedReservationsCount: 0,
            error: data?.error || 'Nettoyage impossible.',
          };
        }
        const deletedList: string[] = Array.isArray(data?.deleted) ? data.deleted : [];
        const skippedList: Array<{ folderId: string; reason: string }> = Array.isArray(data?.skipped)
          ? data.skipped
          : [];
        showToast(
          skippedList.length > 0
            ? `${deletedList.length} dossier(s) supprimé(s) · ${skippedList.length} ignoré(s).`
            : `${deletedList.length} dossier(s) et leurs éléments associés supprimés.`
        );
        return {
          ok: true,
          deletedFoldersCount: deletedList.length,
          deletedReservationsCount: deletedList.length,
          skipped: skippedList,
        };
      } catch {
        return {
          ok: false,
          deletedFoldersCount: 0,
          deletedReservationsCount: 0,
          error: 'Erreur réseau.',
        };
      }
    },
    [isAdmin, showToast]
  );

  // Côte d'Ivoire Accueil Social Feed Handlers (Publications, Photos, J'aime, Commentaires)
  const handleCreateCommunityPost = async (payload: {
    cityId: string;
    siteOrPlace: string;
    title: string;
    content: string;
    photoDataUrl: string;
  }): Promise<boolean> => {
    if (!authUser?.uid || !hasFirestoreSession) {
      showToast('Connectez-vous avec un compte vérifié pour publier un partage.');
      setShowAuthModal(true);
      return false;
    }
    const postId = makeSafeId('post');
    const authorName = (
      userPublic?.displayName ||
      authUser.displayName ||
      authUser.email?.split('@')[0] ||
      'Voyageur AMARO'
    ).slice(0, 95);
    try {
      await setDoc(doc(db, 'community_posts', postId), {
        authorId: authUser.uid,
        authorName,
        countryCode: 'CI',
        cityId: payload.cityId || 'abidjan',
        siteOrPlace: payload.siteOrPlace.trim().slice(0, 140),
        title: payload.title.trim().slice(0, 160),
        content: payload.content.trim().slice(0, 2000),
        photoDataUrl: payload.photoDataUrl || '',
        likesCount: 0,
        commentsCount: 0,
        moderationStatus: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Votre publication a été ajoutée à l’accueil Côte d’Ivoire.');
      return true;
    } catch {
      showToast('Impossible de publier pour le moment. Vérifiez votre connexion ou la taille de la photo.');
      return false;
    }
  };

  const handleTogglePostLike = async (postId: string, currentlyLiked: boolean) => {
    if (!authUser?.uid || !hasFirestoreSession) {
      showToast('Connectez-vous pour aimer une publication.');
      setShowAuthModal(true);
      return;
    }
    const uid = authUser.uid;
    const postRef = doc(db, 'community_posts', postId);
    const likeRef = doc(db, 'community_posts', postId, 'likes', uid);
    try {
      const batch = writeBatch(db);
      if (currentlyLiked) {
        batch.delete(likeRef);
        batch.update(postRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(likeRef, {
          postId,
          userId: uid,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setLikedPostIds((prev) => ({
        ...prev,
        [postId]: !currentlyLiked,
      }));
    } catch {
      showToast('Action « J’aime » indisponible pour le moment.');
    }
  };

  const handleLoadPostComments = useCallback((postId: string) => {
    if (!postId || commentUnsubsRef.current[postId]) return;
    // Cap concurrent active comment listeners (max 5) to bound mobile memory and read churn
    if (commentListenerOrderRef.current.length >= 5) {
      const oldestPostId = commentListenerOrderRef.current.shift();
      if (oldestPostId && commentUnsubsRef.current[oldestPostId]) {
        commentUnsubsRef.current[oldestPostId]();
        delete commentUnsubsRef.current[oldestPostId];
      }
    }
    commentListenerOrderRef.current.push(postId);

    const qComments = query(
      collection(db, 'community_posts', postId, 'comments'),
      where('moderationStatus', '==', 'approved'),
      limit(50)
    );
    commentUnsubsRef.current[postId] = onSnapshot(
      qComments,
      (snap) => {
        const list = snap.docs.map((d) => {
          const raw = d.data() as any;
          return {
            id: d.id,
            postId: String(raw.postId || postId),
            authorId: String(raw.authorId || ''),
            authorName: String(raw.authorName || 'Voyageur AMARO'),
            text: String(raw.text || ''),
            moderationStatus: raw.moderationStatus === 'rejected' ? 'rejected' : 'approved',
            createdAtIso: formatFirestoreIso(raw.createdAt),
          } as CommunityCommentDoc;
        });
        list.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
        setCommentsByPostId((prev) => ({
          ...prev,
          [postId]: list,
        }));
      },
      (err) =>
        reportFirestoreListenerError(
          err,
          OperationType.LIST,
          `community_posts/${postId}/comments`
        )
    );
  }, []);

  const handleAddPostComment = async (postId: string, text: string): Promise<boolean> => {
    if (!authUser?.uid || !hasFirestoreSession) {
      showToast('Connectez-vous pour commenter cette publication.');
      setShowAuthModal(true);
      return false;
    }
    const cleanText = text.trim().slice(0, 800);
    if (!cleanText) return false;
    handleLoadPostComments(postId);
    const commentId = makeSafeId('cmt');
    const authorName = (
      userPublic?.displayName ||
      authUser.displayName ||
      authUser.email?.split('@')[0] ||
      'Voyageur AMARO'
    ).slice(0, 95);
    const postRef = doc(db, 'community_posts', postId);
    const commentRef = doc(db, 'community_posts', postId, 'comments', commentId);
    try {
      const batch = writeBatch(db);
      batch.set(commentRef, {
        postId,
        authorId: authUser.uid,
        authorName,
        text: cleanText,
        moderationStatus: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(postRef, {
        commentsCount: increment(1),
        lastCommentId: commentId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('Commentaire ajouté.');
      return true;
    } catch {
      showToast('Impossible d’envoyer votre commentaire pour le moment.');
      return false;
    }
  };

  const handleReportCommunityPost = async (postId: string, reason: string): Promise<boolean> => {
    if (!authUser?.uid || !hasFirestoreSession) {
      showToast('Connectez-vous pour signaler une publication.');
      setShowAuthModal(true);
      return false;
    }
    const cleanReason = reason.trim().slice(0, 400);
    if (cleanReason.length < 3) {
      showToast('Précisez brièvement la raison du signalement.');
      return false;
    }
    try {
      await setDoc(doc(db, 'community_posts', postId, 'reports', authUser.uid), {
        postId,
        reporterId: authUser.uid,
        reason: cleanReason,
        createdAt: serverTimestamp(),
      });
      showToast('Signalement enregistré. L’équipe de modération AMARO va l’examiner.');
      return true;
    } catch {
      showToast('Vous avez déjà signalé cette publication ou le signalement est indisponible.');
      return false;
    }
  };

  const handleDeleteCommunityPost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'community_posts', postId));
      if (commentUnsubsRef.current[postId]) {
        commentUnsubsRef.current[postId]();
        delete commentUnsubsRef.current[postId];
      }
      showToast('Publication retirée.');
    } catch {
      showToast('Suppression impossible pour cette publication.');
    }
  };

  const handleDeleteFolder = async (
    folderId: string
  ): Promise<{ deletedFolderTitle: string; deletedReservationsCount: number } | null> => {
    if (!authUser?.uid) {
      showToast('Veuillez vous connecter pour supprimer un dossier.');
      return null;
    }
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}`,
        { method: 'DELETE' }
      );
      const data: any = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(
          data?.error ||
            'Suppression du dossier impossible pour le moment.'
        );
        return null;
      }

      const deletedResIds = new Set(
        clientReservations
          .filter((r) => r.folderId === folderId)
          .map((r) => r.id)
      );
      const remainingFolders = folders.filter((f) => f.id !== folderId);
      setFolders(remainingFolders);
      setClientReservations((prev) =>
        prev.filter((r) => r.folderId !== folderId)
      );
      if (selectedFolderId === folderId || remainingFolders.length === 0) {
        setFolderItems([]);
        setJournalEntries([]);
        setFolderExpenses([]);
        setFolderIntention(null);
      }
      setFolderShares((prev) => prev.filter((s) => s.folderId !== folderId));
      setClientIdentityByRes((prev) => {
        const next = { ...prev };
        for (const id of deletedResIds) {
          delete next[id];
        }
        return next;
      });

      const nextFolderId = remainingFolders[0]?.id || '';
      setSelectedFolderId(nextFolderId);

      const deletedFolderTitle = String(
        data?.deletedFolderTitle || 'Dossier de voyage'
      );
      const deletedReservationsCount = Number(
        data?.deletedReservationsCount || deletedResIds.size
      );
      showToast(
        `Dossier « ${deletedFolderTitle} » supprimé (${deletedReservationsCount} réservation(s) nettoyée(s)).`
      );
      return { deletedFolderTitle, deletedReservationsCount };
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Erreur réseau lors de la suppression du dossier.'
      );
      return null;
    }
  };

  // Duplicate Folder as Reusable Template (Bloc 6.2)
  const handleDuplicateFolderAsTemplate = async (sourceFolder: JourneyFolderDoc) => {
    if (!authUser?.uid) return;
    const newFolderId = makeSafeId('folder-tpl');
    try {
      await setDoc(doc(db, 'journey_folders', newFolderId), {
        ownerId: authUser.uid,
        title: `Copie modèle — ${sourceFolder.title}`.slice(0, 135),
        countryCode: sourceFolder.countryCode || 'CI',
        primaryCityId: sourceFolder.primaryCityId || 'abidjan',
        startDate: sourceFolder.startDate,
        endDate: sourceFolder.endDate,
        travelersCount: sourceFolder.travelersCount || 2,
        totalBudget: sourceFolder.totalBudget || 300_000,
        dailyBudget: sourceFolder.dailyBudget || 45_000,
        currency: sourceFolder.currency || 'XOF',
        preferencesNotes: (sourceFolder.preferencesNotes || '').slice(0, 950),
        status: 'planning',
        dossierFeeStatus: 'pending',
        templateSourceFolderId: sourceFolder.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const itemsSnap = await getDocs(
        query(
          collection(db, 'journey_folders', sourceFolder.id, 'items'),
          where('ownerId', '==', authUser.uid)
        )
      );
      for (const itemDoc of itemsSnap.docs) {
        const d = itemDoc.data() as any;
        const copyId = makeSafeId('step');
        await setDoc(doc(db, 'journey_folders', newFolderId, 'items', copyId), {
          folderId: newFolderId,
          ownerId: authUser.uid,
          serviceId: d.serviceId,
          providerId: d.providerId,
          serviceTitle: d.serviceTitle,
          category: d.category,
          cityId: d.cityId,
          date: d.date,
          startTime: d.startTime,
          endTime: d.endTime,
          durationMinutes: d.durationMinutes,
          estimatedCost: d.estimatedCost,
          currency: d.currency,
          stage: 'envisaged',
          notes: d.notes || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setSelectedFolderId(newFolderId);
      showToast('Itinéraire dupliqué comme nouveau modèle de voyage (sans réservations liées).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `journey_folders/${newFolderId}`);
    }
  };

  // Private Folder Intention Save (Bloc 6.1 & 9.4)
  const handleSaveFolderIntention = async (payload: {
    motivations: string[];
    personalNote: string;
    skipped: boolean;
  }) => {
    if (!authUser?.uid || !selectedFolderId) return;
    const ref = doc(db, 'journey_folders', selectedFolderId, 'private', 'intention');
    try {
      await setDoc(
        ref,
        {
          folderId: selectedFolderId,
          ownerId: authUser.uid,
          motivations: payload.motivations.slice(0, 8),
          personalNote: payload.personalNote.slice(0, 900),
          skipped: Boolean(payload.skipped),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      showToast(
        payload.skipped
          ? 'Étape d’intention passée librement.'
          : 'Votre intention personnelle de voyage a été enregistrée en privé.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `journey_folders/${selectedFolderId}/private/intention`
      );
    }
  };

  // On-Site Expense Entry Save (Server-validated Bloc 6.1)
  const handleAddFolderExpense = async (payload: {
    label: string;
    category: ServiceCategory;
    amount: number;
    currency: CurrencyCode;
    date: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!authUser?.uid || !selectedFolderId) {
      return { ok: false, error: 'Sélectionnez un dossier de voyage pour enregistrer une dépense.' };
    }
    try {
      const resp = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(selectedFolderId)}/expenses`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const msg = data?.error || 'Impossible d’enregistrer cette dépense.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      showToast('Dépense sur place ajoutée au suivi budgétaire.');
      return { ok: true };
    } catch {
      const msg = 'Erreur réseau lors de l’ajout de la dépense.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  // Read-Only Folder Share Link Create & Revoke (Bloc 6.1)
  const handleCreateFolderShare = async (folderId: string) => {
    if (!authUser?.uid) return;
    const targetFolder = folders.find((f) => f.id === folderId);
    if (!targetFolder) return;
    const shareId = makeSafeId('shr');
    const summaryLines = folderItems.map(
      (it) =>
        `• ${it.date} (${it.startTime}) — ${it.serviceTitle} [${it.cityId}, ${it.category}]`
    );
    const snapshotSummary = (
      summaryLines.length > 0
        ? summaryLines.join('\n')
        : `${targetFolder.title} (${targetFolder.startDate} → ${targetFolder.endDate}) — Étapes en cours de préparation.`
    ).slice(0, 5800);
    const publicSnapshotJson = JSON.stringify({
      steps: folderItems.map((it) => ({
        date: it.date,
        startTime: it.startTime,
        cityId: it.cityId,
        category: it.category,
        serviceTitle: it.serviceTitle,
      })),
    });

    try {
      await setDoc(doc(db, 'folder_shares', shareId), {
        folderId: targetFolder.id,
        ownerId: authUser.uid,
        folderTitle: targetFolder.title.slice(0, 135),
        startDate: targetFolder.startDate,
        endDate: targetFolder.endDate,
        primaryCityId: targetFolder.primaryCityId,
        snapshotSummary,
        publicSnapshotJson: publicSnapshotJson.slice(0, 18_000),
        revoked: false,
        suggestions: [],
        createdAtIso: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Lien de partage en lecture seule généré (révocable en un clic).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `folder_shares/${shareId}`);
    }
  };

  const handleRevokeFolderShare = async (shareId: string) => {
    try {
      await updateDoc(doc(db, 'folder_shares', shareId), {
        revoked: true,
        updatedAt: serverTimestamp(),
      });
      showToast('Lien de partage révoqué immédiatement.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `folder_shares/${shareId}`);
    }
  };

  // Post-Stay Verified Traveler Review (server-enforced confirmed & completed stay)
  const handleSubmitTravelerReview = async (payload: {
    reservation: ReservationDoc;
    rating: number;
    comment: string;
  }) => {
    if (!authUser?.uid) return;
    try {
      const resp = await authorizedFetch('/api/amaro/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationId: payload.reservation.id,
          rating: Math.max(1, Math.min(5, Math.round(payload.rating))),
          comment: payload.comment.slice(0, 1900),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible de déposer cet avis.');
        return;
      }
      if (data?.review) {
        const saved = data.review as TravelerReviewDoc;
        setMyTravelerReviews((prev) => {
          const rest = prev.filter((item) => item.id !== saved.id);
          return [saved, ...rest];
        });
      }
      showToast('Votre avis « Séjour vérifié » a été transmis à la modération AMARO.');
    } catch {
      showToast('Erreur réseau lors de l’envoi de votre avis vérifié.');
    }
  };

  const handleSendProviderThankYou = async (payload: {
    reservation: ReservationDoc;
    message: string;
  }) => {
    if (!authUser?.uid) return;
    const tyId = makeSafeId('thx');
    const senderLabel = (
      userPublic?.displayName ||
      authUser.displayName ||
      'Voyageur AMARO'
    ).slice(0, 95);
    try {
      await setDoc(doc(db, 'provider_thank_yous', tyId), {
        reservationId: payload.reservation.id,
        serviceId: payload.reservation.serviceId,
        serviceTitle: payload.reservation.serviceTitle.slice(0, 155),
        providerId: payload.reservation.providerId,
        providerOwnerId: payload.reservation.providerOwnerId,
        clientId: authUser.uid,
        senderId: authUser.uid,
        clientDisplayName: senderLabel,
        senderName: senderLabel,
        message: payload.message.slice(0, 1100),
        status: 'pending_admin',
        createdAtIso: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        'Votre message privé de remerciement a été enregistré pour transmission au prestataire.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `provider_thank_yous/${tyId}`);
    }
  };

  // Add Service to Journey Folder (or Guest Guided Draft) with Server-Side Amaro Journey Brain Validation
  const handleAddServiceToJourney = async (
    item: CatalogueItem,
    date: string,
    startTime: string,
    notes: string,
    extras?: ExplorerBookingExtras
  ): Promise<boolean> => {
    const existingForValidation = authUser?.uid ? folderItems : guestGuidedDraft.items;

    const brainRes = await fetch('/api/amaro/brain/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(authUser?.uid && activeFolder?.id ? { folderId: activeFolder.id } : {}),
        folderStartDate: authUser?.uid ? activeFolder?.startDate : guestGuidedDraft.arrivalDate,
        folderEndDate: authUser?.uid ? activeFolder?.endDate : guestGuidedDraft.departureDate,
        arrivalFlightTime: activeGuidedMeta.arrivalTime,
        returnFlightTime: activeGuidedMeta.departureTime,
        travelersCount: authUser?.uid
          ? activeFolder?.travelersCount
          : guestGuidedDraft.travelersCount,
        ...(extras?.shoppingDeliveryMode
          ? { shoppingDeliveryMode: extras.shoppingDeliveryMode }
          : {}),
        ...(extras?.shoppingAddress ? { shoppingAddress: extras.shoppingAddress } : {}),
        ...(extras?.dropoffLocation ? { dropoffLocation: extras.dropoffLocation } : {}),
        existingItems: existingForValidation,
        candidate: {
          serviceId: item.id,
          providerId: item.providerId,
          serviceTitle: item.title,
          category: item.category,
          cityId: item.cityId,
          date,
          ...(extras?.checkOutDate ? { checkOutDate: extras.checkOutDate } : {}),
          ...(extras?.transportScope ? { transportScope: extras.transportScope } : {}),
          startTime,
          durationMinutes: item.durationMinutes,
        },
      }),
    });
    const brainData = await brainRes.json();

    if (!brainData.valid) {
      setLastBrainDiagnostic(brainData);
      const conflictMsg =
        brainData.conflicts?.[0] || 'Conflit détecté par Amaro Journey Brain.';
      showToast(conflictMsg);
      setLastExplorerAddition({
        serviceId: item.id,
        serviceTitle: item.title,
        category: item.category,
        cityId: item.cityId,
        date,
        startTime,
        endTime: String(brainData.computedEndTime || startTime),
        success: false,
        message: conflictMsg,
        conflicts: Array.isArray(brainData.conflicts) ? brainData.conflicts : [conflictMsg],
        addedAtNonce: Date.now(),
      });
      return false;
    }
    setLastBrainDiagnostic(null);

    const computedEstimatedCost =
      typeof extras?.estimatedCost === 'number'
        ? Math.max(0, extras.estimatedCost)
        : item.priceKnown === false
        ? 0
        : Math.max(0, Number(item.priceAmount));

    const itemId = makeSafeId('step');

    if (!authUser?.uid) {
      const guestItem: JourneyItemDoc = {
        id: itemId,
        folderId: 'guest-draft',
        ownerId: 'guest',
        serviceId: item.id,
        providerId: item.providerId,
        serviceTitle: item.title.slice(0, 155),
        category: item.category,
        cityId: item.cityId,
        date,
        startTime,
        endTime: String(brainData.computedEndTime || '12:00'),
        durationMinutes: Math.max(0, Math.round(item.durationMinutes)),
        estimatedCost: computedEstimatedCost,
        currency: (item.currency || 'XOF') as CurrencyCode,
        stage: 'envisaged',
        notes: notes.slice(0, 580),
        ...(extras?.selectedOffers && extras.selectedOffers.length > 0
          ? { selectedOffersJson: JSON.stringify(extras.selectedOffers).slice(0, 3900) }
          : {}),
        ...(typeof extras?.hasPriceToVerify === 'boolean'
          ? { hasPriceToVerify: extras.hasPriceToVerify }
          : {}),
        ...(extras?.checkOutDate ? { checkOutDate: extras.checkOutDate.slice(0, 20) } : {}),
        ...(extras?.transportScope ? { transportScope: extras.transportScope } : {}),
        ...(extras?.pickupLocation
          ? { pickupLocation: extras.pickupLocation.slice(0, 195) }
          : {}),
        ...(extras?.dropoffLocation
          ? { dropoffLocation: extras.dropoffLocation.slice(0, 195) }
          : {}),
      };
      handleUpdateGuestDraft((prev) => ({
        ...prev,
        items: [...prev.items, guestItem],
      }));
      const successMsg = brainData.warnings?.length
        ? `Étape validée (${startTime}) avec vigilance trajet : ${brainData.warnings[0]}`
        : `Ajouté au ${date} à ${startTime}. Retour à votre dossier de voyage.`;
      showToast(successMsg);
      setLastExplorerAddition(null);
      setExplorerJump(null);
      // A2: Return automatically to the journey dossier showing validated step & next chronological step
      setLastValidatedStage({ category: item.category, nonce: Date.now() });
      setForceAgendaSubTabNonce((n) => n + 1);
      setActiveTab('journey');
      return true;
    }

    const folderId = await ensureActiveFolderId();
    try {
      await setDoc(doc(db, 'journey_folders', folderId, 'items', itemId), {
        folderId,
        ownerId: authUser.uid,
        serviceId: item.id,
        providerId: item.providerId,
        serviceTitle: item.title.slice(0, 155),
        category: item.category,
        cityId: item.cityId,
        date,
        startTime,
        endTime: String(brainData.computedEndTime || '12:00'),
        durationMinutes: Math.max(0, Math.round(item.durationMinutes)),
        estimatedCost: computedEstimatedCost,
        currency: item.currency,
        stage: 'envisaged',
        notes: notes.slice(0, 580),
        ...(extras?.selectedOffers && extras.selectedOffers.length > 0
          ? { selectedOffersJson: JSON.stringify(extras.selectedOffers).slice(0, 3900) }
          : {}),
        ...(typeof extras?.hasPriceToVerify === 'boolean'
          ? { hasPriceToVerify: extras.hasPriceToVerify }
          : {}),
        ...(extras?.checkOutDate ? { checkOutDate: extras.checkOutDate.slice(0, 20) } : {}),
        ...(extras?.transportScope ? { transportScope: extras.transportScope } : {}),
        ...(extras?.pickupLocation
          ? { pickupLocation: extras.pickupLocation.slice(0, 195) }
          : {}),
        ...(extras?.dropoffLocation
          ? { dropoffLocation: extras.dropoffLocation.slice(0, 195) }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const successMsg = brainData.warnings?.length
        ? `Étape validée (${startTime}) avec vigilance trajet : ${brainData.warnings[0]}`
        : `Ajouté au ${date} à ${startTime}. Retour à votre dossier de voyage.`;
      showToast(successMsg);
      setLastExplorerAddition(null);
      setExplorerJump(null);
      // A2: Return automatically to the journey dossier showing validated step & next chronological step
      setLastValidatedStage({ category: item.category, nonce: Date.now() });
      setForceAgendaSubTabNonce((n) => n + 1);
      setActiveTab('journey');
      return true;
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `journey_folders/${folderId}/items/${itemId}`
      );
      return false;
    }
  };

  const handleUpdateJourneyItem = async (
    item: JourneyItemDoc,
    nextDate: string,
    nextStartTime: string,
    nextNotes: string,
    extras?: {
      checkOutDate?: string;
      pickupLocation?: string;
      dropoffLocation?: string;
    }
  ) => {
    if (!selectedFolderId) return;
    const otherItems = folderItems.filter((it) => it.id !== item.id);
    const nextCheckOut = extras?.checkOutDate ?? item.checkOutDate;
    if (item.category === 'accommodation' && nextCheckOut && nextCheckOut <= nextDate) {
      showToast('La date de départ de l’hébergement doit être postérieure à l’arrivée.');
      return;
    }

    const brainRes = await fetch('/api/amaro/brain/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderId: selectedFolderId,
        excludeItemId: item.id,
        folderStartDate: activeFolder?.startDate,
        folderEndDate: activeFolder?.endDate,
        arrivalFlightTime: activeGuidedMeta.arrivalTime,
        returnFlightTime: activeGuidedMeta.departureTime,
        travelersCount: activeFolder?.travelersCount,
        existingItems: otherItems,
        candidate: {
          id: item.id,
          serviceId: item.serviceId,
          providerId: item.providerId,
          serviceTitle: item.serviceTitle,
          category: item.category,
          cityId: item.cityId,
          date: nextDate,
          startTime: nextStartTime,
          checkOutDate: nextCheckOut,
          durationMinutes: item.durationMinutes,
        },
      }),
    });
    const brainData = await brainRes.json();

    if (!brainData.valid) {
      setLastBrainDiagnostic(brainData);
      showToast(
        brainData.conflicts?.[0] ||
          'Modification bloquée par Amaro Journey Brain (conflit horaire ou changement de ville).'
      );
      return;
    }
    setLastBrainDiagnostic(null);

    if (item.category === 'transport') {
      const linkedTransportRes = clientReservations.find(
        (r) =>
          r.folderId === selectedFolderId &&
          r.serviceId === item.serviceId &&
          r.category === 'transport' &&
          !['cancelled', 'refunded', 'rejected'].includes(r.status)
      );
      if (linkedTransportRes) {
        const isConfirmed =
          linkedTransportRes.coordinationStatus === 'confirmed' ||
          ['accepted', 'awaiting_payment', 'alternative_proposed', 'confirmed'].includes(
            linkedTransportRes.status
          ) ||
          linkedTransportRes.paymentStatus === 'succeeded';
        if (isConfirmed) {
          showToast(
            'Ce transport est déjà confirmé : envoyez une demande de modification depuis l’onglet Réservations.'
          );
          return;
        }
        const transportResp = await handleClientUpdateTransportDetails(linkedTransportRes.id, {
          scheduledDate: nextDate,
          scheduledTime: nextStartTime,
          pickupLocation:
            extras?.pickupLocation !== undefined
              ? extras.pickupLocation
              : item.pickupLocation || '',
          dropoffLocation:
            extras?.dropoffLocation !== undefined
              ? extras.dropoffLocation
              : item.dropoffLocation || '',
        });
        if (!transportResp.ok) return;
      }
    }

    try {
      await updateDoc(doc(db, 'journey_folders', selectedFolderId, 'items', item.id), {
        date: nextDate,
        startTime: nextStartTime,
        endTime: String(brainData.computedEndTime || item.endTime),
        notes: nextNotes.slice(0, 580),
        ...(nextCheckOut !== undefined ? { checkOutDate: nextCheckOut.slice(0, 20) } : {}),
        ...(extras?.pickupLocation !== undefined
          ? { pickupLocation: extras.pickupLocation.slice(0, 195) }
          : {}),
        ...(extras?.dropoffLocation !== undefined
          ? { dropoffLocation: extras.dropoffLocation.slice(0, 195) }
          : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(
        brainData.warnings?.length
          ? `Étape replanifiée avec vigilance : ${brainData.warnings[0]}`
          : 'Étape replanifiée et budget recalculé automatiquement.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `journey_folders/${selectedFolderId}/items/${item.id}`
      );
    }
  };

  const handleDeleteJourneyItem = async (itemId: string) => {
    if (!selectedFolderId) return;
    try {
      await deleteDoc(doc(db, 'journey_folders', selectedFolderId, 'items', itemId));
      showToast('Étape retirée de l’agenda.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `journey_folders/${selectedFolderId}/items/${itemId}`
      );
    }
  };

  // Electronic Travel Logbook Save & Delete
  const handleSaveJournalEntry = async (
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
  ) => {
    if (!authUser?.uid || !selectedFolderId) return;
    const targetId = entryId || makeSafeId('jrn');
    const ref = doc(db, 'journey_folders', selectedFolderId, 'journal', targetId);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          stepTitle: payload.stepTitle.slice(0, 175),
          cityId: payload.cityId,
          date: payload.date.slice(0, 20),
          completed: Boolean(payload.completed),
          personalNote: payload.personalNote.slice(0, 2400),
          photoUrl: payload.photoUrl.slice(0, 580),
          providerContactNote: payload.providerContactNote.slice(0, 380),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          folderId: selectedFolderId,
          ownerId: authUser.uid,
          ...(payload.linkedItemId ? { linkedItemId: payload.linkedItemId } : {}),
          stepTitle: payload.stepTitle.slice(0, 175),
          cityId: payload.cityId,
          date: payload.date.slice(0, 20),
          completed: Boolean(payload.completed),
          personalNote: payload.personalNote.slice(0, 2400),
          photoUrl: payload.photoUrl.slice(0, 580),
          providerContactNote: payload.providerContactNote.slice(0, 380),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Carnet de voyage mis à jour.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `journey_folders/${selectedFolderId}/journal/${targetId}`
      );
    }
  };

  const handleDeleteJournalEntry = async (entryId: string) => {
    if (!selectedFolderId) return;
    try {
      await deleteDoc(doc(db, 'journey_folders', selectedFolderId, 'journal', entryId));
      showToast('Note retirée du carnet.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `journey_folders/${selectedFolderId}/journal/${entryId}`
      );
    }
  };

  // Server-Authoritative Reservation Creation (+ Dossier Fee Gate & Multi-Offer Selection; D6 removes per-booking referral)
  const handleRequestReservation = async (
    item: CatalogueItem,
    date: string,
    startTime: string,
    participants: number,
    stockId?: string,
    extras?: ExplorerBookingExtras
  ): Promise<boolean> => {
    if (!authUser?.uid) return false;
    const folderId = await ensureActiveFolderId();

    try {
      const res = await authorizedFetch('/api/amaro/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId,
          serviceId: item.id,
          scheduledDate: date,
          scheduledTime: startTime,
          participants: Math.max(1, Math.min(100, Math.round(participants))),
          ...(stockId ? { stockId } : {}),
          ...(extras?.selectedOffersPayload && extras.selectedOffersPayload.length > 0
            ? { selectedOffers: extras.selectedOffersPayload }
            : {}),
          ...(extras?.checkOutDate ? { checkOutDate: extras.checkOutDate } : {}),
          ...(extras?.transportScope ? { transportScope: extras.transportScope } : {}),
          ...(extras?.pickupLocation ? { pickupLocation: extras.pickupLocation } : {}),
          ...(extras?.dropoffLocation ? { dropoffLocation: extras.dropoffLocation } : {}),
          ...(extras?.shoppingDeliveryMode
            ? { shoppingDeliveryMode: extras.shoppingDeliveryMode }
            : {}),
          ...(extras?.shoppingAddress ? { shoppingAddress: extras.shoppingAddress } : {}),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (Array.isArray(data?.conflicts) && data.conflicts.length > 0) {
          setLastBrainDiagnostic({
            valid: false,
            involvesCityChange: Boolean(data.involvesCityChange),
            conflicts: data.conflicts,
            warnings: Array.isArray(data.warnings) ? data.warnings : [],
          });
        }
        showToast(data?.error || 'Demande de réservation refusée par le serveur.');
        if (res.status === 402 || /frais de dossier/i.test(String(data?.error || ''))) {
          setActiveTab('journey');
        }
        return false;
      }

      setLastBrainDiagnostic(null);

      if (data?.activationMode === 'level_c_instant') {
        showToast(
          'Réservation instantanée confirmée sur stock partenaire pilote conventionné !'
        );
      } else if (data?.fallbackReason) {
        showToast(
          `Demande transmise en validation prestataire (${data.fallbackReason})`
        );
      } else {
        showToast(
          data?.warnings?.length
            ? `Demande enregistrée (vigilance trajet : ${data.warnings[0]})`
            : 'Demande vérifiée côté serveur et enregistrée (statut : En attente de disponibilité).'
        );
      }
      setLastValidatedStage({ category: item.category, nonce: Date.now() });
      setForceAgendaSubTabNonce((n) => n + 1);
      setActiveTab('journey');
      return true;
    } catch {
      showToast('Impossible de contacter le serveur de réservation sécurisé.');
      return false;
    }
  };

  // Batch submit envisaged items from GuidedStayBuilder Step 5 once dossier fee is validated
  const handleSubmitPlannedItems = async (itemsToSend: JourneyItemDoc[]) => {
    if (!authUser?.uid || itemsToSend.length === 0) return;
    const folderId = await ensureActiveFolderId();
    const participants = Math.max(1, Math.min(100, Number(activeFolder?.travelersCount || 2)));

    let sentCount = 0;
    let firstError = '';
    for (const step of itemsToSend) {
      try {
        let selectedOffersPayload: Array<{ offerId: string; quantity: number }> | undefined;
        if (step.selectedOffersJson) {
          try {
            const parsed = JSON.parse(step.selectedOffersJson) as Array<{ offerId?: string; quantity?: number }>;
            const mapped = parsed
              .filter((x) => x?.offerId && Number(x.quantity) > 0)
              .map((x) => ({ offerId: String(x.offerId), quantity: Number(x.quantity) }));
            if (mapped.length > 0) selectedOffersPayload = mapped;
          } catch {
            // ignore
          }
        }
        const res = await authorizedFetch('/api/amaro/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folderId,
            serviceId: step.serviceId,
            scheduledDate: step.date,
            scheduledTime: step.startTime || '10:00',
            participants,
            ...(selectedOffersPayload ? { selectedOffers: selectedOffersPayload } : {}),
            ...(step.checkOutDate ? { checkOutDate: step.checkOutDate } : {}),
            ...(step.transportScope ? { transportScope: step.transportScope } : {}),
            ...(step.pickupLocation ? { pickupLocation: step.pickupLocation } : {}),
            ...(step.dropoffLocation ? { dropoffLocation: step.dropoffLocation } : {}),
            ...(step.category === 'shopping' &&
            step.dropoffLocation?.startsWith('Livraison hébergement :')
              ? {
                  shoppingDeliveryMode: 'livraison_hotel',
                  shoppingAddress: step.dropoffLocation
                    .replace(/^Livraison hébergement\s*:\s*/i, '')
                    .trim(),
                }
              : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          sentCount += 1;
          await updateDoc(doc(db, 'journey_folders', folderId, 'items', step.id), {
            stage: 'requested',
            updatedAt: serverTimestamp(),
          });
        } else if (!firstError) {
          firstError = data?.error || 'Impossible de soumettre une ou plusieurs demandes.';
        }
      } catch {
        if (!firstError) firstError = 'Erreur réseau lors de l’envoi des demandes.';
      }
    }

    if (sentCount > 0) {
      showToast(`${sentCount} demande(s) de réservation transmise(s) à AMARO et aux établissements.`);
    } else if (firstError) {
      showToast(firstError);
    }
  };

  // B6: Modify selected offers & quantities while reservation is not yet confirmed
  const handleClientUpdateReservationOffers = async (
    reservationId: string,
    payload: {
      participants: number;
      checkOutDate?: string;
      pickupLocation?: string;
      dropoffLocation?: string;
      selectedOffers: Array<{ offerId: string; quantity: number }>;
    }
  ) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(reservationId)}/offers`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible de modifier les offres de cette demande.');
        return;
      }
      showToast(
        data?.hasPriceToVerify
          ? 'Offres mises à jour et total recalculé (Estimation avec prix à vérifier).'
          : 'Offres mises à jour et montant recalculé par Amaro Budget Guardian.'
      );
    } catch {
      showToast('Erreur réseau lors de la mise à jour des offres.');
    }
  };

  // C1 & C2: Demande d'interprète sur mesure ou de changement d'interprète
  const handleRequestConciergeInterpreter = async (payload: {
    requestType: 'custom_interpreter' | 'interpreter_change';
    language?: string;
    date?: string;
    cityId?: string;
    reason?: string;
    reservationId?: string;
  }): Promise<{ ok: boolean; message?: string; whatsappUrl?: string | null }> => {
    if (!authUser?.uid) {
      handleSignIn();
      return {
        ok: false,
        message: 'Connectez-vous pour transmettre votre demande à l’équipe AMARO.',
      };
    }
    const folderId = await ensureActiveFolderId();
    try {
      const resp = await authorizedFetch('/api/amaro/concierge-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId,
          ...payload,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg =
          data?.error || 'Impossible d’enregistrer votre demande conciergerie.';
        showToast(errMsg);
        return { ok: false, message: errMsg };
      }
      const okMsg =
        data?.message || 'Votre demande a bien été transmise à l’équipe AMARO.';
      showToast(okMsg);
      return {
        ok: true,
        message: okMsg,
        whatsappUrl: data?.whatsappUrl || null,
      };
    } catch {
      const errMsg = 'Erreur réseau lors de l’envoi de votre demande conciergerie.';
      showToast(errMsg);
      return { ok: false, message: errMsg };
    }
  };

  // Correction 2 (Zéro impact paiement) : demande de modification avant confirmation/paiement
  const handleRequestReservationModification = async (payload: {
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
  }): Promise<{ ok: boolean; message?: string; whatsappUrl?: string | null }> => {
    if (!authUser?.uid) {
      handleSignIn();
      return {
        ok: false,
        message: 'Connectez-vous pour transmettre votre demande de modification.',
      };
    }
    const folderId = selectedFolderId || (await ensureActiveFolderId());
    try {
      const resp = await authorizedFetch('/api/amaro/concierge-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId,
          requestType: 'reservation_modification_request',
          ...payload,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg =
          data?.error || 'Impossible d’enregistrer votre demande de modification.';
        showToast(errMsg);
        return { ok: false, message: errMsg };
      }
      const okMsg =
        data?.message ||
        'Demande de modification transmise pour validation (aucun débit ni changement silencieux).';
      showToast(okMsg);
      return {
        ok: true,
        message: okMsg,
        whatsappUrl: data?.whatsappUrl || null,
      };
    } catch {
      const errMsg = 'Erreur réseau lors de l’envoi de la demande de modification.';
      showToast(errMsg);
      return { ok: false, message: errMsg };
    }
  };

  // Point 5 (hors paiement) : avant confirmation admin, le client modifie date, heure et trajet du transport directement
  const handleClientUpdateTransportDetails = async (
    reservationId: string,
    payload: {
      scheduledDate: string;
      scheduledTime: string;
      pickupLocation: string;
      dropoffLocation: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(reservationId)}/transport-details`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg = data?.error || 'Impossible de modifier ce transport.';
        showToast(errMsg);
        return { ok: false, error: errMsg };
      }
      showToast('Date, heure et trajet du transport mis à jour.');
      return { ok: true };
    } catch {
      const errMsg = 'Erreur réseau lors de la mise à jour du transport.';
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  // Client Reservation Transitions (Server-Controlled State Machine)
  const handleClientValidateReservation = async (res: ReservationDoc) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(res.id)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'client_accept_alternative' }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data?.error || 'Impossible de valider cette alternative.');
        return;
      }
      showToast('Alternative validée. Vous pouvez demander le règlement encadré.');
    } catch {
      showToast('Erreur de liaison avec le serveur de réservation.');
    }
  };

  const handleClientInitiatePayment = async (
    res: ReservationDoc,
    paymentDetails?: {
      paymentMethod?: string;
      transactionRef?: string;
      payerPhone?: string;
      paidAmountXof?: number;
      proofImageDataUrl?: string;
      budgetOverrideConfirmed?: boolean;
    }
  ) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(res.id)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'client_initiate_payment',
            ...(paymentDetails?.paymentMethod
              ? { paymentMethod: paymentDetails.paymentMethod }
              : {}),
            ...(paymentDetails?.transactionRef
              ? { transactionRef: paymentDetails.transactionRef }
              : {}),
            ...(paymentDetails?.payerPhone
              ? { payerPhone: paymentDetails.payerPhone }
              : {}),
            ...(typeof paymentDetails?.paidAmountXof === 'number' &&
            paymentDetails.paidAmountXof > 0
              ? { paidAmountXof: paymentDetails.paidAmountXof }
              : {}),
            ...(paymentDetails?.proofImageDataUrl
              ? { proofImageDataUrl: paymentDetails.proofImageDataUrl }
              : {}),
            ...(paymentDetails?.budgetOverrideConfirmed
              ? { budgetOverrideConfirmed: true }
              : {}),
          }),
        }
      );
      const data = await resp.json();
      if (
        resp.status === 409 &&
        data?.code === 'BUDGET_EXCEEDED' &&
        !paymentDetails?.budgetOverrideConfirmed
      ) {
        setPendingBudgetOverride({
          res,
          paymentDetails,
          message:
            data?.error ||
            'Le total dépasse le plafond budgétaire du dossier. Confirmez pour poursuivre.',
        });
        return;
      }
      if (!resp.ok) {
        showToast(data?.error || 'Demande de règlement refusée.');
        return;
      }
      showToast('Paiement en attente de validation par l’équipe AMARO.');
    } catch {
      showToast('Erreur de liaison avec le serveur de paiement.');
    }
  };

  const handleClientCancelReservation = async (res: ReservationDoc) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(res.id)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'client_cancel' }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data?.error || 'Annulation refusée.');
        return;
      }
      showToast('Réservation annulée.');
    } catch {
      showToast('Erreur lors de l’annulation.');
    }
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      reportFirestoreListenerError(err, OperationType.UPDATE, `notifications/${notificationId}`);
      showToast('Impossible de marquer cette notification pour le moment.');
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    const unread = mergedNotifications.filter((n) => !n.read);
    for (const n of unread) {
      try {
        await updateDoc(doc(db, 'notifications', n.id), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking per item
      }
    }
    showToast('Toutes vos notifications ont été marquées comme lues.');
  };

  // Cultural Story Submission
  const handleSubmitCulturalStory = async (
    cityId: string,
    title: string,
    story: string
  ): Promise<boolean> => {
    if (!authUser?.uid) return false;
    const storyId = makeSafeId('story');
    try {
      await setDoc(doc(db, 'cultural_stories', storyId), {
        authorId: authUser.uid,
        authorName: (userPublic?.displayName || authUser.displayName || 'Contributeur').slice(
          0,
          95
        ),
        countryCode: selectedCountryCode || 'CI',
        cityId,
        title: title.slice(0, 155),
        story: story.slice(0, 2400),
        moderationStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Témoignage enregistré et soumis à la modération administrative.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cultural_stories/${storyId}`);
    }
  };

  // User Profile, Saved Preferences & Mute Non-Essential Toggle
  const handleSaveUserProfile = async (
    pub: {
      displayName: string;
      accountType: 'traveler' | 'provider';
      preferredLocale: LocaleCode;
      preferredCurrency: CurrencyCode;
    },
    priv: {
      email: string;
      phone: string;
      phoneVerified?: boolean;
      emergencyContact: string;
    }
  ) => {
    if (!authUser?.uid) return;
    const uid = authUser.uid;
    try {
      const pubRef = doc(db, 'users', uid);
      const pubSnap = await getDoc(pubRef);
      if (pubSnap.exists()) {
        await updateDoc(pubRef, {
          displayName: pub.displayName.slice(0, 95),
          accountType: pub.accountType,
          preferredLocale: pub.preferredLocale,
          preferredCurrency: pub.preferredCurrency,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(pubRef, {
          uid,
          displayName: pub.displayName.slice(0, 95),
          accountType: pub.accountType,
          preferredLocale: pub.preferredLocale,
          preferredCurrency: pub.preferredCurrency,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const privRef = doc(db, 'users', uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      const phoneChanged = userPrivate?.phone !== priv.phone;
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          email: priv.email.slice(0, 195),
          phone: priv.phone.slice(0, 38),
          phoneVerified: phoneChanged ? false : Boolean(userPrivate?.phoneVerified),
          emergencyContact: priv.emergencyContact.slice(0, 195),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(privRef, {
          uid,
          email: priv.email.slice(0, 195),
          phone: priv.phone.slice(0, 38),
          phoneVerified: false,
          emergencyContact: priv.emergencyContact.slice(0, 195),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setLocale(pub.preferredLocale);
      setCurrency(pub.preferredCurrency);
      showToast('Profil et données confidentielles mis à jour.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  };

  const handleSaveUserPreferences = async (
    prefs: Omit<UserSavedPreferencesDoc, 'userId' | 'updatedAtIso'>
  ) => {
    if (!authUser?.uid) return;
    const ref = doc(db, 'users', authUser.uid, 'private', 'preferences');
    try {
      await setDoc(
        ref,
        {
          userId: authUser.uid,
          consentEnabled: Boolean(prefs.consentEnabled),
          preferredStanding: (prefs.preferredStanding || 'equilibre').slice(0, 80),
          travelPace: (prefs.travelPace || 'equilibre').slice(0, 80),
          dietaryNotes: (prefs.dietaryNotes || '').slice(0, 500),
          favoriteInterests: Array.isArray(prefs.favoriteInterests)
            ? prefs.favoriteInterests.slice(0, 20)
            : [],
          muteNonEssentialNotifications: Boolean(prefs.muteNonEssentialNotifications),
          notifyEmail: prefs.notifyEmail !== false,
          notifySms: prefs.notifySms !== false,
          notifyWhatsapp: prefs.notifyWhatsapp !== false,
          phoneNumberDeclared: (prefs.phoneNumberDeclared || '').slice(0, 40),
          phoneVerified: Boolean(prefs.phoneVerified),
          updatedAtIso: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      showToast('Préférences de voyage mémorisées pour vos prochains dossiers.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${authUser.uid}/private/preferences`
      );
    }
  };

  const handleToggleMuteNonEssential = async () => {
    if (!authUser?.uid) return;
    const nextVal = !Boolean(userSavedPrefs?.muteNonEssentialNotifications);
    await handleSaveUserPreferences({
      consentEnabled: userSavedPrefs?.consentEnabled ?? true,
      preferredStanding: userSavedPrefs?.preferredStanding || 'equilibre',
      travelPace: userSavedPrefs?.travelPace || 'equilibre',
      dietaryNotes: userSavedPrefs?.dietaryNotes || '',
      favoriteInterests: userSavedPrefs?.favoriteInterests || [],
      muteNonEssentialNotifications: nextVal,
      notifyEmail: userSavedPrefs?.notifyEmail !== false,
      notifySms: userSavedPrefs?.notifySms !== false,
      notifyWhatsapp: userSavedPrefs?.notifyWhatsapp !== false,
      phoneNumberDeclared: userSavedPrefs?.phoneNumberDeclared || '',
      phoneVerified: Boolean(userSavedPrefs?.phoneVerified),
    });
  };

  const handleToggleNotificationChannel = async (
    channel: 'email' | 'sms' | 'whatsapp'
  ) => {
    if (!authUser?.uid) return;
    const currEmail = userSavedPrefs?.notifyEmail !== false;
    const currSms = userSavedPrefs?.notifySms !== false;
    const currWa = userSavedPrefs?.notifyWhatsapp !== false;
    await handleSaveUserPreferences({
      consentEnabled: userSavedPrefs?.consentEnabled ?? true,
      preferredStanding: userSavedPrefs?.preferredStanding || 'equilibre',
      travelPace: userSavedPrefs?.travelPace || 'equilibre',
      dietaryNotes: userSavedPrefs?.dietaryNotes || '',
      favoriteInterests: userSavedPrefs?.favoriteInterests || [],
      muteNonEssentialNotifications: Boolean(userSavedPrefs?.muteNonEssentialNotifications),
      notifyEmail: channel === 'email' ? !currEmail : currEmail,
      notifySms: channel === 'sms' ? !currSms : currSms,
      notifyWhatsapp: channel === 'whatsapp' ? !currWa : currWa,
      phoneNumberDeclared: userSavedPrefs?.phoneNumberDeclared || '',
      phoneVerified: Boolean(userSavedPrefs?.phoneVerified),
    });
  };

  // Circuit B Single Entry Point: Register Provider via "Promouvoir mes services" (onglet Pro)
  const handleRegisterProviderViaPromote = async (payload: {
    businessName: string;
    category: ServiceCategory;
    cityId: string;
    publicZone: string;
    descriptionFr: string;
    phone: string;
    whatsapp: string;
    email: string;
    payoutMethod: 'Wave' | 'Orange Money' | 'MTN';
    payoutNumber: string;
    photos: ProviderApplicationPhoto[];
    taxOrRegistrationId: string;
    acceptedConvention: boolean;
    claimDirectoryServiceId?: string;
  }): Promise<boolean> => {
    if (!authUser?.uid) {
      setShowAuthModal(true);
      return false;
    }
    try {
      const resp = await authorizedFetch('/api/amaro/providers/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFlow: 'promote_services',
          conventionAccepted: payload.acceptedConvention,
          companyName: payload.businessName,
          category: payload.category,
          cityId: payload.cityId,
          publicZone: payload.publicZone,
          countryCode: selectedCountryCode || 'CI',
          phone: payload.phone,
          whatsapp: payload.whatsapp,
          contactEmail: payload.email,
          description: payload.descriptionFr,
          payoutMethod: payload.payoutMethod,
          payoutNumber: payload.payoutNumber,
          registrationRef: payload.taxOrRegistrationId,
          photos: payload.photos,
          ...(payload.claimDirectoryServiceId?.trim()
            ? { claimDirectoryServiceId: payload.claimDirectoryServiceId.trim() }
            : {}),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Demande partenaire refusée.');
        return false;
      }

      showToast(
        data?.notice ||
          'Statut : Demande en attente. L’administrateur AMARO va examiner votre demande.'
      );
      return true;
    } catch {
      showToast('Erreur de communication lors de l’envoi de votre demande.');
      return false;
    }
  };

  // Update Existing Provider Profile (Workspace only allows editing an ALREADY registered provider)
  const handleSaveProviderProfile = async (
    pub: {
      businessName: string;
      category: ServiceCategory;
      countryCode: string;
      cityId: string;
      description: string;
    },
    priv: {
      contactEmail: string;
      contactPhone: string;
      payoutChannel: string;
      payoutNumber?: string;
      registrationRef: string;
    }
  ) => {
    if (!authUser?.uid) return;
    if (!myProvider) {
      showToast(
        'Veuillez passer par « Devenir partenaire » dans l’onglet Pro.'
      );
      setActiveTab('promote');
      return;
    }
    const providerId = myProvider.id;
    try {
      await updateDoc(doc(db, 'providers', providerId), {
        businessName: pub.businessName.slice(0, 135),
        category: pub.category,
        countryCode: pub.countryCode,
        cityId: pub.cityId,
        description: pub.description.slice(0, 1450),
        updatedAt: serverTimestamp(),
      });

      const commRef = doc(db, 'providers', providerId, 'private', 'commercial');
      await setDoc(
        commRef,
        {
          ownerId: authUser.uid,
          contactEmail: priv.contactEmail.slice(0, 195),
          contactPhone: priv.contactPhone.slice(0, 38),
          payoutChannel: priv.payoutChannel.slice(0, 115),
          payoutNumber: String(priv.payoutNumber || '').slice(0, 38),
          registrationRef: priv.registrationRef.slice(0, 115),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      showToast('Profil partenaire mis à jour.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `providers/${providerId}`);
    }
  };

  const handleCreateOrUpdatePromoteService = async (draft: {
    id?: string;
    title: string;
    category: ServiceCategory;
    cityId: string;
    address: string;
    priceAmount: number;
    capacity: number;
    durationMinutes: number;
    description: string;
    customPhotoUrl?: string;
    photoSource?: string;
    blockedDates: string[];
  }): Promise<boolean> => {
    if (!authUser?.uid || !myProvider) return false;
    try {
      const resp = await authorizedFetch('/api/amaro/provider/services/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible d’enregistrer cette prestation.');
        return false;
      }
      showToast(
        data?.message ||
          (data?.requiresAdminValidation
            ? 'Prestation enregistrée en attente de validation.'
            : 'Prestation enregistrée et publiée.')
      );
      return true;
    } catch {
      showToast('Erreur réseau lors de l’enregistrement de la prestation.');
      return false;
    }
  };

  const handleDeleteProviderService = async (serviceId: string): Promise<boolean> => {
    if (!authUser?.uid || !myProvider) return false;
    try {
      const resp = await authorizedFetch(
        `/api/amaro/provider/services/${encodeURIComponent(serviceId)}`,
        { method: 'DELETE' }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Suppression refusée.');
        return false;
      }
      showToast('Prestation supprimée.');
      return true;
    } catch {
      showToast('Erreur réseau lors de la suppression.');
      return false;
    }
  };

  const handleProviderRespondReservation = async (
    reservation: ReservationDoc,
    decision: 'accepted' | 'partial_accepted' | 'rejected' | 'alternative_proposed',
    alternativeProposal: string,
    newDate: string,
    newTime: string,
    acceptedUnits?: number
  ) => {
    try {
      const actionMap = {
        accepted: 'provider_accept',
        partial_accepted: 'provider_partial_accept',
        rejected: 'provider_reject',
        alternative_proposed: 'provider_propose_alternative',
      } as const;

      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(reservation.id)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: actionMap[decision],
            alternativeProposal,
            scheduledDate: newDate,
            scheduledTime: newTime,
            ...(typeof acceptedUnits === 'number' ? { acceptedUnits } : {}),
          }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible d’enregistrer la réponse prestataire.');
        return;
      }
      showToast(
        decision === 'partial_accepted'
          ? 'Disponibilité partielle enregistrée et montant recalculé pour le voyageur.'
          : 'Réponse transmise au voyageur et dossier mis à jour.'
      );
    } catch {
      showToast('Erreur réseau lors de l’envoi de votre réponse.');
    }
  };

  // Admin Governance Handlers
  const handleAdminReviewProvider = async (params: {
    providerId: string;
    action: 'accept' | 'reject' | 'request_clarification' | 'set_trust';
    reason?: string;
    note?: string;
    trustedPartner?: boolean;
  }) => {
    if (!isAdmin) {
      showToast('Action réservée à l’administrateur (403).');
      return;
    }
    try {
      const isTrustOnly = params.action === 'set_trust';
      const endpoint = isTrustOnly
        ? `/api/amaro/admin/providers/${encodeURIComponent(params.providerId)}/trust`
        : `/api/amaro/admin/providers/${encodeURIComponent(params.providerId)}/review`;
      const resp = await authorizedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isTrustOnly
            ? { trustedPartner: Boolean(params.trustedPartner) }
            : {
                action: params.action,
                ...(params.reason ? { reason: params.reason } : {}),
                ...(params.note ? { note: params.note } : {}),
                ...(typeof params.trustedPartner === 'boolean'
                  ? { trustedPartner: params.trustedPartner }
                  : {}),
              }
        ),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Décision partenaire refusée.');
        return;
      }
      await refreshAdminProviderPrivateMap();
      await writeAuditLog(
        'REVIEW_PROVIDER',
        params.providerId,
        `Décision partenaire : ${params.action}${params.reason ? ` (${params.reason})` : ''}${params.note ? ` (${params.note})` : ''}`
      ).catch(() => {});
      const label =
        params.action === 'accept'
          ? 'Demande partenaire acceptée.'
          : params.action === 'reject'
          ? 'Demande partenaire refusée.'
          : params.action === 'request_clarification'
          ? 'Demande de précisions envoyée au partenaire.'
          : params.trustedPartner
          ? 'Statut Partenaire de confiance activé.'
          : 'Statut Partenaire de confiance retiré.';
      showToast(label);
    } catch {
      showToast('Erreur réseau lors du traitement de la demande partenaire.');
    }
  };

  const handleAdminVerifyProvider = async (
    providerId: string,
    status: 'verified' | 'rejected'
  ) => {
    await handleAdminReviewProvider({
      providerId,
      action: status === 'verified' ? 'accept' : 'reject',
      ...(status === 'rejected' ? { reason: 'Dossier non retenu par l’administrateur' } : {}),
    });
  };

  // Bloc 1: Link a registered provider account to an existing public directory listing in 1 click WITHOUT creating a duplicate
  const handleAdminLinkProviderToDirectoryListing = async (
    provider: ProviderProfileDoc,
    directoryServiceId: string
  ) => {
    if (!authUser?.uid || !isAdmin) return;
    const cleanId = directoryServiceId.trim();
    const { ALL_PUBLIC_DIRECTORIES: staticDirectories } = await loadAmaroRegistry();
    const staticMatch = staticDirectories.find((b) => b.id === cleanId);
    const existingDoc = allCatalogueServices.find((s) => s.id === cleanId);
    const baseItem = existingDoc || staticMatch;
    if (!baseItem) {
      showToast('Fiche répertoire introuvable pour ce rattachement.');
      return;
    }

    const imgMeta = resolveItemEditorialImage(baseItem);

    try {
      await setDoc(
        doc(db, 'services', cleanId),
        {
          providerId: provider.id,
          ownerId: provider.ownerId,
          title: baseItem.title.slice(0, 155),
          category: baseItem.category,
          countryCode: baseItem.countryCode || 'CI',
          cityId: baseItem.cityId,
          address: (baseItem.address || '').slice(0, 230),
          description: (baseItem.description || '').slice(0, 1900),
          priceAmount: Math.max(0, Number(baseItem.priceAmount || 0)),
          priceKnown: baseItem.priceKnown !== false && Number(baseItem.priceAmount || 0) > 0,
          currency: baseItem.currency || 'XOF',
          durationMinutes: Math.max(15, Number(baseItem.durationMinutes || 120)),
          capacity: Math.max(1, Number(baseItem.capacity || 2)),
          dataOrigin: 'verified_partner',
          verificationStatus: 'verified',
          status: 'published',
          imageKey: baseItem.imageKey,
          imageLicense: imgMeta.license.slice(0, 195),
          updatedAt: serverTimestamp(),
          ...(existingDoc ? {} : { createdAt: serverTimestamp() }),
        },
        { merge: true }
      );

      await updateDoc(doc(db, 'providers', provider.id), {
        verificationStatus: 'verified',
        claimedDirectoryServiceId: cleanId,
        updatedAt: serverTimestamp(),
      });

      await writeAuditLog(
        'LINK_PROVIDER_TO_DIRECTORY',
        cleanId,
        `Fiche répertoire ${cleanId} rattachée sans doublon au prestataire ${provider.businessName} (${provider.id})`
      );
      showToast(
        `Fiche « ${baseItem.title} » rattachée en 1 clic au compte « ${provider.businessName} » (Partenaire AMARO, zéro doublon).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `services/${cleanId}`);
    }
  };

  const handleAdminModerateStory = async (
    storyId: string,
    status: 'approved' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'cultural_stories', storyId), {
        moderationStatus: status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'MODERATE_STORY',
        storyId,
        `Histoire culturelle ${status}`
      );
      showToast(`Récit culturel : ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cultural_stories/${storyId}`);
    }
  };

  const handleAdminModerateReview = async (
    reviewId: string,
    status: 'approved' | 'rejected'
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'traveler_reviews', reviewId), {
        moderationStatus: status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('MODERATE_REVIEW', reviewId, `Avis voyageur -> ${status}`);
      showToast(
        status === 'approved'
          ? 'Avis voyageur vérifié approuvé et publié.'
          : 'Avis voyageur refusé.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `traveler_reviews/${reviewId}`);
    }
  };

  const handleAdminUpdateThankYou = async (
    thankYouId: string,
    status: 'transmitted_to_provider' | 'archived'
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'provider_thank_yous', thankYouId), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'UPDATE_PROVIDER_THANK_YOU',
        thankYouId,
        `Remerciement privé -> ${status}`
      );
      showToast(
        status === 'transmitted_to_provider'
          ? 'Remerciement transmis à l’espace du prestataire.'
          : 'Remerciement archivé.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `provider_thank_yous/${thankYouId}`
      );
    }
  };

  const handleAdminAddAdminUid = async (uid: string, email: string) => {
    if (!authUser?.uid || !isAdmin) return;
    const cleanUid = uid.trim();
    if (!cleanUid) return;
    try {
      await setDoc(doc(db, 'admins', cleanUid), {
        uid: cleanUid,
        roleLevel: 'moderator',
        email: email.trim().toLowerCase().slice(0, 195),
        role: 'admin_delegue',
        addedBy: authUser.uid,
        createdAt: serverTimestamp(),
      });
      await writeAuditLog('ADD_ADMIN_UID', cleanUid, `Ajout co-admin ${email}`);
      showToast(`Administrateur délégué (${email || cleanUid}) ajouté.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
    }
  };

  const handleAdminRemoveAdminUid = async (uid: string) => {
    if (!authUser?.uid || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'admins', uid));
      await writeAuditLog('REMOVE_ADMIN_UID', uid, 'Révocation co-administrateur');
      showToast('Accès co-administrateur révoqué.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
    }
  };

  const handleAdminSaveExtendedSettings = async (
    patch: Partial<SystemSettingDoc>
  ): Promise<boolean> => {
    if (!authUser?.uid || !isAdmin) return false;
    const { id: _ignore, ...rawPatch } = patch as Record<string, any>;
    const cleanPatch: Record<string, any> = { ...rawPatch };
    if (
      cleanPatch.amaroWhatsappNumber !== undefined &&
      cleanPatch.supportWhatsappNumber === undefined
    ) {
      cleanPatch.supportWhatsappNumber = cleanPatch.amaroWhatsappNumber;
    }

    let serverErrorMsg = '';
    try {
      const resp = await authorizedFetch('/api/amaro/admin/system-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPatch),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) {
        if (data?.setting) {
          setCountrySetting((prev) => ({
            ...(prev || ({ id: 'CI' } as SystemSettingDoc)),
            ...data.setting,
          }));
        }
        if (cleanPatch.countryOperationalStates) {
          setPublicCountryStates((prev) => ({
            ...prev,
            ...cleanPatch.countryOperationalStates,
          }));
        }
        await writeAuditLog(
          'UPDATE_GOVERNANCE_SETTINGS',
          'CI_BJ',
          `Paramètres étendus mis à jour (${Object.keys(cleanPatch).join(', ')})`
        );
        showToast('Paramètres opérationnels et juridiques enregistrés.');
        return true;
      }
      serverErrorMsg =
        data?.error || `Erreur serveur (${resp.status}) lors de l’enregistrement.`;
    } catch {
      serverErrorMsg =
        'Erreur réseau lors de l’enregistrement de la configuration système.';
    }

    if (canUserAccessFirestore(authUser)) {
      try {
        const allowedKeys = new Set([
          'countryCode', 'commissionPercent', 'serviceFeeFlat', 'taxPercent', 'currency',
          'partnerCommissionPercent', 'attributionWindowDays', 'attributionModel',
          'partnerMarginPercent', 'directoryMarginPercent', 'dossierFeeXof', 'dossierFeeAmount',
          'dossierVerificationHours', 'dossierFeeDeadlineHours', 'minAdvanceHours',
          'minBookingAdvanceDays', 'maxStayNights', 'maxTravelersPerFolder',
          'ciBudgetMinPerTravelerDayXof', 'ciBudgetMaxPerTravelerDayXof',
          'providerResponseHours', 'balancePaymentHours',
          'maxPendingPaymentFolders', 'abandonmentRiskThreshold', 'alternativeBudgetTolerancePercent',
          'maxVisitsCityChangeDay', 'maxVisitsSameCityDay', 'freeTimeBlocksPerDay',
          'includeDossierFeeInAffiliateBase', 'localContributionPercent', 'localContributionLabel',
          'amaroMobileMoneyNumber', 'amaroMobileMoneyHolder', 'amaroWhatsappNumber', 'supportWhatsappNumber',
          'vaultKeyConfirmedByOwner', 'financialRetentionDuration', 'termsVersion', 'conventionVersion',
          'includeDemoData', 'exchangeRateEurToXof', 'exchangeRateUsdToXof',
          'exchangeRateSource', 'exchangeRateUpdatedAt',
          'amaroFeePercent', 'amaroFeeFixed', 'amaroFeeCap', 'amaroFeeRounding',
          'tvaActive', 'tvaRate',
          'countryOperationalStates', 'photoRegistryOverrides',
          'legalCompanyName', 'legalRccm', 'legalIfu', 'legalAddress', 'legalContact',
          'waveNumber', 'orangeMoneyNumber', 'mtnMoneyNumber',
        ]);
        const stringMaxLens: Record<string, number> = {
          legalCompanyName: 160,
          legalRccm: 120,
          legalIfu: 120,
          legalAddress: 300,
          legalContact: 240,
          waveNumber: 80,
          orangeMoneyNumber: 80,
          mtnMoneyNumber: 80,
        };

        const buildSafeDoc = (
          code: 'CI' | 'BJ',
          existingData: Record<string, any> | null
        ) => {
          const base = {
            ...(existingData || {}),
            ...(code === 'CI' && countrySetting ? countrySetting : {}),
            ...cleanPatch,
          };
          const out: Record<string, any> = {};
          for (const [k, v] of Object.entries(base)) {
            if (!allowedKeys.has(k) || v === undefined) continue;
            if (typeof v === 'string') {
              const maxLen = stringMaxLens[k] ?? 300;
              out[k] = v.trim().slice(0, maxLen);
            } else {
              out[k] = v;
            }
          }
          out.countryCode = code;
          out.commissionPercent = Math.max(
            0,
            Math.min(100, Number(out.commissionPercent ?? 10))
          );
          out.serviceFeeFlat = Math.max(
            0,
            Math.min(10000000, Number(out.serviceFeeFlat ?? 500))
          );
          out.taxPercent = Math.max(0, Math.min(100, Number(out.taxPercent ?? 0)));
          out.currency =
            out.currency === 'EUR' || out.currency === 'USD' || out.currency === 'XOF'
              ? out.currency
              : 'XOF';
          if (out.minAdvanceHours !== undefined) {
            out.minAdvanceHours = Math.max(0, Math.min(720, Number(out.minAdvanceHours)));
          }
          if (out.minBookingAdvanceDays !== undefined) {
            out.minBookingAdvanceDays = Math.max(
              0,
              Math.min(90, Math.round(Number(out.minBookingAdvanceDays)))
            );
          }
          if (out.maxStayNights !== undefined) {
            out.maxStayNights = Math.max(1, Math.min(365, Math.round(Number(out.maxStayNights))));
          }
          if (out.maxTravelersPerFolder !== undefined) {
            out.maxTravelersPerFolder = Math.max(
              1,
              Math.min(100, Math.round(Number(out.maxTravelersPerFolder)))
            );
          }
          if (out.ciBudgetMinPerTravelerDayXof !== undefined) {
            out.ciBudgetMinPerTravelerDayXof = Math.max(
              1000,
              Math.min(10000000, Math.round(Number(out.ciBudgetMinPerTravelerDayXof)))
            );
          }
          if (out.ciBudgetMaxPerTravelerDayXof !== undefined) {
            out.ciBudgetMaxPerTravelerDayXof = Math.max(
              1000,
              Math.min(100000000, Math.round(Number(out.ciBudgetMaxPerTravelerDayXof)))
            );
          }
          if (out.dossierFeeDeadlineHours !== undefined) {
            out.dossierFeeDeadlineHours = Math.max(
              1,
              Math.min(336, Math.round(Number(out.dossierFeeDeadlineHours)))
            );
          }
          out.updatedBy = authUser.uid;
          out.createdAt = existingData?.createdAt || serverTimestamp();
          out.updatedAt = serverTimestamp();
          return out;
        };

        const ciRef = doc(db, 'system_settings', 'CI');
        const ciSnap = await getDoc(ciRef);
        const ciPayload = buildSafeDoc(
          'CI',
          ciSnap.exists() ? (ciSnap.data() as Record<string, any>) : null
        );
        await setDoc(ciRef, ciPayload);

        try {
          const bjRef = doc(db, 'system_settings', 'BJ');
          const bjSnap = await getDoc(bjRef);
          const bjPayload = buildSafeDoc(
            'BJ',
            bjSnap.exists() ? (bjSnap.data() as Record<string, any>) : null
          );
          await setDoc(bjRef, bjPayload);
        } catch {
          // Non-blocking legacy mirror doc
        }

        const { createdAt: _ca, updatedAt: _ua, ...localSettingPatch } = ciPayload;
        setCountrySetting((prev) => ({
          ...(prev || ({ id: 'CI' } as SystemSettingDoc)),
          ...localSettingPatch,
          id: 'CI',
        }));
        if (cleanPatch.countryOperationalStates) {
          setPublicCountryStates((prev) => ({
            ...prev,
            ...cleanPatch.countryOperationalStates,
          }));
        }
        await writeAuditLog(
          'UPDATE_GOVERNANCE_SETTINGS',
          'CI_BJ',
          `Paramètres étendus mis à jour (${Object.keys(cleanPatch).join(', ')})`
        );
        showToast('Paramètres opérationnels et juridiques enregistrés.');
        return true;
      } catch (fallbackErr) {
        reportFirestoreListenerError(
          fallbackErr,
          OperationType.WRITE,
          'system_settings/CI'
        );
      }
    }

    showToast(serverErrorMsg || 'Erreur lors de l’enregistrement des paramètres.');
    return false;
  };

  const handleAdminSavePlatformContent = async (
    docDraft: Omit<PlatformContentDoc, 'updatedBy' | 'updatedAtIso'>
  ) => {
    if (!authUser?.uid || !isAdmin) return;
    const cleanId = (docDraft.id || docDraft.slug)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
    try {
      await setDoc(
        doc(db, 'platform_content', cleanId),
        {
          slug: docDraft.slug || cleanId,
          title: docDraft.title.slice(0, 175),
          body: (docDraft.body || '').slice(0, 24_000),
          ...(docDraft.structuredJson
            ? { structuredJson: docDraft.structuredJson.slice(0, 24_000) }
            : {}),
          version: (docDraft.version || '1.0').slice(0, 24),
          isProvisional: Boolean(docDraft.isProvisional),
          ownerValidated: Boolean(docDraft.ownerValidated),
          updatedBy: authUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await writeAuditLog(
        'UPDATE_PLATFORM_CONTENT',
        cleanId,
        `${docDraft.title} (v${docDraft.version} · validé=${Boolean(docDraft.ownerValidated)})`
      );
      showToast(`Document « ${docDraft.title} » enregistré.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `platform_content/${cleanId}`);
    }
  };

  // AMARO PARTNERS & Admin Catalogue Governance Handlers
  const handleRegisterPartner = async (payload: PartnerRegistrationInput) => {
    if (!authUser?.uid) return;
    try {
      const res = await authorizedFetch('/api/amaro/partners/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: payload.displayName,
          channelUrl: payload.channelUrl,
          desiredCode: payload.desiredCode,
          payoutChannel: payload.payoutChannel,
          payoutNumber: payload.payoutNumber,
          payoutHolderName: payload.payoutHolderName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data?.error || 'Impossible d’enregistrer votre compte AMARO PARTNERS.');
        return;
      }
      if (data?.partner) {
        setMyPartner(data.partner as PartnerProfileDoc);
      }
      showToast(
        `Compte AMARO PARTNERS actif : code ${data?.partner?.referralCode || payload.desiredCode || 'généré'}. Vos commissions seront versées automatiquement.`
      );
    } catch {
      showToast('Erreur réseau lors de l’activation AMARO PARTNERS.');
    }
  };

  const handleAdminUpdatePartnerStatus = async (
    partnerId: string,
    status: 'active' | 'suspended' | 'pending',
    customCommissionRate: number
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'partners', partnerId), {
        status,
        customCommissionRate: Math.max(0, Math.min(100, Number(customCommissionRate) || 0)),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'UPDATE_PARTNER',
        partnerId,
        `Statut=${status}, Taux=${customCommissionRate}%`
      );
      showToast(`Partenaire affilié mis à jour (${status}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `partners/${partnerId}`);
    }
  };

  const handleAdminUpdateReferral = async (
    referral: PartnerReferralDoc,
    nextStatus: PartnerCommissionStatus,
    clientPaid: boolean,
    providerSettled: boolean
  ) => {
    if (!isAdmin) return;
    if (
      (nextStatus === 'payable' || nextStatus === 'paid') &&
      (!clientPaid || !providerSettled)
    ) {
      showToast(
        'Blocage sécurité : une commission ne peut passer Payable/Payée que si le paiement client ET le règlement prestataire sont validés.'
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'partner_referrals', referral.id), {
        status: nextStatus,
        clientPaid,
        providerSettled,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'UPDATE_REFERRAL_COMMISSION',
        referral.id,
        `Statut=${nextStatus}, clientPaid=${clientPaid}, providerSettled=${providerSettled}`
      );
      showToast(`Commission affiliée mise à jour (${nextStatus}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `partner_referrals/${referral.id}`);
    }
  };

  const handleAdminMarkReferralPaid = async (referralId: string) => {
    if (!isAdmin) return;
    try {
      const resp = await authorizedFetch(
        `/api/amaro/admin/partner-referrals/${encodeURIComponent(referralId)}/mark-paid`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' } }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible de marquer cette commission comme versée.');
        return;
      }
      await writeAuditLog('MARK_REFERRAL_PAID', referralId, 'Commission parrainage marquée versée');
      showToast('Commission de parrainage marquée comme versée.');
    } catch {
      showToast('Erreur réseau lors du marquage de versement.');
    }
  };

  // D3: Share public carnet (PII-stripped + pending moderation), revoke, and Admin moderate
  const handleSharePublicCarnet = async (payload: {
    folderId: string;
    title: string;
    content: string;
    cityId?: string;
    siteOrPlace?: string;
  }): Promise<CommunityPostDoc | null> => {
    try {
      const resp = await authorizedFetch('/api/amaro/carnets/share-public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Partage public refusé.');
        return null;
      }
      showToast(
        data?.message ||
          'Carnet envoyé à la modération AMARO (données personnelles retirées automatiquement).'
      );
      void refreshCommunityPostsServer(isAdmin);
      return (data?.post as CommunityPostDoc) || null;
    } catch {
      showToast('Erreur réseau lors du partage public.');
      return null;
    }
  };

  const handleRevokePublicCarnet = async (postId: string): Promise<boolean> => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/carnets/${encodeURIComponent(postId)}/revoke`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' } }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Impossible de retirer ce carnet du fil public.');
        return false;
      }
      showToast('Carnet retiré du fil public.');
      void refreshCommunityPostsServer(isAdmin);
      return true;
    } catch {
      showToast('Erreur réseau lors du retrait du carnet.');
      return false;
    }
  };

  const handleAdminModerateCommunityPost = async (
    postId: string,
    decision: 'approved' | 'rejected'
  ): Promise<void> => {
    if (!isAdmin) return;
    try {
      const resp = await authorizedFetch(
        `/api/amaro/admin/community-posts/${encodeURIComponent(postId)}/moderate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: decision }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || 'Modération impossible.');
        return;
      }
      await writeAuditLog('MODERATE_COMMUNITY_POST', postId, `Statut=${decision}`);
      showToast(
        decision === 'approved'
          ? 'Carnet approuvé et visible sur le fil public.'
          : 'Carnet refusé / masqué du fil public.'
      );
      void refreshCommunityPostsServer(true);
    } catch {
      showToast('Erreur réseau lors de la modération du carnet.');
    }
  };

  const handleAdminUpsertCatalogueService = async (payload: {
    serviceId?: string;
    providerId?: string;
    countryCode?: string;
    title?: string;
    category?: ServiceCategory;
    cityId?: string;
    address?: string;
    description?: string;
    priceAmount?: number;
    priceKnown?: boolean;
    durationMinutes?: number;
    capacity?: number;
    dataOrigin?: DataOriginType;
    verificationStatus?: VerificationLevel;
    status?: 'published' | 'draft' | 'archived';
    imageKey?: string;
    customPhotoUrl?: string;
    photoVerified?: boolean;
    photoSource?: string;
    photoUsageRights?: string;
    sourceName?: string;
    sourceUrl?: string;
    verifiedAt?: string;
    contactPhone?: string;
    isSacredOrCeremonial?: boolean;
    sacredNotice?: string;
    providerResponseHours?: number;
  }) => {
    if (!authUser?.uid || !isAdmin) return false;
    const targetCountryCode = (payload.countryCode || selectedCountryCode || 'CI').toUpperCase();
    const cleanId = payload.serviceId
      ? payload.serviceId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120)
      : makeSafeId('srv-adm');
    const cleanProvId =
      (payload.providerId || `dir-admin-${targetCountryCode.toLowerCase()}`)
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .slice(0, 120);
    const loadedCountries = await getCountriesForCode(targetCountryCode);
    const imgMeta =
      payload.title || payload.imageKey || payload.customPhotoUrl
        ? resolveItemEditorialImage({
            title: payload.title || cleanId,
            category: payload.category || 'site',
            cityId: payload.cityId || 'abidjan',
            imageKey: payload.imageKey,
            customPhotoUrl: payload.customPhotoUrl,
            photoVerified: payload.photoVerified,
          })
        : null;

    const countryCurrency =
      (loadedCountries.find((c) => c.code === targetCountryCode)?.currency as CurrencyCode) ||
      'XOF';

    try {
      const resp = await authorizedFetch('/api/amaro/admin/services/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: cleanId,
          providerId: cleanProvId,
          countryCode: targetCountryCode,
          currency: countryCurrency,
          ...(payload.title !== undefined ? { title: payload.title.slice(0, 155) } : {}),
          ...(payload.category !== undefined ? { category: payload.category } : {}),
          ...(payload.cityId !== undefined ? { cityId: payload.cityId } : {}),
          ...(payload.address !== undefined ? { address: payload.address.slice(0, 230) } : {}),
          ...(payload.description !== undefined
            ? { description: payload.description.slice(0, 1900) }
            : {}),
          ...(payload.priceAmount !== undefined ? { priceAmount: payload.priceAmount } : {}),
          ...(payload.priceKnown !== undefined ? { priceKnown: payload.priceKnown } : {}),
          ...(payload.durationMinutes !== undefined
            ? { durationMinutes: Math.max(0, Math.round(payload.durationMinutes)) }
            : {}),
          ...(payload.capacity !== undefined
            ? { capacity: Math.max(1, Math.round(payload.capacity)) }
            : {}),
          ...(payload.dataOrigin !== undefined ? { dataOrigin: payload.dataOrigin } : {}),
          ...(payload.verificationStatus !== undefined
            ? { verificationStatus: payload.verificationStatus }
            : {}),
          ...(payload.status !== undefined ? { status: payload.status } : {}),
          ...(payload.imageKey !== undefined ? { imageKey: payload.imageKey } : {}),
          ...(imgMeta?.license ? { imageLicense: imgMeta.license.slice(0, 195) } : {}),
          ...(payload.customPhotoUrl !== undefined
            ? { customPhotoUrl: payload.customPhotoUrl.trim().slice(0, 580) }
            : {}),
          ...(payload.photoVerified !== undefined ? { photoVerified: payload.photoVerified } : {}),
          ...(payload.photoSource !== undefined
            ? { photoSource: payload.photoSource.trim().slice(0, 230) }
            : {}),
          ...(payload.photoUsageRights !== undefined
            ? { photoUsageRights: payload.photoUsageRights.trim().slice(0, 230) }
            : {}),
          ...(payload.sourceName !== undefined
            ? { sourceName: payload.sourceName.trim().slice(0, 230) }
            : {}),
          ...(payload.sourceUrl !== undefined
            ? { sourceUrl: payload.sourceUrl.trim().slice(0, 490) }
            : {}),
          ...(payload.verifiedAt !== undefined
            ? { verifiedAt: payload.verifiedAt.trim().slice(0, 32) }
            : {}),
          ...(payload.contactPhone !== undefined
            ? { contactPhone: payload.contactPhone.trim().slice(0, 58) }
            : {}),
          ...(payload.isSacredOrCeremonial !== undefined
            ? { isSacredOrCeremonial: payload.isSacredOrCeremonial }
            : {}),
          ...(payload.sacredNotice !== undefined
            ? { sacredNotice: payload.sacredNotice.trim().slice(0, 500) }
            : {}),
          ...(typeof payload.providerResponseHours === 'number' &&
          payload.providerResponseHours > 0
            ? { providerResponseHours: Math.round(payload.providerResponseHours) }
            : {}),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || `Échec d’enregistrement catalogue (${resp.status}).`);
        return false;
      }
      await writeAuditLog(
        'UPSERT_CATALOGUE_SERVICE',
        cleanId,
        `${payload.title || cleanId} (${payload.status || 'maj'})`
      );
      showToast(`Fiche catalogue « ${payload.title || cleanId} » enregistrée.`);
      return true;
    } catch {
      showToast('Erreur réseau lors de l’enregistrement de la fiche catalogue.');
      return false;
    }
  };

  const handleAdminBatchCatalogueAction = async (
    serviceIds: string[],
    action: 'hide' | 'show' | 'mark_verified' | 'mark_to_confirm'
  ) => {
    if (!authUser?.uid || !isAdmin || serviceIds.length === 0) return false;
    try {
      const resp = await authorizedFetch('/api/amaro/admin/services/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceIds, action }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || `Action par lot refusée (${resp.status}).`);
        return false;
      }
      await writeAuditLog(
        'BATCH_CATALOGUE_ACTION',
        `${action}_${serviceIds.length}`,
        `Lot (${action}) sur ${serviceIds.length} fiche(s)`
      );
      showToast(`${data.updatedCount || serviceIds.length} fiche(s) mise(s) à jour.`);
      return true;
    } catch {
      showToast('Erreur réseau lors de la modification en lot.');
      return false;
    }
  };

  const handleAdminDeleteCatalogueService = async (serviceId: string) => {
    if (!authUser?.uid || !isAdmin || !serviceId) return false;
    try {
      const resp = await authorizedFetch(
        `/api/amaro/admin/services/${encodeURIComponent(serviceId)}`,
        { method: 'DELETE' }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast(data?.error || `Suppression refusée (${resp.status}).`);
        return false;
      }
      await writeAuditLog(
        'DELETE_CATALOGUE_SERVICE',
        serviceId,
        data?.archivedStatic ? 'Fiche répertoire archivée par Admin' : 'Fiche supprimée par Admin'
      );
      showToast(
        data?.archivedStatic
          ? 'Fiche du répertoire masquée et archivée côté serveur.'
          : 'Fiche supprimée définitivement.'
      );
      return true;
    } catch {
      showToast('Erreur réseau lors de la suppression de la fiche.');
      return false;
    }
  };

  // Pilot Partners Conventioning, Confirmed Stocks & Honest Dispatch Handlers
  const handleSavePilotPartner = async (
    draft: Omit<PilotPartnerDoc, 'id' | 'updatedBy' | 'updatedAtIso'> & { id?: string }
  ) => {
    if (!authUser?.uid || !isAdmin) return;
    const cleanId = draft.id
      ? draft.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120)
      : makeSafeId('pilot');
    const ref = doc(db, 'pilot_partners', cleanId);

    const safePayload = {
      businessName: draft.businessName.trim().slice(0, 155),
      category: draft.category,
      cityId: draft.cityId,
      coveredZones: draft.coveredZones.slice(0, 235),
      businessAddress: draft.businessAddress.slice(0, 235),
      businessPhone: draft.businessPhone.slice(0, 58),
      businessEmail: draft.businessEmail.slice(0, 195),
      officialWebsite: draft.officialWebsite.slice(0, 290),
      contactNameAndRole: draft.contactNameAndRole.slice(0, 175),
      infoSource: draft.infoSource.slice(0, 235),
      verifiedDate: draft.verifiedDate.slice(0, 28),
      conventionStatus: draft.conventionStatus,
      contactStatus: draft.contactStatus.slice(0, 115),
      negotiationStatus: draft.negotiationStatus.slice(0, 195),
      documentsReceived: draft.documentsReceived.slice(0, 490),
      conventionSigned: Boolean(draft.conventionSigned),
      conventionSignedRef: draft.conventionSignedRef.slice(0, 155),
      registeredServiceId: draft.registeredServiceId
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 120),
      tariffsConfirmed: Boolean(draft.tariffsConfirmed),
      availabilitiesConfirmed: Boolean(draft.availabilitiesConfirmed),
      allowedBookingMode: draft.allowedBookingMode,
      dispatchChannel: draft.dispatchChannel,
      nextAction: draft.nextAction.slice(0, 295),
      internalNotes: draft.internalNotes.slice(0, 1950),
      updatedBy: authUser.uid,
    };

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...safePayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...safePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog(
        'UPSERT_PILOT_PARTNER',
        cleanId,
        `${safePayload.businessName} (${safePayload.cityId} · ${safePayload.conventionStatus})`
      );
      showToast(`Fiche partenaire pilote « ${safePayload.businessName} » enregistrée.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pilot_partners/${cleanId}`);
    }
  };

  const handleDeletePilotPartner = async (pilotId: string) => {
    if (!authUser?.uid || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'pilot_partners', pilotId));
      await writeAuditLog('DELETE_PILOT_PARTNER', pilotId, 'Suppression fiche prospection pilote');
      showToast('Fiche prospection pilote retirée.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `pilot_partners/${pilotId}`);
    }
  };

  const handleSyncPilotOfferActivation = async (params: {
    pilot: PilotPartnerDoc;
    activationLevel: PartnerActivationLevel;
    priceAmount: number;
    currency: CurrencyCode;
    capacity: number;
    cancellationPolicy: string;
  }) => {
    if (!authUser?.uid || !isAdmin) return;
    const rawServiceId =
      params.pilot.registeredServiceId.trim() ||
      `srv-pilot-${params.pilot.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 90)}`;
    const cleanServiceId = rawServiceId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);

    const { ALL_PUBLIC_DIRECTORIES: staticDirectories } = await loadAmaroRegistry();
    const staticDirMatch = staticDirectories.find((b) => b.id === cleanServiceId);
    const existingCatalogueMatch = allCatalogueServices.find((s) => s.id === cleanServiceId);
    const inferredPilotCountry =
      params.pilot.countryCode || getPilotZoneCountry(params.pilot.cityId);
    const fallbackImgKey =
      inferredPilotCountry !== 'BJ'
        ? undefined
        : params.pilot.category === 'transport'
        ? 'cotonou_road'
        : 'cotonou_coast';
    const chosenImgKey =
      existingCatalogueMatch?.imageKey || staticDirMatch?.imageKey || fallbackImgKey;
    const imgMeta = resolveItemEditorialImage({
      ...params.pilot,
      countryCode: inferredPilotCountry,
      imageKey: chosenImgKey,
    });

    const isActivatedPartner = params.activationLevel !== 'directory_only';
    const nextDataOrigin: DataOriginType = isActivatedPartner
      ? 'verified_partner'
      : 'public_directory';
    const nextVerificationStatus: VerificationLevel = isActivatedPartner
      ? 'verified'
      : 'partially_verified';
    const safePrice = Math.max(0, Number(params.priceAmount) || 0);
    const priceKnown = safePrice > 0;

    const svcRef = doc(db, 'services', cleanServiceId);
    try {
      const snap = await getDoc(svcRef);
      if (snap.exists()) {
        await updateDoc(svcRef, {
          title: (existingCatalogueMatch?.title || staticDirMatch?.title || params.pilot.businessName).slice(0, 155),
          category: params.pilot.category,
          countryCode: inferredPilotCountry,
          cityId: params.pilot.cityId,
          address: (params.pilot.businessAddress || staticDirMatch?.address || '').slice(0, 230),
          description: (
            existingCatalogueMatch?.description ||
            staticDirMatch?.description ||
            `Prestation ${params.pilot.category === 'accommodation' ? 'd’hébergement' : 'de transport'} opérée par ${params.pilot.businessName}.`
          ).slice(0, 1900),
          priceAmount: safePrice,
          priceKnown,
          currency: params.currency,
          durationMinutes:
            existingCatalogueMatch?.durationMinutes ??
            staticDirMatch?.durationMinutes ??
            (params.pilot.category === 'accommodation' ? 720 : 480),
          capacity: Math.max(1, Math.min(1000, Math.round(params.capacity || 2))),
          dataOrigin: nextDataOrigin,
          verificationStatus: nextVerificationStatus,
          activationLevel: params.activationLevel,
          pilotConventionSigned: Boolean(params.pilot.conventionSigned),
          cancellationPolicy: params.cancellationPolicy.slice(0, 490),
          status: 'published',
          imageKey: chosenImgKey,
          imageLicense: imgMeta.license.slice(0, 195),
          updatedAt: serverTimestamp(),
        });
      } else {
        const cleanProvId = (
          staticDirMatch?.providerId ||
          `prov-pilot-${params.pilot.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}`
        ).slice(0, 120);
        await setDoc(svcRef, {
          providerId: cleanProvId,
          ownerId: 'manual_concierge',
          title: (staticDirMatch?.title || params.pilot.businessName).slice(0, 155),
          category: params.pilot.category,
          countryCode: inferredPilotCountry,
          cityId: params.pilot.cityId,
          address: (params.pilot.businessAddress || staticDirMatch?.address || '').slice(0, 230),
          description: (
            staticDirMatch?.description ||
            `Prestation ${params.pilot.category === 'accommodation' ? 'd’hébergement' : 'de transport'} opérée par ${params.pilot.businessName}.`
          ).slice(0, 1900),
          priceAmount: safePrice,
          priceKnown,
          currency: params.currency,
          durationMinutes:
            staticDirMatch?.durationMinutes ??
            (params.pilot.category === 'accommodation' ? 720 : 480),
          capacity: Math.max(1, Math.min(1000, Math.round(params.capacity || 2))),
          dataOrigin: nextDataOrigin,
          verificationStatus: nextVerificationStatus,
          ...(staticDirMatch?.sourceName
            ? { sourceName: staticDirMatch.sourceName.slice(0, 235) }
            : {}),
          ...(staticDirMatch?.neighborhood
            ? { neighborhood: staticDirMatch.neighborhood.slice(0, 135) }
            : {}),
          ...(staticDirMatch?.standing ? { standing: staticDirMatch.standing } : {}),
          activationLevel: params.activationLevel,
          pilotConventionSigned: Boolean(params.pilot.conventionSigned),
          cancellationPolicy: params.cancellationPolicy.slice(0, 490),
          status: 'published',
          imageKey: chosenImgKey,
          imageLicense: imgMeta.license.slice(0, 195),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const canSetLevelCOnPilot =
        params.activationLevel === 'level_c_instant' &&
        params.pilot.conventionSigned &&
        params.pilot.tariffsConfirmed &&
        params.pilot.availabilitiesConfirmed &&
        params.pilot.conventionStatus === 'pilot_activated';

      const mappedMode: PilotPartnerDoc['allowedBookingMode'] =
        params.activationLevel === 'directory_only'
          ? 'none'
          : params.activationLevel === 'level_c_instant'
          ? canSetLevelCOnPilot
            ? 'level_c_instant'
            : 'level_b_validation'
          : params.activationLevel;

      await updateDoc(doc(db, 'pilot_partners', params.pilot.id), {
        registeredServiceId: cleanServiceId,
        allowedBookingMode: mappedMode,
        updatedBy: authUser.uid,
        updatedAt: serverTimestamp(),
      });

      await writeAuditLog(
        'SYNC_PILOT_OFFER_LEVEL',
        cleanServiceId,
        `${params.pilot.businessName} -> ${params.activationLevel} (conventionSigned=${Boolean(params.pilot.conventionSigned)})`
      );
      showToast(`Offre publique ${cleanServiceId} synchronisée (${params.activationLevel}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `services/${cleanServiceId}`);
    }
  };

  const handleSavePilotStock = async (
    draft: Omit<PilotStockDoc, 'id' | 'updatedBy' | 'updatedAtIso'> & { id?: string }
  ) => {
    if (!authUser?.uid || !isAdmin) return;
    const cleanId = draft.id
      ? draft.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120)
      : makeSafeId('stk');
    const ref = doc(db, 'pilot_stocks', cleanId);

    const totalUnits = Math.max(1, Math.min(500, Math.round(draft.totalUnits)));
    const bookedUnits = Math.max(0, Math.min(totalUnits, Math.round(draft.bookedUnits)));

    const mutableFields = {
      category: draft.category,
      cityId: draft.cityId,
      unitCode: draft.unitCode.trim().slice(0, 75),
      unitLabel: draft.unitLabel.trim().slice(0, 155),
      capacity: Math.max(1, Math.min(100, Math.round(draft.capacity))),
      baggageCapacity: Math.max(0, Math.min(50, Math.round(draft.baggageCapacity))),
      withDriver: Boolean(draft.withDriver),
      pickupAndCoverageZone: draft.pickupAndCoverageZone.slice(0, 235),
      startDate: draft.startDate.slice(0, 20),
      endDate: draft.endDate.slice(0, 20),
      totalUnits,
      bookedUnits,
      contractualPrice: Math.max(1, Number(draft.contractualPrice)),
      currency: draft.currency,
      cancellationRules: draft.cancellationRules.trim().slice(0, 490),
      instantBookingAgreed: Boolean(draft.instantBookingAgreed),
      settlementMode: draft.settlementMode,
      confirmationSource: draft.confirmationSource.trim().slice(0, 235),
      expiresAt: draft.expiresAt.slice(0, 30),
      status: draft.status,
      updatedBy: authUser.uid,
    };

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          pilotId: draft.pilotId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120),
          serviceId: draft.serviceId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120),
          providerId: draft.providerId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120),
          providerOwnerId:
            draft.providerOwnerId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) ||
            'manual_concierge',
          ...mutableFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog(
        'UPSERT_PILOT_STOCK',
        cleanId,
        `${mutableFields.unitLabel} (${totalUnits - bookedUnits}/${totalUnits} dispo · ${mutableFields.contractualPrice} ${mutableFields.currency})`
      );
      showToast(`Stock confirmé « ${mutableFields.unitLabel} » enregistré.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pilot_stocks/${cleanId}`);
    }
  };

  const handleDeletePilotStock = async (stockId: string) => {
    if (!authUser?.uid || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'pilot_stocks', stockId));
      await writeAuditLog('DELETE_PILOT_STOCK', stockId, 'Suppression stock pilote');
      showToast('Stock pilote supprimé.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `pilot_stocks/${stockId}`);
    }
  };

  const handleDispatchReservationAction = async (params: {
    reservationId: string;
    action:
      | 'admin_confirm_contacted'
      | 'admin_record_coordination_result'
      | 'provider_accept'
      | 'provider_partial_accept'
      | 'provider_reject'
      | 'admin_confirm_payment'
      | 'admin_refund'
      | 'admin_mark_dispatched'
      | 'admin_mark_send_failed'
      | 'admin_record_followup'
      | 'admin_mark_expired';
    dispatchChannel?: ReservationDispatchChannel;
    alternativeProposal?: string;
    outcomeKind?: 'confirmed_available' | 'unavailable' | 'alternative_proposed';
    acceptedUnits?: number;
    confirmedProviderPrice?: number;
    note?: string;
  }) => {
    try {
      const resp = await authorizedFetch(
        `/api/amaro/reservations/${encodeURIComponent(params.reservationId)}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: params.action,
            ...(params.dispatchChannel ? { dispatchChannel: params.dispatchChannel } : {}),
            ...(params.alternativeProposal
              ? { alternativeProposal: params.alternativeProposal }
              : {}),
            ...(params.outcomeKind ? { outcomeKind: params.outcomeKind } : {}),
            ...(typeof params.acceptedUnits === 'number'
              ? { acceptedUnits: params.acceptedUnits }
              : {}),
            ...(typeof params.confirmedProviderPrice === 'number'
              ? { confirmedProviderPrice: params.confirmedProviderPrice }
              : {}),
            ...(params.note ? { note: params.note } : {}),
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data?.error || 'Action de suivi refusée par le serveur.');
        return;
      }
      await writeAuditLog(
        'RESERVATION_TRANSITION_ADMIN',
        params.reservationId,
        `Action=${params.action}${params.outcomeKind ? ` (${params.outcomeKind})` : ''}${
          typeof params.acceptedUnits === 'number' ? ` units=${params.acceptedUnits}` : ''
        }${
          typeof params.confirmedProviderPrice === 'number'
            ? ` confirmedPrice=${params.confirmedProviderPrice}`
            : ''
        }`
      );
      showToast('Mise à jour serveur de la réservation enregistrée.');
    } catch {
      showToast('Erreur de communication avec le serveur de réservation.');
    }
  };

  const mergedNotifications = useMemo(() => {
    const byId = new Map<string, NotificationDoc>();
    for (const n of notifications) byId.set(n.id, n);
    if (isAdmin) {
      for (const n of adminInboxNotifications) byId.set(n.id, n);
    }
    return Array.from(byId.values());
  }, [notifications, adminInboxNotifications, isAdmin]);
  const unreadCount = mergedNotifications.filter((n) => !n.read).length;
  const isAdminPreviewActive = Boolean(
    isAdmin &&
      entryMode === 'country' &&
      !isCountryOpen(selectedCountryCode, effectiveCountryStates, false)
  );
  const adminHiddenCount = isAdmin
    ? adminExpandedCatalogue.filter((c) => c.status !== 'published').length
    : 0;
  const adminToVerifyCount = isAdmin
    ? adminExpandedCatalogue.filter((c) => c.verificationStatus !== 'verified').length
    : 0;

  // Read-only Shared Itinerary Mode (?share=<shareId>)
  if (sharedFolderToken) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Suspense fallback={LazyViewFallback}>
          <SharedFolderReadOnlyView
            shareId={sharedFolderToken}
            onExitShareView={() => {
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('share');
                window.history.replaceState({}, '', url.toString());
              } catch {
                // ignore
              }
              setSharedFolderToken(null);
            }}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <AmaroHeader
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'explorer') {
            handleGoHome();
            return;
          }
          setActiveTab(tab);
        }}
        locale={locale}
        selectedCountryCode={selectedCountryCode}
        onSelectCountry={handleSelectCountry}
        entryMode={entryMode}
        onGoHome={handleGoHome}
        countryOperationalStates={effectiveCountryStates}
        isAdmin={isAdmin}
        isAdminPreview={isAdminPreviewActive}
        onAdminPreviewCountry={(code) => void handleAdminPreviewCountry(code)}
        isSignedIn={Boolean(authUser)}
        isSigningIn={isSigningIn}
        unreadNotifications={unreadCount}
        muteNonEssential={Boolean(userSavedPrefs?.muteNonEssentialNotifications)}
        onToggleMuteNonEssential={
          authUser ? () => void handleToggleMuteNonEssential() : undefined
        }
        smartJourneyCtaLabel={smartJourneyCtaLabel}
        onSmartJourneyCta={handleSmartJourneyCta}
        onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
        onOpenNotifications={
          authUser
            ? () => {
                setEntryMode('country');
                setActiveTab('journey');
                setForceNotificationsNonce((n) => n + 1);
              }
            : undefined
        }
        onSignIn={handleSignIn}
        onSignOut={() => void handleSignOut()}
      />

      <GlobalServiceSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        catalogue={isAdmin ? adminExpandedCatalogue : combinedCatalogue}
        selectedCountryCode={selectedCountryCode}
        countryOperationalStates={effectiveCountryStates}
        isAdmin={isAdmin}
        isAdminPreview={isAdminPreviewActive}
        allowDemoData={Boolean(countrySetting?.includeDemoData)}
        currency={currency}
        rates={rateInfo?.rates}
        locale={locale}
        onSelectService={(item) => {
          setEntryMode('country');
          setExplorerJump({
            cityId: item.cityId,
            category: item.category,
            itemId: item.id,
            nonce: Date.now(),
          });
          setActiveTab('explorer');
        }}
      />

      {isAdmin && (
        <div
          role="region"
          aria-label="Mode administrateur"
          className="no-print bg-amber-400 text-slate-950 border-b border-amber-500 px-3 sm:px-6 py-1.5"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Mode administrateur · {authUser?.email}
              </span>
              <span className="font-mono opacity-85">
                ({adminHiddenCount} masquée(s) · {adminToVerifyCount} à vérifier)
              </span>
              {isAdminPreviewActive && (
                <span className="px-2 py-0.5 rounded bg-[#0B192C] text-amber-300 font-bold">
                  Aperçu pays fermé : {selectedCountryCode} reste « En préparation » pour les clients
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {isAdminPreviewActive && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminPreviewCountryCode(null);
                    handleSelectCountry('CI');
                  }}
                  className="min-h-[44px] px-3 py-1 rounded-lg bg-[#0B192C] text-white font-bold"
                >
                  Quitter l’aperçu
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('workspace')}
                className="min-h-[44px] px-3 py-1 rounded-lg bg-white text-slate-950 border border-amber-600 font-bold"
              >
                Tableau d’administration
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          onClick={() => setToastMsg('')}
          title="Cliquer pour fermer"
          className="no-print fixed bottom-16 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 px-4 py-3 text-xs font-medium bg-[#0B192C] text-white border border-slate-700 rounded-xl shadow-lg cursor-pointer"
        >
          {toastMsg}
        </div>
      )}

      <main className="flex-1">
        <OfflineIndicator
          locale={locale}
          hasOfflineSnapshot={Boolean(
            offlineSnapshot &&
              (folders.some((f) => f.status === 'paid') ||
                clientReservations.some((r) => r.paymentStatus === 'succeeded') ||
                offlineSnapshot.confirmedReservations.some(
                  (r) => r.paymentStatus === 'succeeded'
                ))
          )}
          onOpenOfflineJournal={() => {
            setEntryMode('country');
            setActiveTab('journey');
            setForceJournalSubTabNonce((n) => n + 1);
          }}
        />
        {entryMode === 'locked_country' && activeTab !== 'workspace' && (
          <section className="max-w-3xl mx-auto px-4 md:px-8 py-16">
            <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl text-center space-y-5 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Clock className="w-3.5 h-3.5" />
                  <span>En préparation</span>
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  {getUNCountryByCode(lockedAttemptCode || '')?.name || lockedAttemptCode || 'Destination'} — En préparation
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  AMARO.VOYAGE déploie ses destinations pays par pays afin de garantir la véracité de chaque établissement, devise et protocole local. Aucune fiche, réservation ou estimation n’est ouverte pour ce pays pour le moment.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {isAdmin && lockedAttemptCode && (
                  <button
                    type="button"
                    onClick={() => void handleAdminPreviewCountry(lockedAttemptCode)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Aperçu Admin (sans ouvrir aux clients)</span>
                  </button>
                )}
                {isCountryOpen('CI', effectiveCountryStates, isAdmin) && (
                  <button
                    type="button"
                    onClick={() => handleSelectCountry('CI')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    <span>Explorer la Côte d’Ivoire (Ouvert)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                {isCountryOpen('BJ', effectiveCountryStates, isAdmin) && (
                  <button
                    type="button"
                    onClick={() => handleSelectCountry('BJ')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    <span>Explorer le Bénin (Ouvert)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGoHome}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span>Retour à l’Accueil AMARO</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {entryMode === 'home' && activeTab === 'explorer' && (
          <div className="pb-24">
            <CoteDivoireHomeShowcase
              locale={locale}
              isSignedIn={Boolean(authUser?.uid && hasFirestoreSession)}
              isAdmin={isAdmin}
              currentUserId={authUser?.uid}
              catalogue={combinedCatalogue}
              approvedReviews={approvedReviews}
              approvedStories={approvedStories}
              communityPosts={mergedCommunityPosts}
              likedPostIds={likedPostIds}
              commentsByPostId={commentsByPostId}
              onStartStay={() => {
                setSelectedCountryCode('CI');
                setSelectedFolderIdState('');
                setDismissedResumePrompt(false);
                setGuestGuidedDraft(createDefaultGuestGuidedDraft('CI'));
                setActiveTab('journey');
              }}
              onOpenCatalogue={() => {
                setExplorerJump(null);
                handleSelectCountry('CI');
              }}
              onOpenCityCatalogue={(cityId, category) => {
                setExplorerJump({
                  cityId,
                  category,
                  nonce: Date.now(),
                });
                handleSelectCountry('CI');
              }}
              onOpenWaitlist={() => {
                setWaitlistDoneMsg('');
                setShowWaitlistModal(true);
              }}
              onRequireSignIn={handleSignIn}
              onCreatePost={handleCreateCommunityPost}
              onToggleLike={handleTogglePostLike}
              onLoadComments={handleLoadPostComments}
              onAddComment={handleAddPostComment}
              onReportPost={handleReportCommunityPost}
              onDeletePost={handleDeleteCommunityPost}
              onOpenServiceFromDiscovery={(serviceId, cityId, category) => {
                setExplorerJump({
                  cityId,
                  category,
                  itemId: serviceId,
                  nonce: Date.now(),
                });
                handleSelectCountry('CI');
              }}
              onNotify={showToast}
            />

            {/* Discreet Waitlist Modal for upcoming countries */}
            {showWaitlistModal && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        Autres pays : bientôt disponibles
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Laissez votre e-mail ou numéro WhatsApp pour être prévenu dès qu’une destination ouvre après vérification terrain.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWaitlistModal(false)}
                      aria-label="Fermer"
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {waitlistDoneMsg ? (
                    <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 space-y-2">
                      <p className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>{waitlistDoneMsg}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowWaitlistModal(false)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B192C] text-white font-semibold"
                      >
                        Fermer
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setWaitlistSubmitting(true);
                        try {
                          const resp = await authorizedFetch('/api/amaro/country-waitlist', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              desiredCountry: waitlistCountry,
                              contact: waitlistContact,
                              note: waitlistNote,
                              locale,
                            }),
                          });
                          const data = await resp.json().catch(() => ({}));
                          if (!resp.ok) {
                            showToast(data?.error || 'Impossible d’enregistrer votre contact.');
                            return;
                          }
                          setWaitlistDoneMsg(
                            data?.message ||
                              `Votre contact est enregistré pour ${waitlistCountry}.`
                          );
                          setWaitlistContact('');
                          setWaitlistNote('');
                        } catch {
                          showToast('Erreur réseau lors de l’envoi.');
                        } finally {
                          setWaitlistSubmitting(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Pays souhaité
                        </label>
                        <select
                          value={waitlistCountry}
                          onChange={(e) => setWaitlistCountry(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        >
                          {UN_193_COUNTRIES.filter(
                            (c) => !isCountryOpen(c.code, effectiveCountryStates, false)
                          ).map((c) => (
                            <option key={c.code} value={c.name}>
                              {c.name} ({c.continent})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          E-mail ou numéro WhatsApp *
                        </label>
                        <input
                          type="text"
                          required
                          value={waitlistContact}
                          onChange={(e) => setWaitlistContact(e.target.value)}
                          placeholder="ex. nom@exemple.com ou +225 07..."
                          className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Précision (facultatif)
                        </label>
                        <input
                          type="text"
                          value={waitlistNote}
                          onChange={(e) => setWaitlistNote(e.target.value)}
                          placeholder="Période souhaitée, ville..."
                          className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={waitlistSubmitting}
                        className="w-full min-h-[44px] px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl disabled:opacity-60"
                      >
                        {waitlistSubmitting ? 'Enregistrement...' : 'Me prévenir à l’ouverture'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <Suspense fallback={LazyViewFallback}>
          {entryMode === 'country' && activeTab === 'explorer' && (
            <ExplorerView
              locale={locale}
              onChangeLocale={setLocale}
              currency={currency}
              onChangeCurrency={setCurrency}
              defaultCountryCode={selectedCountryCode}
              onChangeCountryCode={handleSelectCountry}
              countryOperationalStates={effectiveCountryStates}
              isAdmin={isAdmin}
              isAdminPreview={isAdminPreviewActive}
              onAdminPreviewCountry={(code) => void handleAdminPreviewCountry(code)}
              onExitAdminPreview={() => {
                setAdminPreviewCountryCode(null);
                handleSelectCountry('CI');
              }}
              onAdminUpsertCatalogueService={handleAdminUpsertCatalogueService}
              onAdminDeleteCatalogueService={handleAdminDeleteCatalogueService}
              onGoHome={handleGoHome}
              rateInfo={rateInfo}
              catalogue={isAdmin ? adminExpandedCatalogue : combinedCatalogue}
              isLoadingServices={isRegistryLoading || isServicesLoading}
              pilotStocks={publicActiveStocks}
              isLoadingStocks={isStocksLoading}
              providerOffers={providerOffers}
              culturalStories={approvedStories}
              countrySetting={countrySetting}
              isSignedIn={Boolean(authUser)}
              authUserUid={authUser?.uid || null}
              smartJourneyCtaLabel={smartJourneyCtaLabel}
              onRequireSignIn={handleSignIn}
              onOpenJourneyTab={() => {
                setLastExplorerAddition(null);
                setExplorerJump(null);
                setActiveTab('journey');
              }}
              onAddServiceToJourney={handleAddServiceToJourney}
              onRequestReservation={handleRequestReservation}
              onSubmitCulturalStory={handleSubmitCulturalStory}
              approvedReviews={approvedReviews}
              plannedItems={
                authUser?.uid
                  ? mergeOccupiedReservationsIntoItems(
                      folderItems,
                      clientReservations,
                      activeFolder?.id
                    )
                  : guestGuidedDraft.items
              }
              lastAdditionFeedback={lastExplorerAddition}
              onClearLastAddition={() => setLastExplorerAddition(null)}
              emergencyNumbers={emergencyNumbers}
              realLocalContributionTotalXof={realLocalContributionTotalXof}
              onOpenLegalDoc={(docKey) => setActiveLegalDoc(docKey)}
              externalJump={explorerJump}
              activeFolderStartDate={
                authUser?.uid ? activeFolder?.startDate : guestGuidedDraft.arrivalDate
              }
              activeFolderEndDate={
                authUser?.uid ? activeFolder?.endDate : guestGuidedDraft.departureDate
              }
              activeFolderTravelersCount={
                authUser?.uid ? activeFolder?.travelersCount : guestGuidedDraft.travelersCount
              }
              activeFolderLodgingCityId={
                authUser?.uid ? activeFolder?.primaryCityId : guestGuidedDraft.lodgingCityId
              }
              activeFolderArrivalFlightTime={activeGuidedMeta.arrivalTime}
              activeFolderReturnFlightTime={activeGuidedMeta.departureTime}
              isFolderReadOnly={Boolean(
                activeFolder &&
                  (['paid', 'active', 'completed', 'archived', 'abandoned', 'expired'].includes(
                    activeFolder.status
                  ) ||
                    clientReservations.some(
                      (r) => r.folderId === activeFolder.id && r.paymentStatus === 'succeeded'
                    ))
              )}
            />
          )}

          {entryMode !== 'locked_country' && activeTab === 'journey' && (
            <JourneyHubView
              locale={locale}
              displayCurrency={currency}
              rateInfo={rateInfo}
              selectedCountryCode={selectedCountryCode}
              isSignedIn={Boolean(authUser)}
              authUserUid={authUser?.uid || null}
              onRequireSignIn={handleSignIn}
              catalogue={combinedCatalogue}
              folders={folders}
              activeFolder={activeFolder}
              resumableFolderCandidate={resumableFolderCandidate}
              onDismissResumePrompt={() => setDismissedResumePrompt(true)}
              onSelectFolder={(folderId) => {
                setSelectedFolderId(folderId);
                if (!folderId) {
                  setDismissedResumePrompt(true);
                  setGuestGuidedDraft(createDefaultGuestGuidedDraft(selectedCountryCode || 'CI'));
                }
              }}
              onCreateFolder={handleCreateFolder}
              onUpdateFolderBudget={handleUpdateFolderBudget}
              onUpdateFolderStatus={handleUpdateFolderStatus}
              onUpdateFolderDatesOrCity={handleUpdateFolderDatesOrCity}
              onConfirmFolderRecap={handleConfirmFolderRecap}
              onDeleteFolder={handleDeleteFolder}
              folderItems={folderItems}
              onUpdateJourneyItem={handleUpdateJourneyItem}
              onDeleteJourneyItem={handleDeleteJourneyItem}
              journalEntries={journalEntries}
              onSaveJournalEntry={handleSaveJournalEntry}
              onDeleteJournalEntry={handleDeleteJournalEntry}
              clientReservations={clientReservations}
              onClientValidateReservation={handleClientValidateReservation}
              onClientInitiatePayment={handleClientInitiatePayment}
              onClientCancelReservation={handleClientCancelReservation}
              onRequestAlternativeItem={handleRequestReservation}
              providerOffers={providerOffers}
              onClientUpdateReservationOffers={handleClientUpdateReservationOffers}
              notifications={mergedNotifications}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              userSavedPrefs={userSavedPrefs}
              onToggleNotificationChannel={handleToggleNotificationChannel}
              onToggleMuteNonEssential={
                authUser ? handleToggleMuteNonEssential : undefined
              }
              lastBrainDiagnostic={lastBrainDiagnostic}
              identityByReservation={clientIdentityByRes}
              onNotify={showToast}
              countrySetting={countrySetting}
              platformContentMap={platformContentMap}
              onOpenLegalDoc={(docKey) => setActiveLegalDoc(docKey)}
              folderIntention={folderIntention}
              onSaveFolderIntention={handleSaveFolderIntention}
              folderExpenses={folderExpenses}
              onAddFolderExpense={handleAddFolderExpense}
              folderShares={folderShares}
              onCreateFolderShare={handleCreateFolderShare}
              onRevokeFolderShare={handleRevokeFolderShare}
              onDuplicateFolderAsTemplate={handleDuplicateFolderAsTemplate}
              travelerReviews={mergedTravelerReviews}
              onSubmitTravelerReview={handleSubmitTravelerReview}
              onSendProviderThankYou={handleSendProviderThankYou}
              sessionDraft={sessionDraft}
              onApplyAssistantDraft={handleApplyAssistantDraft}
              guestDraft={guestGuidedDraft}
              onUpdateGuestDraft={handleUpdateGuestDraft}
              onUpdateGuestItem={handleUpdateGuestItem}
              onDeleteGuestItem={handleDeleteGuestItem}
              onSubmitPlannedItems={handleSubmitPlannedItems}
              onOpenExplorer={(cityId, category, itemId, options) => {
                setEntryMode('country');
                setExplorerJump({
                  cityId,
                  category,
                  itemId,
                  date: options?.date,
                  targetStep: options?.targetStep,
                  targetDayLabel: options?.targetDayLabel,
                  nonce: Date.now(),
                });
                setActiveTab('explorer');
              }}
              onOpenAssistant={() => setActiveTab('assistant')}
              offlineSnapshot={offlineSnapshot}
              forceJournalSubTabNonce={forceJournalSubTabNonce}
              forceReservationsSubTabNonce={forceReservationsSubTabNonce}
              forceAgendaSubTabNonce={forceAgendaSubTabNonce}
              forceNotificationsNonce={forceNotificationsNonce}
              lastValidatedStage={lastValidatedStage}
              publicCommunityPosts={mergedCommunityPosts}
              onSharePublicCarnet={handleSharePublicCarnet}
              onRevokePublicCarnet={handleRevokePublicCarnet}
              onRequestConciergeInterpreter={handleRequestConciergeInterpreter}
              onRequestReservationModification={handleRequestReservationModification}
              onClientUpdateTransportDetails={handleClientUpdateTransportDetails}
              onClearOfflineSnapshot={() => {
                clearOfflineTravelSnapshot(authUser?.uid || lastSignedInUidRef.current);
                setOfflineSnapshot(null);
                showToast('Cache hors-ligne effacé de cet appareil.');
              }}
            />
          )}

          {entryMode !== 'locked_country' && (activeTab === 'assistant' || activeTab === 'rescue') && (
            <AssistantRescueView
              mode={activeTab}
              locale={locale}
              activeFolder={activeFolder}
              folderItems={folderItems}
              isSignedIn={Boolean(authUser)}
              authUserUid={authUser?.uid || null}
              clientDisplayName={userPublic?.displayName || authUser?.displayName || ''}
              emergencyNumbers={emergencyNumbers}
              supportWhatsappNumber={
                countrySetting?.amaroWhatsappNumber || countrySetting?.supportWhatsappNumber
              }
              sessionDraft={sessionDraft}
              onUpdateSessionDraft={handleUpdateSessionDraft}
              onOpenExplorer={(cityId, category, itemId) => {
                setExplorerJump({ cityId, category, itemId, nonce: Date.now() });
                setActiveTab('explorer');
              }}
              onOpenJourney={() => setActiveTab('journey')}
              onRequireSignIn={handleSignIn}
              onApplyAssistantDraft={handleApplyAssistantDraft}
              selectedCountryCode={selectedCountryCode}
              minBookingAdvanceDays={countrySetting?.minBookingAdvanceDays}
              maxStayNights={countrySetting?.maxStayNights}
              maxTravelersPerFolder={countrySetting?.maxTravelersPerFolder}
              ciBudgetMinPerTravelerDayXof={countrySetting?.ciBudgetMinPerTravelerDayXof}
              ciBudgetMaxPerTravelerDayXof={countrySetting?.ciBudgetMaxPerTravelerDayXof}
              onPackBooked={(result) => {
                setSelectedFolderId(result.folderId);
                setDismissedResumePrompt(true);
                setEntryMode('country');
                setActiveTab('journey');
                setForceReservationsSubTabNonce((n) => n + 1);
                showToast(
                  `${result.packTitle} prêt : ${result.reservationsCount} réservation(s) générée(s) pour validation et paiement.`
                );
              }}
            />
          )}

          {entryMode !== 'locked_country' && activeTab === 'promote' && (
            <PromoteServicesView
              isSignedIn={Boolean(authUser)}
              currentUserEmail={authUser?.email || null}
              onRequireSignIn={handleSignIn}
              myProvider={myProvider}
              myProviderPrivate={myProviderPrivate}
              defaultCommissionPercent={countrySetting?.partnerMarginPercent ?? 10}
              myServices={myServices}
              providerOffers={providerOffers}
              onRefreshOffers={() => void refreshProviderOffers()}
              providerReservations={providerReservations}
              providerThankYous={providerThankYous}
              approvedReviews={approvedReviews}
              providerIdentityByRes={providerIdentityByRes}
              vaultKeyConfirmedByOwner={Boolean(countrySetting?.vaultKeyConfirmedByOwner)}
              platformContentMap={platformContentMap}
              selectedCountryCode={selectedCountryCode}
              onOpenLegalDoc={(docKey) => setActiveLegalDoc(docKey)}
              onNotify={showToast}
              onRegisterProviderViaPromote={handleRegisterProviderViaPromote}
              onSaveProviderProfile={handleSaveProviderProfile}
              onCreateOrUpdateProviderService={handleCreateOrUpdatePromoteService}
              onDeleteProviderService={handleDeleteProviderService}
              onProviderRespondReservation={async ({
                reservation,
                decision,
                acceptedUnits,
                alternativeProposal,
                scheduledDate,
                scheduledTime,
              }) => {
                const mapped =
                  decision === 'accept'
                    ? 'accepted'
                    : decision === 'partial_accept'
                    ? 'partial_accepted'
                    : decision === 'propose_alternative'
                    ? 'alternative_proposed'
                    : 'rejected';
                await handleProviderRespondReservation(
                  reservation,
                  mapped,
                  alternativeProposal || '',
                  scheduledDate || reservation.scheduledDate,
                  scheduledTime || reservation.scheduledTime,
                  acceptedUnits
                );
              }}
            />
          )}

          {activeTab === 'workspace' && (
            <WorkspacesAdminView
              locale={locale}
              isDark={isDark}
              onToggleTheme={() => setIsDark((v) => !v)}
              isSignedIn={Boolean(authUser)}
              isAuthResolved={isAuthResolved}
              currentUserEmail={authUser?.email || null}
              isAdmin={isAdmin}
              onRequireSignIn={handleSignIn}
              firestoreProbe={firestoreProbe}
              onRecheckFirestore={runFirestoreProbe}
              userPublic={userPublic}
              userPrivate={userPrivate}
              onSaveUserProfile={handleSaveUserProfile}
              userSavedPrefs={userSavedPrefs}
              onSaveUserPreferences={handleSaveUserPreferences}
              onSignOutAfterDelete={handleSignOut}
              onOpenPromoteServices={() => setActiveTab('promote')}
              onOpenLegalDoc={(slug) => setActiveLegalDoc(slug as LegalDocKey)}
              myProvider={myProvider}
              myPartner={myPartner}
              myReferrals={myReferrals}
              allPartners={allPartners}
              allReferrals={allReferrals}
              onRegisterPartner={handleRegisterPartner}
              onAdminUpdatePartnerStatus={handleAdminUpdatePartnerStatus}
              onAdminUpdateReferral={handleAdminUpdateReferral}
              onAdminMarkReferralPaid={handleAdminMarkReferralPaid}
              userReferralBinding={userReferralBinding}
              allCommunityPosts={adminAllCommunityPosts}
              onAdminModerateCommunityPost={handleAdminModerateCommunityPost}
              countrySetting={countrySetting}
              effectiveCountryStates={effectiveCountryStates}
              onCountryStatesUpdated={(nextStates) => {
                setPublicCountryStates((prev) => ({ ...prev, ...nextStates }));
                setCountrySetting((prev) =>
                  prev ? { ...prev, countryOperationalStates: nextStates } : prev
                );
              }}
              allCatalogueServices={allCatalogueServices}
              allProviders={allProviders}
              adminProviderPrivateMap={adminProviderPrivateMap}
              allReservations={allReservations}
              allFolders={allFolders}
              allStories={allStories}
              auditLogs={auditLogs}
              onAdminUpsertCatalogueService={handleAdminUpsertCatalogueService}
              onAdminDeleteCatalogueService={handleAdminDeleteCatalogueService}
              onAdminBatchCatalogueAction={handleAdminBatchCatalogueAction}
              onAdminPreviewCountry={(code) => void handleAdminPreviewCountry(code)}
              onAdminVerifyProvider={handleAdminVerifyProvider}
              onAdminReviewProvider={handleAdminReviewProvider}
              onAdminLinkProviderToDirectoryListing={handleAdminLinkProviderToDirectoryListing}
              onAdminModerateStory={handleAdminModerateStory}
              onAdminSaveExtendedSettings={handleAdminSaveExtendedSettings}
              platformContents={platformContentMap}
              onAdminSavePlatformContent={handleAdminSavePlatformContent}
              allReviews={allReviews}
              onAdminModerateReview={handleAdminModerateReview}
              allThankYous={allThankYous}
              onAdminUpdateThankYou={handleAdminUpdateThankYou}
              adminsList={adminsList}
              onAdminAddAdminUid={handleAdminAddAdminUid}
              onAdminRemoveAdminUid={handleAdminRemoveAdminUid}
              pilotPartners={adminPilotPartners}
              pilotStocks={adminPilotStocks}
              providerOffers={providerOffers}
              onRefreshOffers={() => void refreshProviderOffers()}
              onSavePilotPartner={handleSavePilotPartner}
              onDeletePilotPartner={handleDeletePilotPartner}
              onSyncPilotOfferActivation={handleSyncPilotOfferActivation}
              onSavePilotStock={handleSavePilotStock}
              onDeletePilotStock={handleDeletePilotStock}
              onAdminListFolders={handleAdminListFolders}
              onAdminCleanupSelectedFolders={handleAdminCleanupSelectedFolders}
              onDispatchReservationAction={handleDispatchReservationAction}
              adminInboxNotifications={adminInboxNotifications}
              adminIdentityByRes={adminIdentityByRes}
              onNotify={showToast}
            />
          )}
        </Suspense>
      </main>

      {/* Institutional, Ethical & Legal Footer (Blocs 9 & 10) */}
      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-8 px-4 sm:px-6 lg:px-8 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                AMARO.VOYAGE — Préparation &amp; Conciergerie de Séjours Multi-Pays
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Exploration gratuite · Accompagnement et réservations vérifiées sur dossier · Devises locales &amp; conversions indicatives
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setActiveTab('promote')}
                className="min-h-[44px] inline-flex items-center px-1.5 font-semibold text-[#0B192C] dark:text-amber-300 hover:underline"
              >
                Promouvoir mes services (Prestataires)
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalDoc('vision_amaro')}
                className="min-h-[44px] inline-flex items-center px-1.5 hover:underline"
              >
                Vision d’AMARO
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalDoc('charte_voyage_respectueux')}
                className="min-h-[44px] inline-flex items-center px-1.5 hover:underline"
              >
                Charte du voyage respectueux
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setActiveLegalDoc('comment_amaro_verifie')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Comment AMARO vérifie
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('ce_qu_amaro_garantit')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Ce qu’AMARO garantit (et limites)
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('cgv')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              CGV
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('politique_annulation')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Politique d’annulation
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('politique_confidentialite')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Confidentialité &amp; données
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('mentions_legales')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Mentions légales
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('assurance_voyage')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Assurance voyage
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('securite_regions')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Sécurité par région
            </button>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('partenaires_officiels')}
              className="min-h-[44px] inline-flex items-center px-1.5 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
            >
              Partenaires officiels
            </button>
          </div>
        </div>
      </footer>

      <Suspense fallback={null}>
        {showAuthModal && (
          <AuthModal
            locale={locale}
            onClose={() => setShowAuthModal(false)}
            onSuccessMessage={(msg) => showToast(msg)}
            initialReferralCode={activeReferralCode}
            onSubmitReferralCode={handleReferralCodeChange}
          />
        )}

        {activeLegalDoc && (
          <LegalAndCharterModal
            docId={activeLegalDoc}
            platformContentMap={platformContentMap}
            countrySetting={countrySetting}
            onClose={() => setActiveLegalDoc(null)}
          />
        )}

        {pendingBudgetOverride && (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-2xl p-6 space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-bold text-amber-900 dark:text-amber-300">
                  Plafond budgétaire dépassé
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {pendingBudgetOverride.message}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingBudgetOverride(null)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pending = pendingBudgetOverride;
                    setPendingBudgetOverride(null);
                    void handleClientInitiatePayment(pending.res, {
                      ...pending.paymentDetails,
                      budgetOverrideConfirmed: true,
                    });
                  }}
                  className="min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950"
                >
                  Confirmer le dépassement et déclarer
                </button>
              </div>
            </div>
          </div>
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <AmaroErrorBoundary>
      <AmaroPlatform />
    </AmaroErrorBoundary>
  );
}

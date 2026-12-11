import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  Building2,
  CalendarPlus,
  Camera,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  DollarSign,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Heart,
  Languages,
  Landmark,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  Scale,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { NumericField } from './NumericField';
import type {
  CatalogueItem,
  CulturalStoryDoc,
  CurrencyCode,
  DataOriginType,
  EmergencyNumberEntry,
  ExplorerLastAdditionFeedback,
  JourneyItemDoc,
  LocaleCode,
  PilotStockDoc,
  ProviderOfferDoc,
  SelectedOfferLine,
  ServiceCategory,
  StandingLevel,
  SystemSettingDoc,
  TransportScope,
  TravelerReviewDoc,
} from '../../types/amaro';
import {
  checkDayGeographicCompatibility,
  checkTransportCoverageConflict,
  getAvailableTimeSlotsForDay,
  validateCandidateSlotTime,
} from '../../lib/scheduleSlotHelper';
import {
  EDITORIAL_IMAGES,
  resolveItemEditorialImage,
} from '../../data/editorialMedia';
import {
  CI_HERO_CAROUSEL_SLIDES,
  resolveCiHeroSlideForFilter,
} from '../../data/coteDivoireEditorialMedia';
import { useCountriesRegistry } from '../../data/lightCountriesRegistry';
import {
  isCountryOpen,
  type CountryOperationalState,
} from '../../data/unCountries';
import { TRANSLATIONS } from '../../i18n/translations';
import {
  addDaysIso,
  getDefaultStayDates,
  getTodayIso,
  sanitizePlainText,
  validateDateWithinStayOrFuture,
  validateStayDates,
} from '../../lib/formValidation';
import { CountryExploreSection } from './CountryExploreSection';

const BeninExploreSection = lazy(() =>
  import('./BeninExploreSection').then((m) => ({ default: m.BeninExploreSection }))
);
import {
  AccommodationComparatorModal,
  ServiceDetailModal,
  type ServiceBookingPrefill,
} from './ServiceDetailModal';
import {
  ExplorerServiceCardSkeletonGrid,
  ExplorerStockSelectorSkeleton,
} from './ExplorerSkeletons';
import { ListingTrustBadge } from './ListingTrustBadge';
import {
  computeDynamicCatalogueCounts,
  DEFAULT_EMERGENCY_NUMBERS_BJ,
  isAmaroOwnAssistanceOffer,
} from '../../data/amaroGovernanceDefaults';
import {
  CLIENT_TAXES_AND_FEES_LABEL,
  computeCategoryPaymentSchedule,
  convertCurrencyIndicative,
  getOverRoomAdvisoryMessage,
  getRecommendedMinRooms,
  OFFER_PRICE_STATE_LABELS,
  resolveServiceOffers,
  validateAndPriceOfferSelection,
} from '../../lib/offerEngine';
import type { LegalDocKey } from './LegalAndCharterModal';
import {
  AdminCatalogueModal,
  type AdminCatalogueModalMode,
  type AdminCatalogueUpsertInput,
} from './AdminCatalogueModal';
import {
  evaluateCityBookability,
  evaluateCountryCitiesBookability,
} from '../../lib/cityReadinessHelper';
import { DestinationMapExplorer } from './DestinationMapExplorer';
import {
  loadFavoriteIds,
  subscribeFavorites,
  toggleFavoriteId,
} from '../../lib/favoritesVault';

interface RateInfo {
  rates: Record<'EUR' | 'XOF' | 'USD', number>;
  source: string;
  status: string;
  updatedAt: string;
}

export interface ExplorerBookingExtras {
  selectedOffers?: SelectedOfferLine[];
  selectedOffersPayload?: Array<{ offerId: string; quantity: number }>;
  checkOutDate?: string;
  transportScope?: TransportScope;
  pickupLocation?: string;
  dropoffLocation?: string;
  shoppingDeliveryMode?: 'livraison_hotel' | 'retrait_boutique' | 'remise_guide';
  shoppingAddress?: string;
  estimatedCost?: number;
  hasPriceToVerify?: boolean;
}

interface ExplorerViewProps {
  locale: LocaleCode;
  onChangeLocale: (locale: LocaleCode) => void;
  currency: CurrencyCode;
  onChangeCurrency: (currency: CurrencyCode) => void;
  defaultCountryCode?: string;
  onChangeCountryCode?: (code: string) => void;
  countryOperationalStates?: Record<string, CountryOperationalState>;
  isAdmin?: boolean;
  isAdminPreview?: boolean;
  onAdminPreviewCountry?: (code: string) => void;
  onExitAdminPreview?: () => void;
  onAdminUpsertCatalogueService?: (payload: AdminCatalogueUpsertInput) => Promise<boolean | void>;
  onAdminDeleteCatalogueService?: (serviceId: string) => Promise<boolean | void>;
  onGoHome?: () => void;
  rateInfo: RateInfo | null;
  catalogue: CatalogueItem[];
  isLoadingServices?: boolean;
  pilotStocks?: PilotStockDoc[];
  isLoadingStocks?: boolean;
  providerOffers?: ProviderOfferDoc[];
  culturalStories: CulturalStoryDoc[];
  countrySetting: SystemSettingDoc | null;
  isSignedIn: boolean;
  authUserUid?: string | null;
  smartJourneyCtaLabel: string;
  onRequireSignIn: () => void;
  onOpenJourneyTab: () => void;
  onAddServiceToJourney: (
    item: CatalogueItem,
    date: string,
    startTime: string,
    notes: string,
    extras?: ExplorerBookingExtras
  ) => Promise<boolean | void>;
  onRequestReservation: (
    item: CatalogueItem,
    date: string,
    startTime: string,
    participants: number,
    stockId?: string,
    extras?: ExplorerBookingExtras
  ) => Promise<boolean | void>;
  onSubmitCulturalStory: (cityId: string, title: string, story: string) => Promise<boolean>;
  approvedReviews?: TravelerReviewDoc[];
  plannedItems?: JourneyItemDoc[];
  activeFolderStartDate?: string;
  activeFolderEndDate?: string;
  activeFolderTravelersCount?: number;
  activeFolderLodgingCityId?: string;
  activeFolderArrivalFlightTime?: string;
  activeFolderReturnFlightTime?: string;
  isFolderReadOnly?: boolean;
  lastAdditionFeedback?: ExplorerLastAdditionFeedback | null;
  onClearLastAddition?: () => void;
  emergencyNumbers?: EmergencyNumberEntry[];
  realLocalContributionTotalXof?: number;
  onOpenLegalDoc?: (docId: LegalDocKey) => void;
  externalJump?: {
    cityId?: string;
    category?: ServiceCategory;
    itemId?: string;
    date?: string;
    targetStep?: number;
    targetDayLabel?: string;
    nonce: number;
  } | null;
}

type ExplorerSpace =
  | 'overview'
  | 'benin_guide'
  | 'accommodations'
  | 'transports'
  | 'sites'
  | 'services';

const ALL_CATEGORIES: ServiceCategory[] = [
  'accommodation',
  'transport',
  'site',
  'translation',
  'restaurant',
  'shopping',
  'wellness',
];

const STANDING_OPTIONS: Array<{ value: StandingLevel | 'all'; label: string }> = [
  { value: 'all', label: 'Tous standings' },
  { value: 'luxe', label: '5★ Luxe & Prestige' },
  { value: 'haut_de_gamme', label: '4★ Haut de Gamme & Affaires' },
  { value: 'intermediaire', label: '3★ Confort & Intermédiaire' },
  { value: 'maison_hotes', label: 'Maisons d’Hôtes & Boutique' },
  { value: 'ecolodge', label: 'Écolodges & Nature' },
  { value: 'residence_meublee', label: 'Résidences & Appart-Hôtels' },
  { value: 'economique', label: 'Économique & Étape' },
];

function convertDisplayPrice(
  amount: number,
  from: string,
  to: CurrencyCode,
  rates?: Record<'EUR' | 'XOF' | 'USD', number>
): string {
  const normalizedFrom = from.trim().toUpperCase();
  const normalizedTo = String(to).trim().toUpperCase();
  const zeroDecimal = new Set([
    'XOF',
    'XAF',
    'JPY',
    'KRW',
    'VND',
    'NGN',
    'CLP',
    'COP',
    'PYG',
    'IDR',
    'UGX',
    'TZS',
    'RWF',
    'MGA',
    'GNF',
  ]);
  const displayFrom = normalizedFrom === 'XOF' ? 'FCFA' : normalizedFrom;
  if (normalizedFrom === normalizedTo) {
    return `${amount.toLocaleString('fr-FR')} ${displayFrom}`;
  }
  const converted = convertCurrencyIndicative(amount, normalizedFrom, normalizedTo, rates);
  const formatted = zeroDecimal.has(normalizedTo)
    ? Math.round(converted).toLocaleString('fr-FR')
    : converted.toFixed(2);
  const displayTo = normalizedTo === 'XOF' ? 'FCFA' : normalizedTo;
  return `${amount.toLocaleString('fr-FR')} ${displayFrom} (≈ ${formatted} ${displayTo})`;
}

export function ExplorerView({
  locale,
  onChangeLocale,
  currency,
  onChangeCurrency,
  defaultCountryCode,
  onChangeCountryCode,
  countryOperationalStates,
  isAdmin = false,
  isAdminPreview = false,
  onAdminPreviewCountry,
  onExitAdminPreview,
  onAdminUpsertCatalogueService,
  onAdminDeleteCatalogueService,
  onGoHome: _onGoHome,
  rateInfo,
  catalogue,
  isLoadingServices = false,
  pilotStocks = [],
  isLoadingStocks = false,
  providerOffers = [],
  culturalStories,
  countrySetting,
  isSignedIn,
  authUserUid = null,
  smartJourneyCtaLabel,
  onRequireSignIn,
  onOpenJourneyTab,
  onAddServiceToJourney,
  onRequestReservation,
  onSubmitCulturalStory,
  approvedReviews = [],
  plannedItems = [],
  activeFolderStartDate,
  activeFolderEndDate,
  activeFolderTravelersCount,
  activeFolderLodgingCityId,
  activeFolderArrivalFlightTime,
  activeFolderReturnFlightTime,
  isFolderReadOnly = false,
  lastAdditionFeedback = null,
  onClearLastAddition,
  emergencyNumbers = DEFAULT_EMERGENCY_NUMBERS_BJ,
  realLocalContributionTotalXof = 0,
  onOpenLegalDoc,
  externalJump,
}: ExplorerViewProps) {
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;
  const allowDemoData = Boolean(countrySetting?.includeDemoData);
  const effectiveCountryStates = countryOperationalStates || countrySetting?.countryOperationalStates;

  const [space, setSpace] = useState<ExplorerSpace>('overview');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(
    defaultCountryCode || 'CI'
  );

  useEffect(() => {
    if (defaultCountryCode && defaultCountryCode !== selectedCountryCode) {
      setSelectedCountryCode(defaultCountryCode);
      setSelectedCityId('all');
    }
  }, [defaultCountryCode, selectedCountryCode]);

  const [selectedCityId, setSelectedCityId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'all'>('all');

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [space, selectedCategory, selectedCityId, externalJump?.nonce]);

  const [standingFilter, setStandingFilter] = useState<StandingLevel | 'all'>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | 'real_only' | DataOriginType>('real_only');
  const [maxBudgetXof, setMaxBudgetXof] = useState<string>('');
  const [sortBy, setSortBy] = useState<
    'recommended' | 'price_asc' | 'price_desc' | 'rating_desc'
  >('recommended');
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadFavoriteIds(authUserUid)
  );
  const [showMapPanel, setShowMapPanel] = useState<boolean>(false);
  const [visibleLimit, setVisibleLimit] = useState<number>(24);
  const [ciHeroSlideIdx, setCiHeroSlideIdx] = useState<number>(0);
  const featuredTrackRef = useRef<HTMLDivElement | null>(null);
  const actionModalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFavoriteIds(loadFavoriteIds(authUserUid));
    return subscribeFavorites(authUserUid, setFavoriteIds);
  }, [authUserUid]);

  const handleToggleFavorite = (serviceId: string) => {
    const { ids } = toggleFavoriteId(serviceId, authUserUid);
    setFavoriteIds(ids);
  };

  const reviewStatsByServiceId = useMemo(() => {
    const map: Record<string, { sum: number; count: number; avg: number }> = {};
    for (const rv of approvedReviews) {
      if (rv.moderationStatus !== 'approved') continue;
      if (!map[rv.serviceId]) {
        map[rv.serviceId] = { sum: 0, count: 0, avg: 0 };
      }
      map[rv.serviceId].sum += Number(rv.rating) || 0;
      map[rv.serviceId].count += 1;
      map[rv.serviceId].avg =
        Math.round((map[rv.serviceId].sum / map[rv.serviceId].count) * 10) / 10;
    }
    return map;
  }, [approvedReviews]);

  // Detail modal & Accommodation comparator (up to 3 items)
  const [detailItem, setDetailItem] = useState<CatalogueItem | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);

  // Admin-only catalogue modal & delete confirm state
  const [adminModalState, setAdminModalState] = useState<{
    isOpen: boolean;
    mode: AdminCatalogueModalMode;
    item: CatalogueItem | null;
    cityId?: string;
  }>({ isOpen: false, mode: 'edit', item: null });
  const [adminDeleteConfirmItem, setAdminDeleteConfirmItem] = useState<CatalogueItem | null>(null);
  const [adminActionBusyId, setAdminActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!detailItem) return;
    const latest = catalogue.find((c) => c.id === detailItem.id);
    if (latest && latest !== detailItem) {
      setDetailItem(latest);
    }
  }, [catalogue, detailItem]);

  // Inline booking / folder modal drawer state
  const [selectedItemForAction, setSelectedItemForAction] = useState<{
    item: CatalogueItem;
    mode: 'folder' | 'booking';
  } | null>(null);
  const [actionDate, setActionDate] = useState<string>(
    () => getDefaultStayDates(1, 1).arrivalDate
  );
  const [actionCheckOutDate, setActionCheckOutDate] = useState<string>(
    () => getDefaultStayDates(1, 1).departureDate
  );
  const [actionTime, setActionTime] = useState<string>('10:00');
  const [actionTransportScope, setActionTransportScope] = useState<TransportScope>('single_day');
  const [actionParticipants, setActionParticipants] = useState<number>(2);
  const [actionPickupLocation, setActionPickupLocation] = useState<string>('');
  const [actionDropoffLocation, setActionDropoffLocation] = useState<string>('');
  const [actionShoppingDeliveryMode, setActionShoppingDeliveryMode] = useState<
    'livraison_hotel' | 'retrait_boutique' | 'remise_guide'
  >('retrait_boutique');
  const [actionShoppingAddress, setActionShoppingAddress] = useState<string>('');
  const [actionQuantitiesByOfferId, setActionQuantitiesByOfferId] = useState<Record<string, number>>({});
  const [actionStockId, setActionStockId] = useState<string>('');
  const [actionNotes, setActionNotes] = useState<string>('');
  const [isSubmittingAction, setIsSubmittingAction] = useState<boolean>(false);
  const [actionFieldErrors, setActionFieldErrors] = useState<{
    date?: string;
    checkOutDate?: string;
    participants?: string;
    pickupLocation?: string;
    dropoffLocation?: string;
    shoppingAddress?: string;
    notes?: string;
  }>({});

  useEffect(() => {
    if (selectedItemForAction && actionModalRef.current) {
      actionModalRef.current.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [selectedItemForAction]);

  const hasLockedFolderStay = Boolean(
    activeFolderStartDate && activeFolderEndDate && activeFolderEndDate > activeFolderStartDate
  );

  const openActionModal = (
    item: CatalogueItem,
    mode: 'folder' | 'booking',
    prefill?: ServiceBookingPrefill
  ) => {
    if (isFolderReadOnly) return;
    const itemOffers = resolveServiceOffers(item, providerOffers);
    const initTravelers =
      prefill?.participants || Math.max(1, Number(activeFolderTravelersCount || 2));
    const defaultRoomQty =
      item.category === 'accommodation' ? getRecommendedMinRooms(initTravelers) : 1;
    const defaultQty =
      prefill?.quantitiesByOfferId && Object.keys(prefill.quantitiesByOfferId).length > 0
        ? { ...prefill.quantitiesByOfferId }
        : itemOffers.length > 0
        ? { [itemOffers[0].id]: defaultRoomQty }
        : {};
    const isStayWideCat = item.category === 'accommodation' || item.category === 'transport';
    const nextDate =
      prefill?.date ||
      (isStayWideCat && activeFolderStartDate ? activeFolderStartDate : externalJump?.date) ||
      activeFolderStartDate ||
      (actionDate >= getTodayIso() ? actionDate : getDefaultStayDates(1, 1).arrivalDate);
    const nextCheckOut =
      prefill?.checkOutDate ||
      (isStayWideCat && hasLockedFolderStay
        ? activeFolderEndDate!
        : actionCheckOutDate > nextDate
        ? actionCheckOutDate
        : addDaysIso(nextDate, 1));
    const availSlotsForOpen =
      item.category !== 'accommodation'
        ? getAvailableTimeSlotsForDay({
            existingItems: plannedItems,
            date: nextDate,
            cityId: item.cityId,
            category: item.category,
            durationMinutes: item.durationMinutes,
            openingHours: item.openingHours,
            folderStartDate: activeFolderStartDate,
            folderEndDate: activeFolderEndDate,
            arrivalFlightTime: activeFolderArrivalFlightTime,
            returnFlightTime: activeFolderReturnFlightTime,
            serviceId: item.id,
            serviceTitle: item.title,
          })
        : [];
    const firstAvailOpen = availSlotsForOpen[0]?.startTime;
    const smartTime =
      (prefill?.time && availSlotsForOpen.some((s) => s.startTime === prefill.time)
        ? prefill.time
        : firstAvailOpen) || '';
    const inferredScope: TransportScope =
      item.category === 'transport' ? 'multi_day' : 'single_day';
    setActionDate(nextDate);
    setActionCheckOutDate(nextCheckOut);
    setActionTime(smartTime);
    setActionTransportScope(inferredScope);
    setActionParticipants(initTravelers);
    setActionPickupLocation(prefill?.pickupLocation || '');
    setActionDropoffLocation(prefill?.dropoffLocation || '');
    setActionShoppingDeliveryMode(prefill?.shoppingDeliveryMode || 'retrait_boutique');
    setActionShoppingAddress(prefill?.shoppingAddress || '');
    setActionQuantitiesByOfferId(defaultQty);
    setActionNotes(prefill?.notes || '');
    setActionFieldErrors({});
    setSelectedItemForAction({ item, mode });
  };

  // Cultural story contribution state
  const [showStoryForm, setShowStoryForm] = useState<boolean>(false);
  const [storyCity, setStoryCity] = useState<string>('abidjan');
  const [storyTitle, setStoryTitle] = useState<string>('');
  const [storyBody, setStoryBody] = useState<string>('');
  const [storyFieldErrors, setStoryFieldErrors] = useState<{ title?: string; body?: string }>({});
  const [isSavingStory, setIsSavingStory] = useState<boolean>(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!externalJump) return;
    if (externalJump.date) {
      setActionDate(externalJump.date);
    }
    if (externalJump.cityId) {
      setSelectedCityId(externalJump.cityId);
    } else {
      setSelectedCityId('all');
    }
    if (externalJump.category === 'accommodation') {
      setSpace('accommodations');
      setSelectedCategory('accommodation');
    } else if (externalJump.category === 'transport') {
      setSpace('transports');
      setSelectedCategory('transport');
    } else if (externalJump.category === 'site') {
      setSpace('sites');
      setSelectedCategory('site');
    } else if (externalJump.category) {
      setSpace('services');
      setSelectedCategory(externalJump.category);
    } else if (externalJump.cityId) {
      setSpace('overview');
      setSelectedCategory('all');
    }
    if (externalJump.itemId) {
      const target = catalogue.find(
        (c) =>
          c.id === externalJump.itemId &&
          (isAdmin || isCountryOpen(c.countryCode || 'CI', effectiveCountryStates, isAdmin))
      );
      if (target) {
        setDetailItem(target);
      }
    }
  }, [externalJump, catalogue, effectiveCountryStates, isAdmin]);

  const countriesRegistry = useCountriesRegistry(selectedCountryCode, isAdmin);
  const activeCountry =
    countriesRegistry.find((c) => c.code === selectedCountryCode) ||
    countriesRegistry.find((c) => c.code === 'CI') ||
    countriesRegistry[0];

  const prevCountryCodeRef = useRef<string>(activeCountry.code);
  useEffect(() => {
    setCompareIds([]);
    if (prevCountryCodeRef.current !== activeCountry.code) {
      prevCountryCodeRef.current = activeCountry.code;
      setSelectedCityId('all');
      setMaxBudgetXof('');
      setLanguageFilter('all');
    }
    if (activeCountry.cities.length > 0) {
      setStoryCity((prev) =>
        activeCountry.cities.some((c) => c.id === prev) ? prev : activeCountry.cities[0].id
      );
    }
  }, [activeCountry.code, activeCountry.cities]);

  const cityReadinessByCityId = useMemo(
    () =>
      evaluateCountryCitiesBookability(
        activeCountry.code,
        activeCountry.cities.map((c) => c.id),
        catalogue
      ),
    [activeCountry.code, activeCountry.cities, catalogue]
  );

  const selectedCityReadiness =
    selectedCityId && selectedCityId !== 'all'
      ? cityReadinessByCityId[selectedCityId] ||
        evaluateCityBookability(activeCountry.code, selectedCityId, catalogue)
      : null;

  // Category lock according to active dedicated space (B1: preserve sub-category selection inside 'services')
  const effectiveCategoryFilter = useMemo((): ServiceCategory | 'all' | 'services_group' => {
    if (space === 'accommodations') return 'accommodation';
    if (space === 'transports') return 'transport';
    if (space === 'sites') return 'site';
    if (space === 'services') {
      if (['restaurant', 'translation', 'shopping', 'wellness', 'guide'].includes(selectedCategory)) {
        return selectedCategory;
      }
      return 'services_group';
    }
    return selectedCategory;
  }, [space, selectedCategory]);

  const { filteredItems, isAbidjanTransportFallback } = useMemo(() => {
    const canViewCountry =
      isAdmin || isAdminPreview || isCountryOpen(selectedCountryCode, effectiveCountryStates, isAdmin);
    if (!canViewCountry) {
      return { filteredItems: [], isAbidjanTransportFallback: false };
    }
    const matchesFilters = (item: CatalogueItem, targetCityFilter: string) => {
      // Masquer les fiches brouillons / doublons archivés pour le public (visibles Admin uniquement)
      if (!isAdmin && item.status !== 'published') return false;
      // 5.8: Completely hide demo_test listings in production unless explicitly enabled by Admin
      if (item.dataOrigin === 'demo_test' && !allowDemoData && !isAdmin) return false;
      if (item.countryCode !== selectedCountryCode) return false;
      if (
        !isAdmin &&
        !isAdminPreview &&
        !isCountryOpen(item.countryCode || selectedCountryCode, effectiveCountryStates, isAdmin)
      ) {
        return false;
      }
      if (targetCityFilter !== 'all' && item.cityId !== targetCityFilter) return false;

      if (effectiveCategoryFilter === 'services_group') {
        if (!['translation', 'wellness', 'restaurant', 'shopping', 'guide'].includes(item.category)) {
          return false;
        }
      } else if (effectiveCategoryFilter !== 'all' && item.category !== effectiveCategoryFilter) {
        return false;
      }

      if (originFilter === 'real_only') {
        if (item.dataOrigin === 'demo_test') return false;
      } else if (originFilter !== 'all' && item.dataOrigin !== originFilter) {
        return false;
      }

      if (standingFilter !== 'all' && item.standing !== standingFilter) return false;

      if (languageFilter !== 'all') {
        const langs = (item.languagesSpoken || []).map((l) => l.toLowerCase());
        if (!langs.some((l) => l.includes(languageFilter.toLowerCase()))) return false;
      }

      if (maxBudgetXof.trim() !== '') {
        const cap = Number(maxBudgetXof);
        if (
          Number.isFinite(cap) &&
          cap > 0 &&
          item.priceKnown !== false &&
          item.priceAmount > cap
        ) {
          return false;
        }
      }
      if (favoritesOnly && !favoriteIds.includes(item.id)) {
        return false;
      }
      return true;
    };

    const getNormalizedXof = (item: CatalogueItem): number | null => {
      if (item.priceKnown === false || item.priceAmount <= 0) return null;
      return convertCurrencyIndicative(item.priceAmount, item.currency, 'XOF', rateInfo?.rates);
    };

    const sortList = (itemsList: CatalogueItem[]) =>
      itemsList.sort((a, b) => {
        if (sortBy === 'price_asc') {
          const pa = getNormalizedXof(a);
          const pb = getNormalizedXof(b);
          if (pa === null && pb !== null) return 1;
          if (pb === null && pa !== null) return -1;
          if (pa !== null && pb !== null && pa !== pb) return pa - pb;
        } else if (sortBy === 'price_desc') {
          const pa = getNormalizedXof(a);
          const pb = getNormalizedXof(b);
          if (pa === null && pb !== null) return 1;
          if (pb === null && pa !== null) return -1;
          if (pa !== null && pb !== null && pa !== pb) return pb - pa;
        } else if (sortBy === 'rating_desc') {
          const ra = reviewStatsByServiceId[a.id]?.avg || 0;
          const rb = reviewStatsByServiceId[b.id]?.avg || 0;
          if (rb !== ra) return rb - ra;
        }
        const aPartner =
          !isAmaroOwnAssistanceOffer(a) &&
          (a.dataOrigin === 'verified_partner' || Boolean(a.pilotConventionSigned))
            ? 1
            : 0;
        const bPartner =
          !isAmaroOwnAssistanceOffer(b) &&
          (b.dataOrigin === 'verified_partner' || Boolean(b.pilotConventionSigned))
            ? 1
            : 0;
        if (bPartner !== aPartner) return bPartner - aPartner;
        return 0;
      });

    const strictList = catalogue.filter((item) => matchesFilters(item, selectedCityId));
    if (
      strictList.length === 0 &&
      effectiveCategoryFilter === 'transport' &&
      selectedCityId !== 'all' &&
      selectedCityId !== 'abidjan'
    ) {
      const abidjanList = catalogue.filter((item) => matchesFilters(item, 'abidjan'));
      if (abidjanList.length > 0) {
        return {
          filteredItems: sortList(abidjanList),
          isAbidjanTransportFallback: true,
        };
      }
    }

    return {
      filteredItems: sortList(strictList),
      isAbidjanTransportFallback: false,
    };
  }, [
    catalogue,
    allowDemoData,
    selectedCountryCode,
    effectiveCountryStates,
    isAdmin,
    isAdminPreview,
    selectedCityId,
    effectiveCategoryFilter,
    originFilter,
    standingFilter,
    languageFilter,
    maxBudgetXof,
    favoritesOnly,
    favoriteIds,
    sortBy,
    rateInfo?.rates,
    reviewStatsByServiceId,
  ]);

  const compareItems = useMemo(
    () => catalogue.filter((it) => compareIds.includes(it.id)),
    [catalogue, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const formatItemPrice = (item: CatalogueItem): string => {
    if (item.priceKnown === false) {
      return t.common.priceOnRequest;
    }
    return convertDisplayPrice(item.priceAmount, item.currency, currency, rateInfo?.rates);
  };

  useEffect(() => {
    if (activeCountry.code !== 'CI') return;
    if (selectedCategory === 'restaurant') {
      const idx = CI_HERO_CAROUSEL_SLIDES.findIndex((s) => s.id === 'gastronomie-maquis');
      if (idx >= 0) {
        setCiHeroSlideIdx(idx);
        return;
      }
    }
    if (selectedCityId && selectedCityId !== 'all') {
      const idx = CI_HERO_CAROUSEL_SLIDES.findIndex((s) => s.cityId === selectedCityId);
      if (idx >= 0) {
        setCiHeroSlideIdx(idx);
      }
    }
  }, [activeCountry.code, selectedCityId, selectedCategory]);

  const heroImage = useMemo(() => {
    if (activeCountry.code === 'CI') {
      const hasSpecificFilter =
        (selectedCityId && selectedCityId !== 'all') || selectedCategory !== 'all';
      const slide = hasSpecificFilter
        ? resolveCiHeroSlideForFilter(selectedCityId, selectedCategory)
        : CI_HERO_CAROUSEL_SLIDES[ciHeroSlideIdx] || CI_HERO_CAROUSEL_SLIDES[0];
      return {
        src: slide.src,
        alt: slide.alt,
        license: `${slide.regionLabel} · Illustration éditoriale AMARO`,
        title: slide.title,
      };
    }
    if (activeCountry.code !== 'BJ') {
      return null;
    }
    if (selectedCityId === 'ouidah') return EDITORIAL_IMAGES.porte_non_retour_ouidah;
    if (selectedCityId === 'portonovo') return EDITORIAL_IMAGES.portonovo_heritage;
    if (selectedCityId === 'abomey' || selectedCityId === 'bohicon') return EDITORIAL_IMAGES.abomey_royal;
    if (selectedCityId === 'grandpopo') return EDITORIAL_IMAGES.casadelpapa_ouidah_beach;
    if (selectedCityId === 'natitingou') return EDITORIAL_IMAGES.atacora_tata;
    if (selectedCityId === 'parakou') return EDITORIAL_IMAGES.parakou_heritage;
    if (selectedCityId === 'dassa') return EDITORIAL_IMAGES.dassa_hills;
    if (selectedCategory === 'restaurant') return EDITORIAL_IMAGES.benin_gastronomie_repas;
    if (selectedCategory === 'transport') return EDITORIAL_IMAGES.transport_tourisme_suv;
    if (selectedCategory === 'accommodation') return EDITORIAL_IMAGES.sofitel_cotonou_luxury;
    return EDITORIAL_IMAGES.monument_amazone_cotonou;
  }, [activeCountry.code, selectedCityId, selectedCategory, ciHeroSlideIdx]);

  const modalOffers = useMemo(
    () =>
      selectedItemForAction
        ? resolveServiceOffers(selectedItemForAction.item, providerOffers)
        : [],
    [selectedItemForAction, providerOffers]
  );

  const modalSelectedRequests = useMemo(
    () =>
      Object.entries(actionQuantitiesByOfferId)
        .filter(([, q]) => q > 0)
        .map(([offerId, quantity]) => ({ offerId, quantity })),
    [actionQuantitiesByOfferId]
  );

  const actionStayNights = useMemo(() => {
    if (!selectedItemForAction) return 1;
    const isRange =
      selectedItemForAction.item.category === 'accommodation' ||
      (selectedItemForAction.item.category === 'transport' && actionTransportScope === 'multi_day');
    if (!isRange) return 1;
    const diff = Math.round(
      (Date.parse(`${actionCheckOutDate}T00:00:00Z`) - Date.parse(`${actionDate}T00:00:00Z`)) /
        86_400_000
    );
    return Math.max(1, Number.isFinite(diff) ? diff : 1);
  }, [selectedItemForAction, actionDate, actionCheckOutDate, actionTransportScope]);

  const availableTimeSlots = useMemo(() => {
    if (!selectedItemForAction || selectedItemForAction.item.category === 'accommodation') {
      return [];
    }
    return getAvailableTimeSlotsForDay({
      existingItems: plannedItems,
      date: actionDate,
      cityId: selectedItemForAction.item.cityId,
      category: selectedItemForAction.item.category,
      durationMinutes: selectedItemForAction.item.durationMinutes,
      openingHours: selectedItemForAction.item.openingHours,
      folderStartDate: activeFolderStartDate,
      folderEndDate: activeFolderEndDate,
      arrivalFlightTime: activeFolderArrivalFlightTime,
      returnFlightTime: activeFolderReturnFlightTime,
      serviceId: selectedItemForAction.item.id,
      serviceTitle: selectedItemForAction.item.title,
    });
  }, [
    selectedItemForAction,
    plannedItems,
    actionDate,
    activeFolderStartDate,
    activeFolderEndDate,
    activeFolderArrivalFlightTime,
    activeFolderReturnFlightTime,
  ]);

  useEffect(() => {
    if (!selectedItemForAction || selectedItemForAction.item.category === 'accommodation') return;
    if (availableTimeSlots.length === 0) {
      if (actionTime !== '') setActionTime('');
      return;
    }
    if (!availableTimeSlots.some((s) => s.startTime === actionTime)) {
      setActionTime(availableTimeSlots[0].startTime);
    }
  }, [selectedItemForAction, availableTimeSlots, actionTime]);

  const actionTimeValidation = useMemo(() => {
    if (!selectedItemForAction || selectedItemForAction.item.category === 'accommodation') {
      return { valid: true as const };
    }
    return validateCandidateSlotTime({
      existingItems: plannedItems,
      date: actionDate,
      startTime: actionTime,
      cityId: selectedItemForAction.item.cityId,
      category: selectedItemForAction.item.category,
      durationMinutes: selectedItemForAction.item.durationMinutes,
      openingHours: selectedItemForAction.item.openingHours,
      folderStartDate: activeFolderStartDate,
      folderEndDate: activeFolderEndDate,
      arrivalFlightTime: activeFolderArrivalFlightTime,
      returnFlightTime: activeFolderReturnFlightTime,
      serviceId: selectedItemForAction.item.id,
      serviceTitle: selectedItemForAction.item.title,
    });
  }, [
    selectedItemForAction,
    plannedItems,
    actionDate,
    actionTime,
    activeFolderStartDate,
    activeFolderEndDate,
    activeFolderArrivalFlightTime,
    activeFolderReturnFlightTime,
  ]);

  const transportCoverageConflict = useMemo(() => {
    if (!selectedItemForAction || selectedItemForAction.item.category !== 'transport') {
      return null;
    }
    return checkTransportCoverageConflict(plannedItems, {
      date: actionDate,
      checkOutDate: actionTransportScope === 'multi_day' ? actionCheckOutDate : undefined,
      transportScope: actionTransportScope,
      serviceId: selectedItemForAction.item.id,
      serviceTitle: selectedItemForAction.item.title,
      startTime: actionTime,
    });
  }, [selectedItemForAction, plannedItems, actionDate, actionCheckOutDate, actionTransportScope, actionTime]);

  const lodgingRoadAdvisory = useMemo(() => {
    if (!selectedItemForAction) return null;
    const compat = checkDayGeographicCompatibility({
      existingItems: plannedItems,
      date: actionDate,
      checkOutDate:
        selectedItemForAction.item.category === 'accommodation'
          ? actionCheckOutDate
          : undefined,
      candidateCityId: selectedItemForAction.item.cityId,
      candidateCategory: selectedItemForAction.item.category,
      candidateDurationMinutes: selectedItemForAction.item.durationMinutes,
      folderStartDate: activeFolderStartDate,
      folderEndDate: activeFolderEndDate,
      arrivalFlightTime: activeFolderArrivalFlightTime,
      returnFlightTime: activeFolderReturnFlightTime,
    });
    if (compat.compatible) return null;
    return {
      tooFarSameDay: !compat.compatible,
      message: compat.reason || '',
    };
  }, [
    selectedItemForAction,
    plannedItems,
    actionDate,
    actionCheckOutDate,
    activeFolderStartDate,
    activeFolderEndDate,
    activeFolderArrivalFlightTime,
    activeFolderReturnFlightTime,
  ]);

  const shoppingDeliveryMissingAddress = Boolean(
    selectedItemForAction?.item.category === 'shopping' &&
      actionShoppingDeliveryMode === 'livraison_hotel' &&
      actionShoppingAddress.trim().length < 3
  );

  const modalOfferValidation = useMemo(() => {
    if (!selectedItemForAction) return null;
    return validateAndPriceOfferSelection({
      category: selectedItemForAction.item.category,
      serviceCurrency: selectedItemForAction.item.currency,
      defaultUnitCapacity: selectedItemForAction.item.capacity,
      availableOffers: modalOffers,
      requestedLines: modalSelectedRequests,
      totalTravelers: actionParticipants,
      defaultDurationUnits: actionStayNights,
      rates: rateInfo?.rates,
    });
  }, [
    selectedItemForAction,
    modalOffers,
    modalSelectedRequests,
    actionParticipants,
    actionStayNights,
    rateInfo?.rates,
  ]);

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAction || !modalOfferValidation || !modalOfferValidation.valid) return;
    if (
      isFolderReadOnly ||
      transportCoverageConflict ||
      lodgingRoadAdvisory?.tooFarSameDay ||
      !actionTimeValidation.valid ||
      shoppingDeliveryMissingAddress
    ) {
      return;
    }

    const nextFieldErrors: {
      date?: string;
      checkOutDate?: string;
      participants?: string;
      pickupLocation?: string;
      dropoffLocation?: string;
      shoppingAddress?: string;
      notes?: string;
    } = {};

    const isRangeBooking =
      selectedItemForAction.item.category === 'accommodation' ||
      (selectedItemForAction.item.category === 'transport' && actionTransportScope === 'multi_day');
    if (isRangeBooking) {
      const rangeCheck = validateStayDates({
        arrivalDate: actionDate,
        departureDate: actionCheckOutDate,
        minAdvanceDays: 0,
        maxStayNights: 60,
      });
      if (!rangeCheck.valid) {
        if (rangeCheck.errors.arrivalDate) nextFieldErrors.date = rangeCheck.errors.arrivalDate;
        if (rangeCheck.errors.departureDate) nextFieldErrors.checkOutDate = rangeCheck.errors.departureDate;
      }
    } else {
      const dateCheck = validateDateWithinStayOrFuture({
        date: actionDate,
        stayStartDate: activeFolderStartDate,
        stayEndDate: activeFolderEndDate,
      });
      if (!dateCheck.valid) {
        nextFieldErrors.date = dateCheck.error;
      }
    }

    if (!Number.isInteger(Number(actionParticipants)) || actionParticipants < 1 || actionParticipants > 30) {
      nextFieldErrors.participants = 'Indiquez un nombre entier entre 1 et 30 voyageurs (ex. : 2).';
    }

    let cleanPickup = '';
    let cleanDropoff = '';
    if (selectedItemForAction.item.category === 'transport') {
      const pCheck = sanitizePlainText(actionPickupLocation, {
        fieldLabel: 'Lieu de prise en charge',
        required: false,
        maxLength: 120,
      });
      if (!pCheck.valid) nextFieldErrors.pickupLocation = pCheck.error;
      else cleanPickup = pCheck.value || '';

      const dCheck = sanitizePlainText(actionDropoffLocation, {
        fieldLabel: 'Lieu de destination',
        required: false,
        maxLength: 120,
      });
      if (!dCheck.valid) nextFieldErrors.dropoffLocation = dCheck.error;
      else cleanDropoff = dCheck.value || '';
    }

    let cleanShoppingAddr = '';
    if (selectedItemForAction.item.category === 'shopping' && actionShoppingDeliveryMode === 'livraison_hotel') {
      const sCheck = sanitizePlainText(actionShoppingAddress, {
        fieldLabel: 'Adresse de livraison',
        required: true,
        minLength: 3,
        maxLength: 180,
      });
      if (!sCheck.valid) nextFieldErrors.shoppingAddress = sCheck.error;
      else cleanShoppingAddr = sCheck.value || '';
    }

    const notesCheck = sanitizePlainText(actionNotes, {
      fieldLabel: 'Note personnelle',
      required: false,
      maxLength: 500,
    });
    if (!notesCheck.valid) {
      nextFieldErrors.notes = notesCheck.error;
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setActionFieldErrors(nextFieldErrors);
      return;
    }
    setActionFieldErrors({});

    if (selectedItemForAction.mode !== 'folder' && !isSignedIn) {
      onRequireSignIn();
      return;
    }
    setIsSubmittingAction(true);
    try {
      const offerSummary = modalOfferValidation.selectedLines
        .map((ln) => `${ln.quantity}× ${ln.offerName}`)
        .join(', ');
      const shoppingDropoffLabel =
        selectedItemForAction.item.category === 'shopping'
          ? actionShoppingDeliveryMode === 'livraison_hotel'
            ? `Livraison hébergement : ${cleanShoppingAddr}`
            : actionShoppingDeliveryMode === 'remise_guide'
            ? 'Remise via le chauffeur ou guide AMARO'
            : 'Retrait sur place en boutique'
          : '';
      const extras: ExplorerBookingExtras = {
        selectedOffers: modalOfferValidation.selectedLines,
        selectedOffersPayload: modalSelectedRequests,
        checkOutDate:
          selectedItemForAction.item.category === 'accommodation' ||
          (selectedItemForAction.item.category === 'transport' && actionTransportScope === 'multi_day')
            ? actionCheckOutDate
            : undefined,
        transportScope:
          selectedItemForAction.item.category === 'transport' ? actionTransportScope : undefined,
        pickupLocation:
          selectedItemForAction.item.category === 'transport' && cleanPickup
            ? cleanPickup
            : undefined,
        dropoffLocation:
          selectedItemForAction.item.category === 'transport' && cleanDropoff
            ? cleanDropoff
            : shoppingDropoffLabel || undefined,
        shoppingDeliveryMode:
          selectedItemForAction.item.category === 'shopping'
            ? actionShoppingDeliveryMode
            : undefined,
        shoppingAddress:
          selectedItemForAction.item.category === 'shopping' &&
          actionShoppingDeliveryMode === 'livraison_hotel'
            ? cleanShoppingAddr
            : undefined,
        estimatedCost: modalOfferValidation.providerSubtotalInServiceCurrency,
        hasPriceToVerify: modalOfferValidation.hasPriceToVerify,
      };
      let actionOk: boolean | void = true;
      if (selectedItemForAction.mode === 'folder') {
        const composedNote = [
          offerSummary ? `Offres : ${offerSummary}` : '',
          shoppingDropoffLabel ? `Mode remise : ${shoppingDropoffLabel}` : '',
          notesCheck.value,
        ]
          .filter(Boolean)
          .join(' · ');
        actionOk = await onAddServiceToJourney(
          selectedItemForAction.item,
          actionDate,
          actionTime,
          composedNote,
          extras
        );
      } else {
        actionOk = await onRequestReservation(
          selectedItemForAction.item,
          actionDate,
          actionTime,
          actionParticipants,
          actionStockId || undefined,
          extras
        );
      }
      if (actionOk !== false) {
        setSelectedItemForAction(null);
        setDetailItem(null);
        setShowCompareModal(false);
        setActionQuantitiesByOfferId({});
        setActionStockId('');
        setActionNotes('');
        setActionFieldErrors({});
        onOpenJourneyTab();
      }
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleDirectDetailAddToJourney = async (
    item: CatalogueItem,
    prefill?: ServiceBookingPrefill
  ): Promise<boolean> => {
    const resolvedTime = prefill?.time || (item.category === 'accommodation' ? '14:00' : '');
    if (!prefill || !prefill.date || !resolvedTime) {
      openActionModal(item, 'folder', prefill);
      return true;
    }
    const itemOffers = resolveServiceOffers(item, providerOffers);
    const reqLines = Object.entries(prefill.quantitiesByOfferId || {})
      .filter(([, q]) => q > 0)
      .map(([offerId, quantity]) => ({ offerId, quantity }));
    const isRange =
      item.category === 'accommodation' || item.category === 'transport';
    const nights =
      isRange && prefill.checkOutDate
        ? Math.max(
            1,
            Math.round(
              (Date.parse(`${prefill.checkOutDate}T00:00:00Z`) -
                Date.parse(`${prefill.date}T00:00:00Z`)) /
                86_400_000
            ) || 1
          )
        : 1;
    const validation = validateAndPriceOfferSelection({
      category: item.category,
      serviceCurrency: item.currency,
      defaultUnitCapacity: item.capacity,
      availableOffers: itemOffers,
      requestedLines: reqLines.length > 0 ? reqLines : itemOffers[0] ? [{ offerId: itemOffers[0].id, quantity: 1 }] : [],
      totalTravelers: prefill.participants || Math.max(1, Number(activeFolderTravelersCount || 2)),
      defaultDurationUnits: nights,
      rates: rateInfo?.rates,
    });
    if (!validation.valid) {
      openActionModal(item, 'folder', prefill);
      return true;
    }
    const offerSummary = validation.selectedLines
      .map((ln) => `${ln.quantity}× ${ln.offerName}`)
      .join(', ');
    const shoppingDropoffLabel =
      item.category === 'shopping'
        ? prefill.shoppingDeliveryMode === 'livraison_hotel' && prefill.shoppingAddress
          ? `Livraison hébergement : ${prefill.shoppingAddress}`
          : prefill.shoppingDeliveryMode === 'remise_guide'
          ? 'Remise via le chauffeur ou guide AMARO'
          : 'Retrait sur place en boutique'
        : '';
    const composedNote = [
      offerSummary ? `Offres : ${offerSummary}` : '',
      shoppingDropoffLabel ? `Mode remise : ${shoppingDropoffLabel}` : '',
      prefill.notes || '',
    ]
      .filter(Boolean)
      .join(' · ');
    const extras: ExplorerBookingExtras = {
      selectedOffers: validation.selectedLines,
      selectedOffersPayload:
        reqLines.length > 0 ? reqLines : itemOffers[0] ? [{ offerId: itemOffers[0].id, quantity: 1 }] : [],
      checkOutDate: isRange ? prefill.checkOutDate : undefined,
      transportScope: item.category === 'transport' ? 'multi_day' : undefined,
      pickupLocation: item.category === 'transport' ? prefill.pickupLocation : undefined,
      dropoffLocation:
        item.category === 'transport'
          ? prefill.dropoffLocation
          : shoppingDropoffLabel || undefined,
      shoppingDeliveryMode:
        item.category === 'shopping' ? prefill.shoppingDeliveryMode : undefined,
      shoppingAddress:
        item.category === 'shopping' ? prefill.shoppingAddress : undefined,
      estimatedCost: validation.providerSubtotalInServiceCurrency,
      hasPriceToVerify: validation.hasPriceToVerify,
    };
    const ok = await onAddServiceToJourney(
      item,
      prefill.date,
      resolvedTime,
      composedNote,
      extras
    );
    if (ok !== false) {
      setDetailItem(null);
      setShowCompareModal(false);
      setSelectedItemForAction(null);
      onOpenJourneyTab();
      return true;
    }
    return false;
  };

  const handleStoryFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const titleCheck = sanitizePlainText(storyTitle, {
      fieldLabel: 'Titre du témoignage',
      required: true,
      minLength: 3,
      maxLength: 150,
    });
    const bodyCheck = sanitizePlainText(storyBody, {
      fieldLabel: 'Contenu du témoignage',
      required: true,
      minLength: 10,
      maxLength: 2400,
    });
    if (!titleCheck.valid || !bodyCheck.valid) {
      setStoryFieldErrors({
        title: titleCheck.valid ? undefined : titleCheck.error,
        body: bodyCheck.valid ? undefined : bodyCheck.error,
      });
      return;
    }
    setStoryFieldErrors({});
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setIsSavingStory(true);
    const ok = await onSubmitCulturalStory(
      storyCity,
      titleCheck.value || '',
      bodyCheck.value || ''
    );
    setIsSavingStory(false);
    if (ok) {
      setStoryTitle('');
      setStoryBody('');
      setStoryFieldErrors({});
      setShowStoryForm(false);
    }
  };

  const partnerMarginPct =
    countrySetting?.partnerMarginPercent ?? countrySetting?.commissionPercent ?? 10;
  const directoryMarginPct = countrySetting?.directoryMarginPercent ?? 6;
  const flatFee = countrySetting?.serviceFeeFlat ?? 500;

  const activeCountryCatalogue = useMemo(
    () =>
      catalogue.filter(
        (it) =>
          it.countryCode === selectedCountryCode &&
          (isAdmin ||
            isAdminPreview ||
            isCountryOpen(selectedCountryCode, effectiveCountryStates, isAdmin))
      ),
    [catalogue, selectedCountryCode, effectiveCountryStates, isAdmin, isAdminPreview]
  );

  const handleQuickAdminToggleStatus = async (item: CatalogueItem) => {
    if (!isAdmin || !onAdminUpsertCatalogueService) return;
    setAdminActionBusyId(item.id);
    try {
      const nextStatus = item.status === 'published' ? 'draft' : 'published';
      await onAdminUpsertCatalogueService({
        serviceId: item.id,
        providerId: item.providerId,
        countryCode: item.countryCode || selectedCountryCode,
        title: item.title,
        category: item.category,
        cityId: item.cityId,
        address: item.address,
        description: item.description,
        priceAmount: item.priceAmount,
        priceKnown: item.priceKnown !== false,
        durationMinutes: item.durationMinutes,
        capacity: item.capacity,
        dataOrigin: item.dataOrigin,
        verificationStatus: item.verificationStatus || 'to_confirm',
        status: nextStatus,
        imageKey: item.imageKey || 'photo_a_ajouter',
        customPhotoUrl: item.customPhotoUrl,
        photoVerified: item.photoVerified,
        photoSource: item.photoSource,
        photoUsageRights: item.photoUsageRights,
        sourceName: item.sourceName,
        sourceUrl: item.sourceUrl,
        verifiedAt: item.verifiedAt,
        contactPhone: item.contactPhone,
      });
    } finally {
      setAdminActionBusyId(null);
    }
  };

  const handleQuickAdminToggleVerify = async (item: CatalogueItem) => {
    if (!isAdmin || !onAdminUpsertCatalogueService) return;
    setAdminActionBusyId(item.id);
    try {
      const nextVerif =
        item.verificationStatus === 'verified' ? 'to_confirm' : 'verified';
      await onAdminUpsertCatalogueService({
        serviceId: item.id,
        providerId: item.providerId,
        countryCode: item.countryCode || selectedCountryCode,
        title: item.title,
        category: item.category,
        cityId: item.cityId,
        address: item.address,
        description: item.description,
        priceAmount: item.priceAmount,
        priceKnown: item.priceKnown !== false,
        durationMinutes: item.durationMinutes,
        capacity: item.capacity,
        dataOrigin: item.dataOrigin,
        verificationStatus: nextVerif,
        status: item.status || 'published',
        imageKey: item.imageKey || 'photo_a_ajouter',
        customPhotoUrl: item.customPhotoUrl,
        photoVerified: item.photoVerified,
        photoSource: item.photoSource,
        photoUsageRights: item.photoUsageRights,
        sourceName: item.sourceName,
        sourceUrl: item.sourceUrl,
        verifiedAt: new Date().toISOString().slice(0, 10),
        contactPhone: item.contactPhone,
      });
    } finally {
      setAdminActionBusyId(null);
    }
  };

  const featuredPhotoItems = useMemo(() => {
    return activeCountryCatalogue
      .filter(
        (it) =>
          it.status === 'published' &&
          it.dataOrigin !== 'demo_test' &&
          Boolean(it.customPhotoUrl && it.customPhotoUrl.trim().length > 0) &&
          !isAmaroOwnAssistanceOffer(it)
      )
      .slice(0, 12);
  }, [activeCountryCatalogue]);

  const scrollFeaturedTrack = (direction: -1 | 1) => {
    const track = featuredTrackRef.current;
    if (!track) return;
    const step = Math.max(260, Math.round(track.clientWidth * 0.72));
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const catalogueCounts = useMemo(
    () => computeDynamicCatalogueCounts(activeCountryCatalogue, allowDemoData),
    [activeCountryCatalogue, allowDemoData]
  );
  const realCount = catalogueCounts.thirdPartyCount;
  const amaroAccompanimentCount = catalogueCounts.amaroAssistanceCount;
  const realAccommodationCount = catalogueCounts.accommodationsCount;

  return (
    <div className="pb-24 md:pb-12">
      {/* Contextual Locale / Currency & Rate Transparency Bar (6.7) */}
      <div className="bg-slate-900 text-slate-200 border-b border-slate-800 px-4 md:px-8 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
            <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              {activeCountry.currency === 'XOF' || activeCountry.currency === 'XAF'
                ? rateInfo
                  ? `Conversion indicative (règlement en FCFA) · 1 EUR = 655,957 ${activeCountry.currency} · 1 EUR = ${rateInfo.rates.USD.toFixed(
                      3
                    )} USD · Source : ${rateInfo.source} (${rateInfo.updatedAt.slice(0, 10)})`
                  : `Conversion indicative (règlement en FCFA) · Parité fixe : 1 EUR = 655,957 ${activeCountry.currency}`
                : `Règlement en devise locale officielle : ${activeCountry.currency} · Conversion indicative selon parités interbancaires en vigueur`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-md">
              {(['fr', 'en'] as LocaleCode[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onChangeLocale(loc)}
                  className={`min-h-[44px] min-w-[44px] px-3 py-2 text-xs font-semibold rounded transition-colors uppercase inline-flex items-center justify-center ${
                    locale === loc
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-slate-800 p-1 rounded-md font-mono">
              {Array.from(
                new Set<CurrencyCode>([activeCountry.currency, 'EUR', 'USD', 'XOF'])
              ).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => onChangeCurrency(cur)}
                  className={`min-h-[44px] min-w-[44px] px-2.5 py-2 text-xs font-semibold rounded transition-colors inline-flex items-center justify-center ${
                    currency === cur
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Clear Dedicated Navigation Sub-Spaces (Section 8) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto">
          {[
            {
              id: 'overview' as ExplorerSpace,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span>
                    {locale === 'fr' ? 'Tous les établissements' : 'All listings'}
                  </span>
                  {isLoadingServices ? (
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-7 rounded bg-current/20 animate-pulse"
                    />
                  ) : (
                    <span className="tabular-nums">({realCount})</span>
                  )}
                </span>
              ),
              icon: Compass,
            },
            {
              id: 'benin_guide' as ExplorerSpace,
              label:
                activeCountry.code === 'BJ'
                  ? t.nav.discoverBenin
                  : locale === 'fr'
                  ? `Guide & Formalités (${activeCountry.nameFr})`
                  : `Guide & Entry (${activeCountry.nameEn})`,
              icon: BookOpen,
            },
            {
              id: 'accommodations' as ExplorerSpace,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span>{t.categories.accommodation}</span>
                  {isLoadingServices ? (
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-6 rounded bg-current/20 animate-pulse"
                    />
                  ) : (
                    <span className="tabular-nums">({realAccommodationCount})</span>
                  )}
                </span>
              ),
              icon: Building2,
            },
            { id: 'transports' as ExplorerSpace, label: t.categories.transport, icon: Car },
            { id: 'sites' as ExplorerSpace, label: t.categories.site, icon: Landmark },
            {
              id: 'services' as ExplorerSpace,
              label:
                locale === 'fr'
                  ? 'Traduction, Tables & Services'
                  : 'Translation, Dining & Services',
              icon: Languages,
            },
          ].map((nav) => {
            const Icon = nav.icon;
            const active = space === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  setSpace(nav.id);
                  if (nav.id === 'accommodations') setSelectedCategory('accommodation');
                  else if (nav.id === 'transports') setSelectedCategory('transport');
                  else if (nav.id === 'sites') setSelectedCategory('site');
                  else setSelectedCategory('all');
                  setVisibleLimit(24);
                }}
                className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* B1: Sub-category switcher when exploring Services / Restaurants / Translation / Shopping */}
      {space === 'services' && (
        <div className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 py-2">
          <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto text-xs">
            {[
              { id: 'all' as const, label: 'Tous les services' },
              { id: 'restaurant' as const, label: t.categories.restaurant },
              { id: 'translation' as const, label: 'Traduction & Interprètes' },
              { id: 'shopping' as const, label: 'Artisanat & Achats' },
              { id: 'wellness' as const, label: 'Bien-être' },
            ].map((sub) => {
              const isAct = selectedCategory === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedCategory(sub.id)}
                  className={`min-h-[40px] px-3 py-1.5 font-semibold rounded-lg whitespace-nowrap shrink-0 border transition-colors ${
                    isAct
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Contextual return bar when opened from Mon séjour */}
      {(externalJump?.targetStep || externalJump?.targetDayLabel) && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 md:px-8 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onOpenJourneyTab}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B192C] text-white font-semibold hover:bg-slate-800 transition-colors"
            >
              <span>← Retour à mon séjour</span>
            </button>
            <span className="font-semibold text-amber-950 dark:text-amber-200">
              {externalJump.targetDayLabel || `Étape ${externalJump.targetStep}`}
              {selectedCityId !== 'all' ? ` · Ville : ${selectedCityId}` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Multi-Visit Feedback Banner (stays in catalog so traveler can add more activities) */}
      {lastAdditionFeedback && (
        <div
          role="status"
          className={`border-b px-4 md:px-8 py-3 ${
            lastAdditionFeedback.success
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-1 min-w-0 flex-1">
              <p className="font-bold flex items-center gap-1.5">
                {lastAdditionFeedback.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{lastAdditionFeedback.message}</span>
              </p>
              {lastAdditionFeedback.success && (
                <p className="text-emerald-800 dark:text-emerald-200">
                  Vous pouvez continuer à ajouter d’autres visites, repas ou activités sur ce jour, ou revenir à votre parcours guidé.
                </p>
              )}
              {lastAdditionFeedback.warnings && lastAdditionFeedback.warnings.length > 0 && (
                <p className="text-amber-800 dark:text-amber-300 font-medium">
                  Note horaire : {lastAdditionFeedback.warnings[0]}
                </p>
              )}
              {lastAdditionFeedback.conflicts &&
                lastAdditionFeedback.conflicts.length > 0 &&
                lastAdditionFeedback.conflicts[0] !== lastAdditionFeedback.message && (
                  <p className="text-rose-800 dark:text-rose-200 font-medium">
                    {lastAdditionFeedback.conflicts[0]}
                  </p>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenJourneyTab}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B192C] text-white font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span>← Retour à mon séjour</span>
              </button>
              {onClearLastAddition && (
                <button
                  type="button"
                  onClick={onClearLastAddition}
                  className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-xl border border-current/25 font-semibold hover:bg-black/5 whitespace-nowrap shrink-0"
                >
                  Fermer
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Free Public Encyclopedia / National Guide View */}
      {space === 'benin_guide' ? (
        activeCountry.code === 'BJ' ? (
          <Suspense fallback={null}>
            <BeninExploreSection
              emergencyNumbers={emergencyNumbers}
              onOpenJourneyCta={onOpenJourneyTab}
              smartJourneyCtaLabel={smartJourneyCtaLabel}
              onSelectCityFilter={(cityId) => {
                setSelectedCountryCode('BJ');
                setSelectedCityId(cityId);
                setSpace('overview');
              }}
            />
          </Suspense>
        ) : (
          <CountryExploreSection
            country={activeCountry}
            locale={locale}
            onOpenJourneyCta={onOpenJourneyTab}
            smartJourneyCtaLabel={smartJourneyCtaLabel}
            onSelectCityFilter={(cityId) => {
              setSelectedCityId(cityId);
              setSpace('overview');
            }}
            catalogue={catalogue}
          />
        )
      ) : (
        <>
          {/* Hero Section (Shown on Overview — zero duplicate header CTA) */}
          {space === 'overview' && (
            <section className="bg-gradient-to-br from-[#071826] via-[#0B2235] to-[#0B2D29] text-white border-b border-emerald-950/60">
              <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                  <p className="text-xs md:text-sm font-medium text-teal-300">
                    {activeCountry.code === 'BJ'
                      ? `${t.hero.kicker} · ${
                          isLoadingServices
                            ? 'Catalogue en cours de synchronisation'
                            : `${realCount} établissements et sites tiers recensés + ${amaroAccompanimentCount} offres d’accompagnement humain AMARO`
                        }`
                      : locale === 'fr'
                      ? `Compagnon Universel de Voyage · Territoire : ${activeCountry.nameFr} (${activeCountry.continent || 'Destination AMARO'}) · ${
                          isLoadingServices
                            ? 'Synchronisation du répertoire national'
                            : `${realCount} prestations réelles recensées`
                        }`
                      : `Universal Travel Companion · Territory: ${activeCountry.nameEn} (${activeCountry.continent || 'AMARO Destination'}) · ${
                          isLoadingServices
                            ? 'Syncing national directory'
                            : `${realCount} verified real listings`
                        }`}
                  </p>
                  <h1
                    className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12]"
                    style={{ textWrap: 'balance' }}
                  >
                    {activeCountry.code === 'BJ'
                      ? t.hero.title
                      : locale === 'fr'
                      ? `Explorez ${activeCountry.nameFr}, organisez votre itinéraire et vivez votre carnet de voyage.`
                      : `Explore ${activeCountry.nameEn}, coordinate your itinerary, and keep your digital travel logbook.`}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl">
                    {activeCountry.code === 'BJ'
                      ? t.hero.subtitle
                      : locale === 'fr'
                      ? `Découvrez les hébergements vérifiés, la gastronomie locale, les sites patrimoniaux et les liaisons de transport répertoriés pour ${activeCountry.nameFr}. Composez un programme cohérent et voyagez en toute sérénité.`
                      : `Discover verified accommodations, local gastronomy, heritage landmarks, and official transport across ${activeCountry.nameEn}. Coordinate your journey seamlessly.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSpace('benin_guide')}
                      className="min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-xl transition-colors whitespace-nowrap"
                    >
                      {activeCountry.code === 'BJ'
                        ? t.hero.secondaryCta
                        : locale === 'fr'
                        ? `Guide & Formalités (${activeCountry.nameFr})`
                        : `Guide & Formalities (${activeCountry.nameEn})`}
                    </button>
                    <a
                      href="#catalogue-national"
                      className="min-h-[46px] inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white border border-white/25 hover:border-amber-300 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <span>{t.hero.catalogueCta}</span>
                      {isLoadingServices ? (
                        <span
                          aria-hidden="true"
                          className="inline-block h-3.5 w-7 rounded bg-white/25 animate-pulse"
                        />
                      ) : (
                        <span className="tabular-nums">({realCount})</span>
                      )}
                    </a>
                  </div>
                  <p className="text-xs text-slate-300 pt-1">
                    {activeCountry.code === 'BJ'
                      ? t.hero.freeNote
                      : locale === 'fr'
                      ? `Guide culturel, répertoire national de ${activeCountry.nameFr}, programme jour par jour, carnet de voyage et numéros d’urgence 100 % gratuits.`
                      : `Cultural guide, national directory of ${activeCountry.nameEn}, day-by-day planner, digital logbook, and emergency contacts are 100% free.`}
                  </p>
                </div>

                <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/15 bg-slate-900 min-h-[260px]">
                  {heroImage && !failedImages[heroImage.src] ? (
                    <>
                      <img
                        src={heroImage.src}
                        alt={heroImage.alt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [heroImage.src]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                      {activeCountry.code === 'CI' && (
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setCiHeroSlideIdx(
                                (prev) =>
                                  (prev - 1 + CI_HERO_CAROUSEL_SLIDES.length) %
                                  CI_HERO_CAROUSEL_SLIDES.length
                              )
                            }
                            aria-label="Panorama précédent"
                            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white border border-white/15"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCiHeroSlideIdx(
                                (prev) => (prev + 1) % CI_HERO_CAROUSEL_SLIDES.length
                              )
                            }
                            aria-label="Panorama suivant"
                            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg bg-black/55 hover:bg-black/80 text-white border border-white/15"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 p-4 text-xs text-slate-200 space-y-0.5">
                        <p className="font-semibold text-amber-300">{heroImage.alt}</p>
                        <p className="text-[11px] text-slate-300">{heroImage.license}</p>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col justify-between p-6 bg-gradient-to-br from-[#0B192C] via-slate-900 to-slate-800 text-white space-y-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-teal-300">
                          {activeCountry.code} · {activeCountry.continent || 'AMARO'}
                        </span>
                        <span className="font-semibold text-amber-300 font-mono">
                          Devise : {activeCountry.currency}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-xl font-bold font-display text-white">
                          {activeCountry.nameFr}
                        </h2>
                        <p className="text-xs text-slate-300 line-clamp-2">
                          {activeCountry.cities.map((c) => c.name).join(' · ')}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                        <span>Fuseau : {activeCountry.timezone.split(' ')[0]}</span>
                        <span className="inline-flex items-center gap-1 text-amber-400/90 text-xs">
                          <Camera className="w-3.5 h-3.5" />
                          <span>Il n’y a pas de photo sur le site du prestataire</span>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Single Full-Stay Transport Rule Banner */}
          {space === 'transports' && (
            <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6">
              <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-2xl text-xs sm:text-sm text-teal-950 dark:text-teal-200 space-y-1">
                <strong className="block font-display">
                  Règle Transport AMARO :
                </strong>
                <p>
                  Vous sélectionnez <strong>un seul transport pour tout le séjour</strong> (tarif journalier × nombre de jours du séjour). Il couvre l’accueil à l’aéroport à l’arrivée, vos déplacements du séjour et le retour à l’aéroport (périmètre à confirmer selon la fiche).
                </p>
              </div>
            </div>
          )}

          {/* Destination Selector Strip */}
          <section className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Destinations &amp; Régions Référencées ({activeCountry.cities.length} localités)
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {space === 'accommodations'
                    ? (locale === 'fr'
                        ? `Grand Répertoire National des Hébergements — ${activeCountry.nameFr}`
                        : `National Accommodations Directory — ${activeCountry.nameEn}`)
                    : space === 'transports'
                    ? (locale === 'fr'
                        ? `Transports Urbains, Locations & Logistique — ${activeCountry.nameFr}`
                        : `Urban Transport, Rentals & Logistics — ${activeCountry.nameEn}`)
                    : space === 'sites'
                    ? (locale === 'fr'
                        ? `Bibliothèque Patrimoniale, Naturelle & Culturelle — ${activeCountry.nameFr}`
                        : `Heritage, Natural & Cultural Sites — ${activeCountry.nameEn}`)
                    : space === 'services'
                    ? (locale === 'fr'
                        ? `Interprètes, Bien-Être, Artisanat & Tables — ${activeCountry.nameFr}`
                        : `Interpreters, Crafts & Dining — ${activeCountry.nameEn}`)
                    : (locale === 'fr'
                        ? `Catalogue Touristique & Prestataires (${activeCountry.nameFr})`
                        : `Tourism & Service Catalog (${activeCountry.nameEn})`)}
                </h2>
              </div>

              {activeCountry.code === 'CI' && (
                <button
                  type="button"
                  onClick={() => setShowMapPanel((v) => !v)}
                  className={`min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    showMapPanel
                      ? 'bg-[#0B192C] text-white border-[#0B192C] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                      : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>
                    {showMapPanel
                      ? locale === 'fr'
                        ? 'Masquer la carte'
                        : 'Hide map'
                      : locale === 'fr'
                      ? 'Voir sur la carte'
                      : 'View on map'}
                  </span>
                </button>
              )}
            </div>

            {activeCountry.code === 'CI' && showMapPanel && (
              <DestinationMapExplorer
                compact
                locale={locale}
                catalogue={catalogue}
                selectedCityId={selectedCityId}
                onSelectCity={(cityId, cat) => {
                  setSelectedCityId(cityId);
                  if (cat === 'accommodation') {
                    setSpace('accommodations');
                    setSelectedCategory('accommodation');
                  } else if (cat === 'transport') {
                    setSpace('transports');
                    setSelectedCategory('transport');
                  } else if (cat === 'site') {
                    setSpace('sites');
                    setSelectedCategory('site');
                  } else if (cat) {
                    setSpace('services');
                    setSelectedCategory(cat);
                  }
                  setShowMapPanel(false);
                }}
                onStartStayInCity={() => onOpenJourneyTab()}
              />
            )}

            {isAdmin && isAdminPreview && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-amber-950 dark:text-amber-200">
                  Aperçu administrateur actif sur « {activeCountry.nameFr} » — Ce pays reste strictement « En préparation » pour les clients.
                </span>
                {onExitAdminPreview && (
                  <button
                    type="button"
                    onClick={onExitAdminPreview}
                    className="min-h-[44px] px-3 py-1.5 font-semibold rounded-lg bg-[#0B192C] text-white"
                  >
                    Quitter l’aperçu pays fermé
                  </button>
                )}
              </div>
            )}

            {/* Quick City Selector + Admin Add Per City */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedCityId('all')}
                  className={`min-h-[44px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    selectedCityId === 'all'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Toutes les villes ({activeCountry.cities.length})
                </button>
                {activeCountry.cities.map((city) => {
                  const browsingDate =
                    externalJump?.date ||
                    (plannedItems.length > 0 ? activeFolderStartDate || actionDate : '');
                  const cityCompat =
                    browsingDate &&
                    plannedItems.length > 0 &&
                    effectiveCategoryFilter !== 'accommodation' &&
                    effectiveCategoryFilter !== 'transport'
                      ? checkDayGeographicCompatibility({
                          existingItems: plannedItems,
                          date: browsingDate,
                          candidateCityId: city.id,
                          candidateCategory:
                            effectiveCategoryFilter === 'all' ||
                            effectiveCategoryFilter === 'services_group'
                              ? 'site'
                              : effectiveCategoryFilter,
                          folderStartDate: activeFolderStartDate,
                          folderEndDate: activeFolderEndDate,
                          arrivalFlightTime: activeFolderArrivalFlightTime,
                          returnFlightTime: activeFolderReturnFlightTime,
                        })
                      : { compatible: true, reason: undefined as string | undefined };
                  const cityIncompatible = !cityCompat.compatible && selectedCityId !== city.id;
                  const cityReadiness = cityReadinessByCityId[city.id];
                  const isUnreadyCity = Boolean(cityReadiness && !cityReadiness.bookable);
                  return (
                    <button
                      key={city.id}
                      type="button"
                      disabled={cityIncompatible}
                      title={
                        cityIncompatible
                          ? cityCompat.reason
                          : isUnreadyCity
                          ? cityReadiness.reasonText
                          : city.name
                      }
                      onClick={() =>
                        setSelectedCityId((prev) => (prev === city.id ? 'all' : city.id))
                      }
                      className={`min-h-[44px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                        selectedCityId === city.id
                          ? 'bg-teal-700 text-white'
                          : cityIncompatible
                          ? 'bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-slate-400 opacity-55 cursor-not-allowed'
                          : isUnreadyCity
                          ? 'bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:border-amber-500'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                      }`}
                    >
                      {city.name}
                      {cityIncompatible
                        ? ' (hors zone ce jour)'
                        : isUnreadyCity
                        ? ' · Bientôt disponible'
                        : ''}
                    </button>
                  );
                })}
              </div>
              {isAdmin && onAdminUpsertCatalogueService && (
                <button
                  type="button"
                  onClick={() =>
                    setAdminModalState({
                      isOpen: true,
                      mode: 'edit',
                      item: null,
                      cityId:
                        selectedCityId !== 'all'
                          ? selectedCityId
                          : activeCountry.cities[0]?.id || 'abidjan',
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    Nouvelle fiche catalogue
                    {selectedCityId !== 'all' ? ` (${selectedCityId})` : ''}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Featured Official-Photo Listings Carousel (shows verified customPhotoUrl listings without adding fake photos) */}
          {space === 'overview' &&
            featuredPhotoItems.length >= 2 &&
            selectedCityId === 'all' &&
            selectedCategory === 'all' && (
              <section className="max-w-7xl mx-auto px-4 md:px-8 pt-2 pb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-emerald-800 dark:text-teal-400">
                      Vitrine en images · Sites officiels des établissements
                    </p>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      Sélection photographiée en {activeCountry.nameFr}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollFeaturedTrack(-1)}
                      aria-label="Fiches photographiées précédentes"
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollFeaturedTrack(1)}
                      aria-label="Fiches photographiées suivantes"
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={featuredTrackRef}
                  className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 scroll-smooth"
                >
                  {featuredPhotoItems.map((item) => {
                    const photoSrc = item.customPhotoUrl?.trim() || '';
                    if (!photoSrc || failedImages[`feat-${item.id}`]) return null;
                    return (
                      <button
                        key={`feat-${item.id}`}
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="snap-start shrink-0 w-[260px] sm:w-[290px] text-left bg-white dark:bg-slate-900 border border-stone-200/90 dark:border-slate-800 rounded-2xl overflow-hidden group hover:border-amber-400 transition-colors"
                      >
                        <div className="relative h-36 bg-slate-900 overflow-hidden">
                          <img
                            src={photoSrc}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            onError={() =>
                              setFailedImages((prev) => ({
                                ...prev,
                                [`feat-${item.id}`]: true,
                              }))
                            }
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                          <div className="absolute bottom-2.5 inset-x-3 text-white">
                            <p className="text-[11px] font-medium text-amber-300 capitalize">
                              {t.categories[item.category]} · {item.cityId}
                            </p>
                            <p className="font-display text-sm font-bold truncate">
                              {item.title}
                            </p>
                          </div>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                          <span className="truncate font-medium text-emerald-700 dark:text-emerald-400">
                            Photo site prestataire
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                            {item.priceKnown !== false
                              ? formatItemPrice(item).split(' (')[0]
                              : 'Sur devis'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

          {/* Catalogue Filters & Cards */}
          <section
            id="catalogue-national"
            className="max-w-7xl mx-auto px-4 md:px-8 py-4 space-y-5"
          >
            {/* Origin, Standing / Language, Budget, Sort & Favorites Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">

              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as any)}
                aria-label="Filtrer par statut de vérification"
                className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              >
                <option value="real_only">
                  Tous (Partenaires AMARO en priorité + Recensés)
                </option>
                <option value="verified_partner">Partenaires AMARO uniquement</option>
                <option value="public_directory">Recensés, non vérifiés (Annuaire public)</option>
                {allowDemoData && (
                  <>
                    <option value="all">Mode test Admin : Tout afficher (avec Démo)</option>
                    <option value="demo_test">Mode test Admin : Fiches Démo uniquement</option>
                  </>
                )}
              </select>

              {space === 'accommodations' || selectedCategory === 'accommodation' ? (
                <select
                  value={standingFilter}
                  onChange={(e) => setStandingFilter(e.target.value as any)}
                  aria-label="Filtrer par standing hôtelier"
                  className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                >
                  {STANDING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : space === 'services' || selectedCategory === 'translation' ? (
                <select
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                  aria-label="Filtrer par langue parlée"
                  className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="all">Toutes langues ({activeCountry.nameFr})</option>
                  <option value="Français">Français</option>
                  <option value="Anglais">Anglais</option>
                  {activeCountry.languages
                    .filter((l) => l !== 'Français' && l !== 'Anglais')
                    .map((lng) => (
                      <option key={lng} value={lng}>
                        {lng}
                      </option>
                    ))}
                </select>
              ) : (
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as any)}
                  aria-label="Filtrer par catégorie"
                  className="min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="all">Toutes les catégories (7)</option>
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t.categories[cat]}
                    </option>
                  ))}
                </select>
              )}

              <NumericField
                min={0}
                allowEmptyDefault={0}
                value={maxBudgetXof.trim() === '' ? NaN : Number(maxBudgetXof)}
                onValueChange={(next) => setMaxBudgetXof(next > 0 ? String(next) : '')}
                placeholder={`Plafond tarif connu (${activeCountry.currency})`}
                className="min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              />

              <div className="relative flex items-center">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Trier les établissements"
                  className="w-full min-h-[44px] pl-8 pr-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="recommended">Tri : Recommandés AMARO</option>
                  <option value="price_asc">Tri : Tarif croissant</option>
                  <option value="price_desc">Tri : Tarif décroissant</option>
                  <option value="rating_desc">Tri : Mieux notés</option>
                </select>
              </div>

              <button
                type="button"
                aria-pressed={favoritesOnly}
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                  favoritesOnly
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-400'
                }`}
              >
                <Heart className={`w-4 h-4 ${favoritesOnly ? 'fill-white' : 'text-rose-500'}`} />
                <span className="tabular-nums">
                  {locale === 'fr' ? 'Mes favoris' : 'Favorites'} ({favoriteIds.length})
                </span>
              </button>
            </div>

            {/* Active Comparator Bar for Accommodations */}
            {compareItems.length > 0 && (
              <div className="p-3.5 bg-[#0B192C] text-white rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-400" />
                  <span>
                    Comparateur d’hébergements ({compareItems.length}/3) :{' '}
                    <strong>{compareItems.map((i) => i.title).join(' · ')}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className="min-h-[44px] px-3 py-1 text-slate-300 hover:text-white"
                  >
                    Vider
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCompareModal(true)}
                    className="min-h-[44px] px-4 py-1.5 font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl"
                  >
                    Comparer côte à côte
                  </button>
                </div>
              </div>
            )}

            {/* Results Counter + Optional AMARO Assistance Personnalisée Quick Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {isLoadingServices ? (
                <div
                  role="status"
                  aria-busy="true"
                  className="h-4 w-52 rounded bg-slate-200 dark:bg-slate-800 animate-pulse"
                >
                  <span className="sr-only">Chargement du nombre de prestations…</span>
                </div>
              ) : (
                <span>
                  <strong>{filteredItems.length}</strong> fiche
                  {filteredItems.length > 1 ? 's' : ''} correspondant à votre sélection
                </span>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const assistItem = catalogue.find(
                      (c) =>
                        isAmaroOwnAssistanceOffer(c) &&
                        (c.countryCode || 'CI') === selectedCountryCode &&
                        (isAdmin || c.status === 'published')
                    );
                    setSpace('services');
                    setSelectedCategory('translation');
                    setSelectedCityId('all');
                    if (assistItem) {
                      setDetailItem(assistItem);
                    }
                  }}
                  className="min-h-[44px] px-2 py-2 inline-flex items-center text-left font-semibold text-[#0B192C] dark:text-amber-400 hover:underline"
                >
                  Découvrir AMARO Assistance Personnalisée (accompagnement humain optionnel) →
                </button>
                {selectedCityId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCityId('all')}
                    className="min-h-[44px] px-2 py-2 inline-flex items-center font-semibold text-teal-700 dark:text-teal-400 underline"
                  >
                    Réinitialiser la ville ({selectedCityId})
                  </button>
                )}
              </div>
            </div>

            {selectedCityReadiness && !selectedCityReadiness.bookable && (
              <div
                role="status"
                className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-1"
              >
                <p className="font-bold">Bientôt disponible — Ville en cours de recensement</p>
                <p className="text-xs text-amber-900 dark:text-amber-300">
                  {selectedCityReadiness.reasonText}
                </p>
              </div>
            )}

            {isAbidjanTransportFallback && (
              <div
                role="status"
                className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-1"
              >
                <p className="font-bold">
                  Aucun transport dans cette ville, voici les transports au départ d’Abidjan
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Le transport unique sélectionné au départ d’Abidjan inclut la liaison vers votre ville de séjour ainsi que le retour vers l’aéroport.
                </p>
              </div>
            )}

            {/* Service Cards Grid */}
            {isLoadingServices ? (
              <ExplorerServiceCardSkeletonGrid count={6} />
            ) : filteredItems.length === 0 ? (
              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aucune prestation ne correspond à ces filtres.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Élargissez le filtre d’origine ou réinitialisez la ville sélectionnée.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredItems.slice(0, visibleLimit).map((item) => {
                    const imgMeta = resolveItemEditorialImage(item);
                    const photoSrc = imgMeta.src;
                    const isPhotoVerified = Boolean(
                      item.photoVerified && item.customPhotoUrl?.trim()
                    );
                    const isAmaroAssistance = isAmaroOwnAssistanceOffer(item);
                    const isPartnerVerified =
                      !isAmaroAssistance &&
                      (item.dataOrigin === 'verified_partner' ||
                        Boolean(item.pilotConventionSigned));
                    const effectiveMarginPct = isPartnerVerified
                      ? partnerMarginPct
                      : directoryMarginPct;
                    const isCompared = compareIds.includes(item.id);
                    const isFav = favoriteIds.includes(item.id);
                    const ratingStats = reviewStatsByServiceId[item.id];

                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-stone-200/90 dark:border-slate-800 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div>
                          {/* Visual Header */}
                          <div className="h-44 bg-slate-200 dark:bg-slate-800 relative overflow-hidden group">
                            {photoSrc && !failedImages[item.id] ? (
                              <img
                                src={photoSrc}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onError={() =>
                                  setFailedImages((p) => ({ ...p, [item.id]: true }))
                                }
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 text-white p-4 text-center space-y-1.5">
                                <Camera className="w-6 h-6 text-slate-400" />
                                <span className="text-xs font-semibold text-slate-200 line-clamp-1">
                                  {item.title}
                                </span>
                                <span className="text-xs text-amber-300 leading-snug max-w-[230px]">
                                  Il n’y a pas de photo sur le site du prestataire
                                </span>
                              </div>
                            )}
                            {isPhotoVerified && !failedImages[item.id] ? (
                              <div className="absolute top-2.5 left-2.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 backdrop-blur-xs">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                  <span>Photo site prestataire</span>
                                </span>
                              </div>
                            ) : imgMeta.indicator === 'photo_a_ajouter' || !photoSrc || failedImages[item.id] ? (
                              <div className="absolute top-2.5 left-2.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-900/85 text-amber-300 border border-amber-500/30 backdrop-blur-xs">
                                  <Camera className="w-3 h-3 text-amber-400" />
                                  <span>Pas de photo sur le site</span>
                                </span>
                              </div>
                            ) : (
                              <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-black/60 text-slate-200 border border-white/10 backdrop-blur-xs">
                                  Photo d'illustration
                                </span>
                              </div>
                            )}
                            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                              {isAdmin && item.status !== 'published' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-rose-900/90 text-white border border-rose-500/40">
                                  <EyeOff className="w-3 h-3" />
                                  <span>Masquée ({item.status})</span>
                                </span>
                              )}
                              <button
                                type="button"
                                aria-pressed={isFav}
                                aria-label={
                                  isFav
                                    ? `Retirer ${item.title} des favoris`
                                    : `Enregistrer ${item.title} en favori`
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleFavorite(item.id);
                                }}
                                className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full border backdrop-blur-xs transition-colors ${
                                  isFav
                                    ? 'bg-rose-600 text-white border-rose-500'
                                    : 'bg-black/55 text-white border-white/20 hover:bg-black/80'
                                }`}
                              >
                                <Heart className={`w-4 h-4 ${isFav ? 'fill-white' : ''}`} />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              className="absolute bottom-2.5 right-2.5 min-h-[44px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-black/75 text-white hover:bg-black rounded-lg backdrop-blur-xs"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>
                                {item.siteEditorial ? 'Fiche 14 points' : 'Détails'}
                              </span>
                            </button>
                          </div>

                          <div className="p-5 space-y-2.5">
                            {/* Single Trust Badge (Précision 1 — zero duplicate status badge) */}
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>
                                {t.categories[item.category]} ·{' '}
                                <strong className="capitalize text-slate-700 dark:text-slate-300">
                                  {item.cityId}
                                </strong>
                              </span>
                              <ListingTrustBadge
                                item={item}
                                variant={
                                  isAmaroAssistance
                                    ? 'amaro_accompaniment'
                                    : isPartnerVerified
                                    ? 'partner_verified'
                                    : item.dataOrigin === 'pending_verification'
                                    ? 'pending_provider_validation'
                                    : 'directory_unverified'
                                }
                              />
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                {item.title}
                              </h3>
                              {ratingStats && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                  <span>{ratingStats.avg}</span>
                                  <span className="text-[11px] font-normal text-slate-400">
                                    ({ratingStats.count})
                                  </span>
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {item.neighborhood
                                  ? `${item.neighborhood} · ${item.address}`
                                  : item.address}
                              </span>
                            </p>

                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                              {item.description}
                            </p>

                            {item.languagesSpoken && item.languagesSpoken.length > 0 && (
                              <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                                Langues : {item.languagesSpoken.join(' · ')}
                              </p>
                            )}

                            <p className="text-xs text-slate-400 dark:text-slate-500">
                              Source : {item.sourceName || 'Répertoire public'} · Vérifié :{' '}
                              {item.verifiedAt ? item.verifiedAt.slice(0, 10) : 'à confirmer'}
                            </p>
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                          <div className="flex items-baseline justify-between gap-2 tabular-nums">
                            <div>
                              <span className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                                {formatItemPrice(item)}
                              </span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400">
                                {item.priceRangeNote
                                  ? item.priceRangeNote
                                  : item.priceKnown === false
                                  ? 'Prix confirmé avant tout paiement'
                                  : isPartnerVerified
                                  ? 'Tarif partenaire · sans frais cachés'
                                  : 'Tarif indicatif · frais de service affichés avant paiement'}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 text-right">
                              {item.capacity} pers. max
                            </span>
                          </div>

                          {(isPartnerVerified || item.activationLevel === 'level_c_instant') && (
                            isLoadingStocks ? (
                              <div
                                role="status"
                                aria-busy="true"
                                className="flex items-center gap-2 py-0.5"
                              >
                                <span className="sr-only">Vérification des stocks disponibles…</span>
                                <span
                                  aria-hidden="true"
                                  className="h-3.5 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse"
                                />
                              </div>
                            ) : (() => {
                              const todayIso = new Date().toISOString().slice(0, 10);
                              const activeForItem = pilotStocks.filter(
                                (s) =>
                                  s.serviceId === item.id &&
                                  s.status === 'active' &&
                                  s.expiresAt.slice(0, 10) >= todayIso
                              );
                              if (activeForItem.length === 0) return null;
                              const totalRem = activeForItem.reduce(
                                (acc, s) => acc + Math.max(0, s.totalUnits - s.bookedUnits),
                                0
                              );
                              return (
                                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  Stock confirmé · {totalRem} unité{totalRem > 1 ? 's' : ''} disponible{totalRem > 1 ? 's' : ''}
                                </p>
                              );
                            })()
                          )}

                          {(() => {
                            const targetCheckDate =
                              externalJump?.date || activeFolderStartDate || actionDate;
                            const isLodgingAlreadyChosen =
                              item.category === 'accommodation' &&
                              plannedItems.some(
                                (it) =>
                                  it.category === 'accommodation' &&
                                  it.date <= targetCheckDate &&
                                  (!it.checkOutDate || targetCheckDate < it.checkOutDate)
                              );
                            const transportCardConflict =
                              item.category === 'transport'
                                ? checkTransportCoverageConflict(plannedItems, {
                                    date: targetCheckDate,
                                    serviceId: item.id,
                                    serviceTitle: item.title,
                                  })
                                : null;
                            const geoCardCompat =
                              plannedItems.length > 0 && (externalJump?.date || activeFolderStartDate)
                                ? checkDayGeographicCompatibility({
                                    existingItems: plannedItems,
                                    date: targetCheckDate,
                                    candidateCityId: item.cityId,
                                    candidateCategory: item.category,
                                    candidateDurationMinutes: item.durationMinutes,
                                    folderStartDate: activeFolderStartDate,
                                    folderEndDate: activeFolderEndDate,
                                    arrivalFlightTime: activeFolderArrivalFlightTime,
                                    returnFlightTime: activeFolderReturnFlightTime,
                                  })
                                : { compatible: true, reason: undefined as string | undefined };

                            if (isFolderReadOnly) {
                              return (
                                <button
                                  type="button"
                                  onClick={onOpenJourneyTab}
                                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl transition-colors"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Dossier clôturé — Voir mon séjour</span>
                                </button>
                              );
                            }

                            if (isLodgingAlreadyChosen || transportCardConflict) {
                              return (
                                <button
                                  type="button"
                                  onClick={onOpenJourneyTab}
                                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-xl transition-colors"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Déjà choisi — Voir dans mon dossier</span>
                                </button>
                              );
                            }

                            if (!geoCardCompat.compatible) {
                              return (
                                <div className="space-y-1">
                                  <button
                                    type="button"
                                    disabled
                                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800/70 rounded-xl cursor-not-allowed"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Indisponible ce jour (distance)</span>
                                  </button>
                                  {geoCardCompat.reason && (
                                    <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-snug">
                                      {geoCardCompat.reason}
                                    </p>
                                  )}
                                </div>
                              );
                            }

                            const itemCityReadiness = evaluateCityBookability(
                              item.countryCode || selectedCountryCode,
                              item.cityId,
                              catalogue
                            );
                            if (!itemCityReadiness.bookable) {
                              return (
                                <div className="space-y-1">
                                  <button
                                    type="button"
                                    disabled
                                    title={itemCityReadiness.reasonText}
                                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 rounded-xl cursor-not-allowed"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Bientôt disponible</span>
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <button
                                type="button"
                                onClick={() => openActionModal(item, 'folder')}
                                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" />
                                <span>{t.common.addToFolder}</span>
                              </button>
                            );
                          })()}

                          {item.category === 'accommodation' && (
                            <button
                              type="button"
                              onClick={() => toggleCompare(item.id)}
                              className={`w-full min-h-[44px] text-xs font-semibold rounded-lg border transition-colors ${
                                isCompared
                                  ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                              }`}
                            >
                              {isCompared
                                ? '✓ Sélectionné dans le comparateur'
                                : '+ Comparer cet hébergement'}
                            </button>
                          )}

                          {isAdmin && onAdminUpsertCatalogueService && (
                            <div className="pt-2.5 border-t border-amber-200 dark:border-amber-900/60 space-y-1.5">
                              <span className="block text-xs font-bold text-amber-800 dark:text-amber-300">
                                Actions administrateur · {item.verificationStatus === 'verified' ? 'Vérifié' : 'À vérifier'}
                              </span>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdminModalState({
                                      isOpen: true,
                                      mode: 'edit',
                                      item,
                                    })
                                  }
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-[#0B192C] text-white"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Modifier</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={adminActionBusyId === item.id}
                                  onClick={() => void handleQuickAdminToggleStatus(item)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  {item.status === 'published' ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>Masquer</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Afficher</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={adminActionBusyId === item.id}
                                  onClick={() => void handleQuickAdminToggleVerify(item)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>
                                    {item.verificationStatus === 'verified' ? 'À vérifier' : 'Vérifié'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdminModalState({
                                      isOpen: true,
                                      mode: 'price',
                                      item,
                                    })
                                  }
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                  <span>Prix</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdminModalState({
                                      isOpen: true,
                                      mode: 'photo',
                                      item,
                                    })
                                  }
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  <span>Photo</span>
                                </button>
                                {onAdminDeleteCatalogueService && (
                                  <button
                                    type="button"
                                    onClick={() => setAdminDeleteConfirmItem(item)}
                                    className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Supprimer</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {filteredItems.length > visibleLimit && (
                  <div className="flex justify-center pt-4">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + 36)}
                      className="min-h-[46px] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B192C] dark:bg-slate-800 hover:opacity-95 rounded-xl"
                    >
                      Afficher plus d’établissements ({filteredItems.length - visibleLimit}{' '}
                      restants)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Cultural Heritage Space (Moderated) */}
          <section className="max-w-7xl mx-auto px-4 md:px-8 py-10 border-t border-slate-200 dark:border-slate-800 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <BookOpen className="w-4 h-4" />
                  <span>
                    Espace Culturel &amp; Traditions — {activeCountry.nameFr} · Modération administrative active
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Traditions, Récits Locaux &amp; Repères Culturels
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowStoryForm((v) => !v)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-slate-800 rounded-xl hover:opacity-95"
              >
                <Plus className="w-4 h-4" />
                <span>Proposer un témoignage culturel</span>
              </button>
            </div>

            {showStoryForm && (
              <form
                noValidate
                onSubmit={handleStoryFormSubmit}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 max-w-2xl"
              >
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Votre contribution sera enregistrée avec le statut{' '}
                  <strong>En attente de modération</strong> avant publication publique.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                  <select
                    value={storyCity}
                    onChange={(e) => setStoryCity(e.target.value)}
                    className="min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  >
                    {activeCountry.cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={storyTitle}
                      onChange={(e) => {
                        setStoryTitle(e.target.value);
                        if (storyFieldErrors.title) setStoryFieldErrors((p) => ({ ...p, title: undefined }));
                      }}
                      placeholder="Titre de la tradition ou du récit..."
                      required
                      minLength={3}
                      maxLength={150}
                      className={`w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                        storyFieldErrors.title
                          ? 'border-rose-500 dark:border-rose-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {storyFieldErrors.title && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {storyFieldErrors.title}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <textarea
                    value={storyBody}
                    onChange={(e) => {
                      setStoryBody(e.target.value);
                      if (storyFieldErrors.body) setStoryFieldErrors((p) => ({ ...p, body: undefined }));
                    }}
                    rows={3}
                    required
                    minLength={10}
                    maxLength={2400}
                    placeholder="Partagez une histoire vérifiable, un savoir-faire artisanal ou un conseil de respect culturel..."
                    className={`w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                      storyFieldErrors.body
                        ? 'border-rose-500 dark:border-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {storyFieldErrors.body && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                      {storyFieldErrors.body}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSavingStory}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] rounded-xl"
                >
                  {isSavingStory ? 'Envoi...' : 'Soumettre à la modération'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {activeCountry.code === 'BJ' ? (
                <>
                  <article className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Repère culturel vérifié · Abomey-Calavi &amp; Lac Nokoué
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Respect de la vie quotidienne sur les cités lacustres
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Les villages sur pilotis du lac Nokoué sont des lieux d’habitation et de pêche familiale. Privilégiez les embarcations accompagnées d’un guide local reconnu et demandez systématiquement l’accord des habitants avant de photographier les scènes de vie.
                    </p>
                  </article>

                  <article className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Repère culturel vérifié · Parakou, Nikki &amp; Borgou
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Savoir-faire du coton tissé et salutations traditionnelles
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      À Parakou et dans le Borgou, carrefour entre le sud côtier et le septentrion, prendre le temps des salutations d’usage avant toute négociation au marché artisanal témoigne d’une marque d’estime essentielle envers les maîtres tisserands.
                    </p>
                  </article>
                </>
              ) : (
                <>
                  <article className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Repère culturel vérifié · {activeCountry.cities[0]?.name || activeCountry.nameFr}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Salutations, courtoisie et respect social
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activeCountry.localRulesFr[1] || activeCountry.localRulesFr[0] || `En ${activeCountry.nameFr}, le respect des usages locaux et la courtoisie avec les hôtes et prestataires locaux sont au cœur de l'expérience de voyage.`}
                    </p>
                  </article>

                  <article className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Repère culturel vérifié · {activeCountry.cities[1]?.name || activeCountry.cities[0]?.name || activeCountry.nameFr}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Patrimoine, traditions et logistique encadrée
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activeCountry.localRulesFr[2] || activeCountry.localRulesFr[0] || `Privilégiez les guides accrédités pour la visite des sites historiques et respectez scrupuleusement les consignes de sécurité et de discrétion.`}
                    </p>
                  </article>
                </>
              )}

              {Array.from(
                new Map(
                  culturalStories
                    .filter((s) => s.moderationStatus === 'approved')
                    .filter((s) => {
                      const cityIds = new Set(activeCountry.cities.map((c) => c.id));
                      return cityIds.has(s.cityId);
                    })
                    .filter((s) => {
                      const norm = s.title.trim().toLowerCase();
                      return (
                        norm !== 'respect de la vie quotidienne sur les cités lacustres' &&
                        norm !== 'savoir-faire du coton tissé et salutations traditionnelles'
                      );
                    })
                    .map((s) => [s.id, s])
                ).values()
              ).map((story) => (
                <article
                  key={story.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    Contribution approuvée · {story.cityId} · par {story.authorName}
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {story.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {story.story}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Optional Local Heritage Contribution Counter — ONLY shown if > 0% and real amounts > 0 (9.6) */}
          {(countrySetting?.localContributionPercent ?? 0) > 0 &&
            realLocalContributionTotalXof > 0 && (
              <section className="max-w-7xl mx-auto px-4 md:px-8 py-4">
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Contribution locale réelle engagée ({countrySetting?.localContributionPercent}% de la marge AMARO) :</strong>{' '}
                    reversée à des initiatives locales ou patrimoniales ({activeCountry.nameFr}).
                  </span>
                  <strong className="font-mono text-sm">
                    {realLocalContributionTotalXof.toLocaleString('fr-FR')} FCFA
                  </strong>
                </div>
              </section>
            )}

          {/* Transparency, Charter & Legal Footer Links (Blocs 6, 8, 9, 10) */}
          {onOpenLegalDoc && (
            <footer className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <button type="button" onClick={() => onOpenLegalDoc('vision_amaro')} className="min-h-[44px] px-2 inline-flex items-center hover:underline font-medium text-slate-700 dark:text-slate-300">
                  Vision d’AMARO
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('charte_voyage_respectueux')} className="min-h-[44px] px-2 inline-flex items-center hover:underline font-medium text-slate-700 dark:text-slate-300">
                  Charte du voyage respectueux
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('comment_amaro_verifie')} className="min-h-[44px] px-2 inline-flex items-center hover:underline font-medium text-slate-700 dark:text-slate-300">
                  Comment AMARO vérifie
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('garanties_et_limites')} className="min-h-[44px] px-2 inline-flex items-center hover:underline font-medium text-slate-700 dark:text-slate-300">
                  Ce qu’AMARO garantit et ne garantit pas
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('cgv_client')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  CGV Client
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('politique_annulation')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Politique d’annulation
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('politique_confidentialite')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Confidentialité &amp; données
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('convention_prestataire')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Convention prestataire
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('mentions_legales')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Mentions légales
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('avis_securite_regions')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Sécurité par région
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('assurance_voyage')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Assurance voyage
                </button>
                <button type="button" onClick={() => onOpenLegalDoc('partenaires_officiels')} className="min-h-[44px] px-2 inline-flex items-center hover:underline">
                  Partenaires officiels
                </button>
              </div>
            </footer>
          )}
        </>
      )}

      {/* Rich Detail Modal (14-Point Heritage Sheet / Accommodation Sheet / Unified Offers) */}
      <ServiceDetailModal
        item={detailItem}
        locale={locale}
        displayCurrency={currency}
        formattedPrice={detailItem ? formatItemPrice(detailItem) : ''}
        rates={rateInfo?.rates}
        activeStocks={pilotStocks}
        isLoadingStocks={isLoadingStocks}
        providerOffers={providerOffers}
        approvedReviews={approvedReviews}
        plannedItems={plannedItems}
        targetDate={externalJump?.date || activeFolderStartDate || actionDate}
        folderStartDate={activeFolderStartDate}
        folderEndDate={activeFolderEndDate}
        defaultTravelersCount={activeFolderTravelersCount}
        lodgingCityId={activeFolderLodgingCityId || (selectedCityId !== 'all' ? selectedCityId : undefined)}
        arrivalFlightTime={activeFolderArrivalFlightTime}
        returnFlightTime={activeFolderReturnFlightTime}
        isFolderReadOnly={isFolderReadOnly}
        cityBookability={
          detailItem
            ? evaluateCityBookability(
                detailItem.countryCode || selectedCountryCode,
                detailItem.cityId,
                catalogue
              )
            : null
        }
        onOpenJourneyTab={onOpenJourneyTab}
        onClose={() => {
          setDetailItem(null);
          if (externalJump?.targetStep) {
            onOpenJourneyTab();
          }
        }}
        onAddToJourney={handleDirectDetailAddToJourney}
        onRequestBooking={(it, prefill) => openActionModal(it, 'booking', prefill)}
        isFavorite={detailItem ? favoriteIds.includes(detailItem.id) : false}
        onToggleFavorite={(id) => handleToggleFavorite(id)}
        isAdmin={isAdmin}
        onAdminEdit={(it) => setAdminModalState({ isOpen: true, mode: 'edit', item: it })}
        onAdminToggleStatus={(it) => void handleQuickAdminToggleStatus(it)}
        onAdminToggleVerify={(it) => void handleQuickAdminToggleVerify(it)}
        onAdminEditPrice={(it) => setAdminModalState({ isOpen: true, mode: 'price', item: it })}
        onAdminEditPhoto={(it) => setAdminModalState({ isOpen: true, mode: 'photo', item: it })}
        onAdminDelete={(it) => setAdminDeleteConfirmItem(it)}
      />

      {isAdmin && onAdminUpsertCatalogueService && (
        <AdminCatalogueModal
          isOpen={adminModalState.isOpen}
          mode={adminModalState.mode}
          item={adminModalState.item}
          defaultCountryCode={selectedCountryCode}
          defaultCityId={
            adminModalState.cityId ||
            (selectedCityId !== 'all' ? selectedCityId : activeCountry.cities[0]?.id)
          }
          onClose={() => setAdminModalState((prev) => ({ ...prev, isOpen: false }))}
          onSave={onAdminUpsertCatalogueService}
          onDelete={onAdminDeleteCatalogueService}
        />
      )}

      {isAdmin && adminDeleteConfirmItem && onAdminDeleteCatalogueService && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Confirmer la suppression
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Voulez-vous supprimer ou archiver la prestation «{' '}
              <strong>{adminDeleteConfirmItem.title}</strong> » ?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdminDeleteConfirmItem(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = adminDeleteConfirmItem;
                  setAdminDeleteConfirmItem(null);
                  const ok = await onAdminDeleteCatalogueService(target.id);
                  if (ok && detailItem?.id === target.id) {
                    setDetailItem(null);
                  }
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-rose-700 hover:bg-rose-800 text-white"
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Accommodation Comparator Modal */}
      {showCompareModal && (
        <AccommodationComparatorModal
          items={compareItems}
          onClose={() => setShowCompareModal(false)}
          onRemoveItem={(id) => toggleCompare(id)}
          onSelectForJourney={(it) => {
            setShowCompareModal(false);
            openActionModal(it, 'folder');
          }}
          formatPrice={formatItemPrice}
        />
      )}

      {/* Action Bottom Sheet / Modal for Adding to Journey Folder or Requesting Booking */}
      {selectedItemForAction && (
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div
            ref={actionModalRef}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {selectedItemForAction.mode === 'folder'
                    ? 'Ajout coordonné à votre dossier de voyage'
                    : selectedItemForAction.item.activationLevel === 'level_c_instant'
                    ? 'Réservation sur disponibilité confirmée'
                    : selectedItemForAction.item.activationLevel === 'level_b_validation' ||
                      selectedItemForAction.item.dataOrigin === 'verified_partner'
                    ? 'Validation partenaire AMARO'
                    : 'Demande de disponibilité contrôlée'}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedItemForAction.item.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedItemForAction.item.priceKnown === false
                    ? 'Tarif sur demande : le montant exact sera confirmé par la conciergerie ou l’établissement avant toute validation de règlement.'
                    : `Tarif unitaire de référence : ${formatItemPrice(selectedItemForAction.item)}`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer et revenir au dossier"
                onClick={() => {
                  setSelectedItemForAction(null);
                  if (externalJump?.targetStep) {
                    onOpenJourneyTab();
                  }
                }}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleActionSubmit} className="space-y-3">
              {((selectedItemForAction.item.category === 'accommodation' ||
                selectedItemForAction.item.category === 'transport') &&
                hasLockedFolderStay) && (
                <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200">
                  {selectedItemForAction.item.category === 'accommodation'
                    ? `Hôtel unique pour tout le séjour : dates verrouillées sur votre voyage (${actionDate} → ${actionCheckOutDate}, ${actionStayNights} nuit${actionStayNights > 1 ? 's' : ''}).`
                    : `Transport unique pour tout le séjour : valable du ${actionDate} au ${actionCheckOutDate} (${actionStayNights} jour${actionStayNights > 1 ? 's' : ''}), aller/retour aéroport inclus.`}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {selectedItemForAction.item.category === 'accommodation'
                      ? 'Date d’arrivée (séjour)'
                      : selectedItemForAction.item.category === 'transport'
                      ? 'Début de prise en charge'
                      : 'Date souhaitée'}
                  </label>
                  <input
                    type="date"
                    disabled={
                      (selectedItemForAction.item.category === 'accommodation' ||
                        selectedItemForAction.item.category === 'transport') &&
                      hasLockedFolderStay
                    }
                    min={activeFolderStartDate || getTodayIso()}
                    value={actionDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setActionDate(next);
                      if (actionFieldErrors.date) {
                        setActionFieldErrors((p) => ({ ...p, date: undefined }));
                      }
                      if (selectedItemForAction.item.category === 'accommodation') {
                        if (actionCheckOutDate <= next) {
                          setActionCheckOutDate(addDaysIso(next, 1));
                        }
                      } else {
                        const nextAvailable = getAvailableTimeSlotsForDay({
                          existingItems: plannedItems,
                          date: next,
                          cityId: selectedItemForAction.item.cityId,
                          category: selectedItemForAction.item.category,
                          durationMinutes: selectedItemForAction.item.durationMinutes,
                          openingHours: selectedItemForAction.item.openingHours,
                          folderStartDate: activeFolderStartDate,
                          folderEndDate: activeFolderEndDate,
                          arrivalFlightTime: activeFolderArrivalFlightTime,
                          returnFlightTime: activeFolderReturnFlightTime,
                          serviceId: selectedItemForAction.item.id,
                          serviceTitle: selectedItemForAction.item.title,
                        });
                        const firstFree = nextAvailable[0]?.startTime || '';
                        setActionTime(firstFree);
                      }
                    }}
                    required
                    className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-65 ${
                      actionFieldErrors.date
                        ? 'border-rose-500 dark:border-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {actionFieldErrors.date && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                      {actionFieldErrors.date}
                    </p>
                  )}
                </div>
                {selectedItemForAction.item.category === 'accommodation' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Date de départ ({actionStayNights} nuit
                      {actionStayNights > 1 ? 's' : ''})
                    </label>
                    <input
                      type="date"
                      disabled={hasLockedFolderStay}
                      min={addDaysIso(actionDate, 1)}
                      value={actionCheckOutDate}
                      onChange={(e) => {
                        setActionCheckOutDate(e.target.value);
                        if (actionFieldErrors.checkOutDate) {
                          setActionFieldErrors((p) => ({ ...p, checkOutDate: undefined }));
                        }
                      }}
                      required
                      className={`w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border rounded-xl disabled:opacity-65 ${
                        actionFieldErrors.checkOutDate
                          ? 'border-rose-500 dark:border-rose-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {actionFieldErrors.checkOutDate && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {actionFieldErrors.checkOutDate}
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Créneau horaire ({availableTimeSlots.length} disponible{availableTimeSlots.length > 1 ? 's' : ''})
                    </label>
                    {availableTimeSlots.length > 0 ? (
                      <select
                        value={actionTime}
                        onChange={(e) => setActionTime(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      >
                        {availableTimeSlots.map((slot) => (
                          <option key={slot.startTime} value={slot.startTime}>
                            {slot.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                        Aucun créneau disponible ce jour (créneaux déjà pris, fermeture ou temps de trajet incompatible). Changez de date pour poursuivre.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {!actionTimeValidation.valid && actionTimeValidation.reason && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionTimeValidation.reason}</span>
                </div>
              )}

              {selectedItemForAction.item.category === 'transport' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Transport unique pour tout le séjour ({actionStayNights} jour{actionStayNights > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono text-teal-700 dark:text-teal-300">
                      {actionDate} → {actionCheckOutDate}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    Couvre l’accueil à l’aéroport à l’arrivée, vos déplacements et le retour vers l’aéroport.
                    {activeFolderLodgingCityId &&
                    activeFolderLodgingCityId !== selectedItemForAction.item.cityId
                      ? ` Trajet interurbain vers ${activeFolderLodgingCityId} à confirmer dans la fiche.`
                      : ''}
                  </p>
                  {!hasLockedFolderStay && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Date de fin du séjour ({actionStayNights} jour{actionStayNights > 1 ? 's' : ''})
                      </label>
                      <input
                        type="date"
                        min={actionDate}
                        value={actionCheckOutDate}
                        onChange={(e) => setActionCheckOutDate(e.target.value)}
                        required
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  )}
                </div>
              )}

              {transportCoverageConflict && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{transportCoverageConflict}</span>
                </div>
              )}

              {lodgingRoadAdvisory && (
                <div
                  className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                    lodgingRoadAdvisory.tooFarSameDay
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lodgingRoadAdvisory.message}</span>
                </div>
              )}

              {/* Confirmed Pilot Stock Selector when Level C stocks exist */}
              {selectedItemForAction.mode === 'booking' &&
                (isLoadingStocks ? (
                  <ExplorerStockSelectorSkeleton />
                ) : (() => {
                  const matchingStocks = pilotStocks.filter(
                    (s) =>
                      s.serviceId === selectedItemForAction.item.id &&
                      s.status === 'active' &&
                      actionDate >= s.startDate &&
                      actionDate <= s.endDate
                  );
                  if (matchingStocks.length === 0) return null;
                  return (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Stock partenaire pilote confirmé sur cette date
                      </label>
                      <select
                        value={actionStockId}
                        onChange={(e) => setActionStockId(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-xl"
                      >
                        <option value="">Sélection automatique du stock disponible</option>
                        {matchingStocks.map((st) => {
                          const rem = Math.max(0, st.totalUnits - st.bookedUnits);
                          return (
                            <option key={st.id} value={st.id} disabled={rem === 0}>
                              {st.unitLabel} — {st.contractualPrice.toLocaleString('fr-FR')}{' '}
                              {st.currency} ({rem}/{st.totalUnits} dispo)
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })())}

              {/* Real Multi-Offer Steppers from resolveServiceOffers (B1–B4, zero invented room/vehicle names) */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Offres de ce prestataire (sélectionnez une ou plusieurs unités)
                </label>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950">
                  {modalOffers.map((off) => {
                    const qty = actionQuantitiesByOfferId[off.id] || 0;
                    const cap = off.maxGuests ?? off.seats ?? selectedItemForAction.item.capacity;
                    return (
                      <div
                        key={off.id}
                        className="p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                            {off.name}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums block">
                            {off.priceState === 'price_on_request' || off.priceAmount <= 0
                              ? OFFER_PRICE_STATE_LABELS.price_on_request
                              : `${off.priceAmount.toLocaleString('fr-FR')} ${
                                  off.originalCurrency === 'XOF' ? 'FCFA' : off.originalCurrency
                                } · ${off.priceUnit}`}{' '}
                            ·{' '}
                            {selectedItemForAction.item.category === 'transport'
                              ? `${cap} places indicatives (nombre de voitures libre)`
                              : selectedItemForAction.item.category === 'accommodation'
                              ? '1 chambre acceptée jusqu’à 5 pers.'
                              : `Max ${cap} pers.`}{' '}
                            · {OFFER_PRICE_STATE_LABELS[off.priceState]}
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 rounded-lg p-0.5 bg-white dark:bg-slate-900 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setActionQuantitiesByOfferId((prev) => {
                                const next = Math.max(0, (prev[off.id] || 0) - 1);
                                const copy = { ...prev };
                                if (next === 0) delete copy[off.id];
                                else copy[off.id] = next;
                                return copy;
                              })
                            }
                            disabled={qty === 0}
                            className="min-h-[44px] min-w-[30px] inline-flex items-center justify-center rounded disabled:opacity-35"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-5 text-center font-mono tabular-nums font-bold">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setActionQuantitiesByOfferId((prev) => ({
                                ...prev,
                                [off.id]: Math.min(20, (prev[off.id] || 0) + 1),
                              }))
                            }
                            className="min-h-[44px] min-w-[30px] inline-flex items-center justify-center rounded"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {selectedItemForAction.item.category === 'accommodation' &&
                  (() => {
                    const selectedRoomsCount = Object.values(actionQuantitiesByOfferId).reduce(
                      (s, q) => s + (Number(q) || 0),
                      0
                    );
                    const advisory = getOverRoomAdvisoryMessage(
                      actionParticipants,
                      selectedRoomsCount
                    );
                    if (!advisory) return null;
                    return (
                      <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                        {advisory}
                      </p>
                    );
                  })()}
              </div>

              {selectedItemForAction.item.category === 'transport' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Lieu de prise en charge
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={actionPickupLocation}
                      onChange={(e) => {
                        setActionPickupLocation(e.target.value);
                        if (actionFieldErrors.pickupLocation) {
                          setActionFieldErrors((p) => ({ ...p, pickupLocation: undefined }));
                        }
                      }}
                      placeholder="Aéroport, hôtel..."
                      className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    {actionFieldErrors.pickupLocation && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {actionFieldErrors.pickupLocation}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Lieu de restitution / destination
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={actionDropoffLocation}
                      onChange={(e) => {
                        setActionDropoffLocation(e.target.value);
                        if (actionFieldErrors.dropoffLocation) {
                          setActionFieldErrors((p) => ({ ...p, dropoffLocation: undefined }));
                        }
                      }}
                      placeholder="Destination ou agence..."
                      className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    {actionFieldErrors.dropoffLocation && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                        {actionFieldErrors.dropoffLocation}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedItemForAction.item.category === 'shopping' && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-2.5 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                    Mode de réception de vos achats :
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'retrait_boutique' as const, label: 'Retrait en boutique' },
                      { id: 'livraison_hotel' as const, label: 'Livraison hébergement' },
                      { id: 'remise_guide' as const, label: 'Remise chauffeur / guide' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setActionShoppingDeliveryMode(opt.id)}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-lg font-semibold border text-center transition-colors ${
                          actionShoppingDeliveryMode === opt.id
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {actionShoppingDeliveryMode === 'livraison_hotel' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nom de l’hôtel ou adresse de livraison *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={180}
                        value={actionShoppingAddress}
                        onChange={(e) => {
                          setActionShoppingAddress(e.target.value);
                          if (actionFieldErrors.shoppingAddress) {
                            setActionFieldErrors((p) => ({ ...p, shoppingAddress: undefined }));
                          }
                        }}
                        placeholder="Ex. : Hôtel Tiama Abidjan Plateau, chambre ou réception"
                        className="w-full min-h-[44px] px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      {actionFieldErrors.shoppingAddress && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                          {actionFieldErrors.shoppingAddress}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre total de voyageurs
                </label>
                <NumericField
                  min={1}
                  max={30}
                  value={actionParticipants}
                  onValueChange={(v) => {
                    setActionParticipants(v);
                    if (actionFieldErrors.participants) {
                      setActionFieldErrors((p) => ({ ...p, participants: undefined }));
                    }
                  }}
                  required
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
                {actionFieldErrors.participants && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                    {actionFieldErrors.participants}
                  </p>
                )}
              </div>

              {selectedItemForAction.mode === 'folder' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Note personnelle (optionnelle)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={actionNotes}
                    onChange={(e) => {
                      setActionNotes(e.target.value);
                      if (actionFieldErrors.notes) {
                        setActionFieldErrors((p) => ({ ...p, notes: undefined }));
                      }
                    }}
                    placeholder="Préférence horaire, besoin particulier..."
                    className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                  {actionFieldErrors.notes && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                      {actionFieldErrors.notes}
                    </p>
                  )}
                </div>
              )}

              {modalOfferValidation && !modalOfferValidation.valid && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalOfferValidation.error}</span>
                </div>
              )}

              {modalOfferValidation && modalOfferValidation.valid && (() => {
                const isCircuitB =
                  selectedItemForAction.item.dataOrigin === 'verified_partner' ||
                  selectedItemForAction.item.activationLevel === 'level_b_validation' ||
                  selectedItemForAction.item.activationLevel === 'level_c_instant';
                const provSubtotal = modalOfferValidation.providerSubtotalInServiceCurrency || 0;
                const sched = computeCategoryPaymentSchedule({
                  category: selectedItemForAction.item.category,
                  circuit: isCircuitB ? 'B' : 'A',
                  providerPrice: provSubtotal,
                  currency: selectedItemForAction.item.currency,
                  restaurantBookingType: selectedItemForAction.item.category === 'restaurant' ? 'table_simple' : undefined,
                });

                return (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2 tabular-nums">
                      {modalOfferValidation.priceBreakdownFormula && (
                        <p className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-300">
                          Détail du calcul : {modalOfferValidation.priceBreakdownFormula}
                        </p>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 dark:text-slate-400">
                          Total ferme ({modalOfferValidation.totalSelectedUnits} unité
                          {modalOfferValidation.totalSelectedUnits > 1 ? 's' : ''})
                        </span>
                        <strong className="font-mono text-slate-900 dark:text-slate-100">
                          {(modalOfferValidation.firmSubtotalInServiceCurrency ?? 0) > 0
                            ? `${(modalOfferValidation.firmSubtotalInServiceCurrency ?? 0).toLocaleString('fr-FR')} ${selectedItemForAction.item.currency === 'XOF' ? 'FCFA' : selectedItemForAction.item.currency}`
                            : '0 FCFA confirmé'}
                        </strong>
                      </div>
                      {(modalOfferValidation.toVerifySubtotalInServiceCurrency ?? 0) > 0 && (
                        <div className="flex items-center justify-between text-amber-800 dark:text-amber-300">
                          <span>Estimation à vérifier (hors total ferme)</span>
                          <strong className="font-mono">
                            {(modalOfferValidation.toVerifySubtotalInServiceCurrency ?? 0).toLocaleString('fr-FR')}{' '}
                            {selectedItemForAction.item.currency === 'XOF' ? 'FCFA' : selectedItemForAction.item.currency}
                          </strong>
                        </div>
                      )}
                      {(modalOfferValidation.onRequestLinesCount ?? 0) > 0 && (
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Inclut {modalOfferValidation.onRequestLinesCount ?? 0} ligne(s) « Tarif sur demande » (montant à confirmer séparément).
                        </p>
                      )}

                      {/* Client Transparency: Single Dossier Fee */}
                      {selectedItemForAction.mode === 'booking' && provSubtotal > 0 && (
                        <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
                          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200">
                            <span>{CLIENT_TAXES_AND_FEES_LABEL} (réglés une seule fois par dossier).</span>
                          </div>
                        </div>
                      )}

                      {selectedItemForAction.mode === 'booking' && (
                        <p className="text-xs text-slate-500">
                          {selectedItemForAction.item.activationLevel === 'level_c_instant'
                            ? 'Niveau C : allocation atomique immédiate si le stock confirmé couvre la date.'
                            : 'Statut initial : « En attente de disponibilité ». Le prestataire dispose de 2h pour confirmer.'}
                        </p>
                      )}
                    </div>

                    {/* Dual Totals Rule: À PAYER EN LIGNE vs À PAYER SUR PLACE */}
                    {selectedItemForAction.mode === 'booking' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 space-y-0.5">
                          <span className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 block">
                            À PAYER EN LIGNE
                          </span>
                          <strong className="font-mono text-base font-bold text-teal-950 dark:text-teal-100 block">
                            {selectedItemForAction.item.category === 'restaurant' ||
                            selectedItemForAction.item.category === 'site' ||
                            selectedItemForAction.item.category === 'translation'
                              ? '0 FCFA (réservé pour vous)'
                              : sched.payNowAmount > 0
                              ? `${sched.payNowAmount.toLocaleString('fr-FR')} FCFA`
                              : modalOfferValidation.hasPriceToVerify
                              ? 'Tarif à confirmer'
                              : '0 FCFA'}
                          </strong>
                          <span className="text-xs text-teal-800 dark:text-teal-300 block">
                            {selectedItemForAction.item.category === 'accommodation' || selectedItemForAction.item.category === 'transport'
                              ? 'Totalité à la réservation.'
                              : 'Aucun paiement en ligne pour cette prestation.'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-0.5">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
                            À PAYER SUR PLACE
                          </span>
                          <strong className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 block">
                            {selectedItemForAction.item.category === 'restaurant'
                              ? 'Selon consommation'
                              : selectedItemForAction.item.category === 'site' ||
                                selectedItemForAction.item.category === 'translation'
                              ? sched.payOnSiteAmount > 0
                                ? `${sched.payOnSiteAmount.toLocaleString('fr-FR')} FCFA`
                                : 'Selon tarif convenu'
                              : sched.payOnSiteAmount > 0
                              ? `${sched.payOnSiteAmount.toLocaleString('fr-FR')} FCFA`
                              : modalOfferValidation.hasPriceToVerify
                              ? 'À confirmer'
                              : 'Aucun reste à payer'}
                          </strong>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            {sched.payOnSiteDescription}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedItemForAction(null);
                    if (externalJump?.targetStep) {
                      onOpenJourneyTab();
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmittingAction ||
                    isFolderReadOnly ||
                    !modalOfferValidation?.valid ||
                    Boolean(transportCoverageConflict) ||
                    Boolean(lodgingRoadAdvisory?.tooFarSameDay) ||
                    !actionTimeValidation.valid ||
                    (selectedItemForAction.item.category !== 'accommodation' &&
                      (availableTimeSlots.length === 0 ||
                        !availableTimeSlots.some((s) => s.startTime === actionTime))) ||
                    shoppingDeliveryMissingAddress
                  }
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 disabled:opacity-45 rounded-xl"
                >
                  {isSubmittingAction
                    ? 'Vérification...'
                    : selectedItemForAction.mode === 'folder'
                    ? 'Ajouter à mon séjour'
                    : 'Transmettre la demande'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

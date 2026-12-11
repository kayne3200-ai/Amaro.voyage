import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  MapPin,
  CalendarPlus,
  ShieldCheck,
  Info,
  Languages,
  CheckCircle2,
  HeartHandshake,
  Heart,
  Star,
  ExternalLink,
  Minus,
  Plus,
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Edit3,
  Eye,
  EyeOff,
  DollarSign,
  Trash2,
} from 'lucide-react';
import type {
  CatalogueItem,
  CurrencyCode,
  JourneyItemDoc,
  LocaleCode,
  PartnerActivationLevel,
  PilotStockDoc,
  ProviderOfferDoc,
  StandingLevel,
  TransportScope,
  TravelerReviewDoc,
} from '../../types/amaro';
import {
  checkDayGeographicCompatibility,
  checkTransportCoverageConflict,
  getAvailableTimeSlotsForDay,
  validateCandidateSlotTime,
} from '../../lib/scheduleSlotHelper';
import { EDITORIAL_IMAGES, resolveItemEditorialImage } from '../../data/editorialMedia';
import { ACTIVATION_LEVEL_LABELS } from '../../data/pilotConventioningData';
import { TRANSLATIONS } from '../../i18n/translations';
import { ListingTrustBadge } from './ListingTrustBadge';
import { NumericField } from './NumericField';
import {
  isAmaroOwnAssistanceOffer,
  isSacredOrCeremonialItem,
} from '../../data/amaroGovernanceDefaults';
import {
  computeCategoryPaymentSchedule,
  CIRCUIT_A_HONEST_AVAILABILITY_TEXT,
  CLIENT_TAXES_AND_FEES_LABEL,
  GENERIC_FALLBACK_ROOM_LABEL,
  getOverRoomAdvisoryMessage,
  getRecommendedMinRooms,
  OFFER_PRICE_STATE_LABELS,
  resolveHonestOfferAvailability,
  resolveServiceOffers,
  validateAndPriceOfferSelection,
} from '../../lib/offerEngine';
import {
  addDaysIso,
  getTodayIso,
  sanitizePlainText,
  toSafeExternalUrl,
  validateDateWithinStayOrFuture,
  validateStayDates,
} from '../../lib/formValidation';
import type { CityBookabilityStatus } from '../../lib/cityReadinessHelper';
import { formatFriendlyCancellationSummary } from '../../lib/copyHumanizer';

const STANDING_LABELS: Record<StandingLevel, string> = {
  luxe: '5★ Luxe & Prestige International',
  haut_de_gamme: '4★ Haut de Gamme & Affaires',
  intermediaire: '3★ Confort Régional & Intermédiaire',
  maison_hotes: 'Hôtel Boutique & Maison d’Hôtes de Charme',
  ecolodge: 'Écolodge & Campement Nature',
  residence_meublee: 'Résidence Meublée & Appart-Hôtel',
  economique: 'Établissement Économique & Étape',
};

const DRIVER_OPTION_LABELS: Record<'with_driver' | 'without_driver' | 'both' | 'unspecified', string> = {
  with_driver: 'Avec chauffeur',
  without_driver: 'Sans chauffeur (conduite autonome)',
  both: 'Avec ou sans chauffeur',
  unspecified: 'Option chauffeur à préciser',
};

export interface ServiceBookingPrefill {
  date?: string;
  time?: string;
  checkOutDate?: string;
  transportScope?: TransportScope;
  participants?: number;
  pickupLocation?: string;
  dropoffLocation?: string;
  shoppingDeliveryMode?: 'livraison_hotel' | 'retrait_boutique' | 'remise_guide';
  shoppingAddress?: string;
  quantitiesByOfferId?: Record<string, number>;
  restaurantBookingType?: 'table_simple' | 'menu_fixe';
  fixedMenuPrice?: number;
  notes?: string;
}

interface ServiceDetailModalProps {
  item: CatalogueItem | null;
  locale: LocaleCode;
  displayCurrency: CurrencyCode;
  formattedPrice: string;
  rates?: Record<'EUR' | 'XOF' | 'USD', number>;
  activeStocks?: PilotStockDoc[];
  isLoadingStocks?: boolean;
  providerOffers?: ProviderOfferDoc[];
  approvedReviews?: TravelerReviewDoc[];
  plannedItems?: JourneyItemDoc[];
  targetDate?: string;
  folderStartDate?: string;
  folderEndDate?: string;
  defaultTravelersCount?: number;
  lodgingCityId?: string;
  arrivalFlightTime?: string;
  returnFlightTime?: string;
  isFolderReadOnly?: boolean;
  cityBookability?: CityBookabilityStatus | null;
  onOpenJourneyTab?: () => void;
  onClose: () => void;
  onAddToJourney: (item: CatalogueItem, prefill?: ServiceBookingPrefill) => void | Promise<boolean | void>;
  onRequestBooking: (item: CatalogueItem, prefill?: ServiceBookingPrefill) => void | Promise<boolean | void>;
  isFavorite?: boolean;
  onToggleFavorite?: (serviceId: string) => void;
  isAdmin?: boolean;
  onAdminEdit?: (item: CatalogueItem) => void;
  onAdminToggleStatus?: (item: CatalogueItem) => void;
  onAdminToggleVerify?: (item: CatalogueItem) => void;
  onAdminEditPrice?: (item: CatalogueItem) => void;
  onAdminEditPhoto?: (item: CatalogueItem) => void;
  onAdminDelete?: (item: CatalogueItem) => void;
}

export function ServiceDetailModal({
  item,
  locale,
  displayCurrency,
  formattedPrice,
  rates,
  activeStocks = [],
  isLoadingStocks = false,
  providerOffers = [],
  approvedReviews = [],
  plannedItems = [],
  targetDate,
  folderStartDate,
  folderEndDate,
  defaultTravelersCount,
  lodgingCityId,
  arrivalFlightTime,
  returnFlightTime,
  isFolderReadOnly = false,
  cityBookability = null,
  onOpenJourneyTab,
  onClose,
  onAddToJourney,
  onRequestBooking,
  isFavorite = false,
  onToggleFavorite,
  isAdmin = false,
  onAdminEdit,
  onAdminToggleStatus,
  onAdminToggleVerify,
  onAdminEditPrice,
  onAdminEditPhoto,
  onAdminDelete,
}: ServiceDetailModalProps) {
  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const defaultDate = useMemo(
    () => targetDate || folderStartDate || addDaysIso(new Date().toISOString().slice(0, 10), 7),
    [targetDate, folderStartDate]
  );
  const [prefillDate, setPrefillDate] = useState<string>(defaultDate);
  const [prefillCheckOutDate, setPrefillCheckOutDate] = useState<string>(() =>
    addDaysIso(defaultDate, 1)
  );
  const [prefillTime, setPrefillTime] = useState<string>('14:00');
  const [transportScope, setTransportScope] = useState<TransportScope>('single_day');
  const [participants, setParticipants] = useState<number>(2);
  const [pickupLocation, setPickupLocation] = useState<string>('');
  const [dropoffLocation, setDropoffLocation] = useState<string>('');
  const [shoppingDeliveryMode, setShoppingDeliveryMode] = useState<
    'livraison_hotel' | 'retrait_boutique' | 'remise_guide'
  >('retrait_boutique');
  const [shoppingAddress, setShoppingAddress] = useState<string>('');
  const [quantitiesByOfferId, setQuantitiesByOfferId] = useState<Record<string, number>>({});

  // Client filters inside « Offres de ce prestataire » (B1)
  const [minCapacityFilter, setMinCapacityFilter] = useState<string>('');
  const [maxPriceXofFilter, setMaxPriceXofFilter] = useState<string>('');
  const [acOnlyFilter, setAcOnlyFilter] = useState<boolean>(false);
  const [driverFilter, setDriverFilter] = useState<'all' | 'with_driver' | 'without_driver'>('all');
  const [detailImgError, setDetailImgError] = useState<boolean>(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [restaurantBookingType, setRestaurantBookingType] = useState<'table_simple' | 'menu_fixe'>('table_simple');
  const [fixedMenuPrice, setFixedMenuPrice] = useState<number>(15000);

  const resolvedOffers = useMemo(
    () => (item ? resolveServiceOffers(item, providerOffers) : []),
    [item, providerOffers]
  );

  const availableSlots = useMemo(() => {
    if (!item || item.category === 'accommodation') return [];
    return getAvailableTimeSlotsForDay({
      existingItems: plannedItems,
      date: prefillDate,
      cityId: item.cityId,
      category: item.category,
      durationMinutes: item.durationMinutes,
      folderStartDate,
      folderEndDate,
      arrivalFlightTime,
      returnFlightTime,
      openingHours: item.openingHours,
      serviceId: item.id,
      serviceTitle: item.title,
    });
  }, [
    item,
    plannedItems,
    prefillDate,
    folderStartDate,
    folderEndDate,
    arrivalFlightTime,
    returnFlightTime,
  ]);

  useEffect(() => {
    if (!item || item.category === 'accommodation') return;
    if (availableSlots.length === 0) {
      if (prefillTime !== '') setPrefillTime('');
      return;
    }
    if (!availableSlots.some((s) => s.startTime === prefillTime)) {
      setPrefillTime(availableSlots[0].startTime);
    }
  }, [item, availableSlots, prefillTime]);

  const timeValidation = useMemo(() => {
    if (!item || item.category === 'accommodation') {
      return { valid: true as const };
    }
    return validateCandidateSlotTime({
      existingItems: plannedItems,
      date: prefillDate,
      startTime: prefillTime,
      cityId: item.cityId,
      category: item.category,
      durationMinutes: item.durationMinutes,
      folderStartDate,
      folderEndDate,
      arrivalFlightTime,
      returnFlightTime,
      openingHours: item.openingHours,
      serviceId: item.id,
      serviceTitle: item.title,
    });
  }, [
    item,
    plannedItems,
    prefillDate,
    prefillTime,
    folderStartDate,
    folderEndDate,
    arrivalFlightTime,
    returnFlightTime,
  ]);

  const transportConflict = useMemo(() => {
    if (!item || item.category !== 'transport') return null;
    return checkTransportCoverageConflict(plannedItems, {
      date: prefillDate,
      checkOutDate: transportScope === 'multi_day' ? prefillCheckOutDate : undefined,
      transportScope,
      serviceId: item.id,
      serviceTitle: item.title,
      startTime: prefillTime,
    });
  }, [item, plannedItems, prefillDate, prefillCheckOutDate, transportScope, prefillTime]);

  const geoCompat = useMemo(() => {
    if (!item) return { compatible: true, roadMinutes: 0 };
    return checkDayGeographicCompatibility({
      existingItems: plannedItems,
      date: prefillDate,
      checkOutDate: item.category === 'accommodation' ? prefillCheckOutDate : undefined,
      candidateCityId: item.cityId,
      candidateCategory: item.category,
      candidateDurationMinutes: item.durationMinutes,
      folderStartDate,
      folderEndDate,
      arrivalFlightTime,
      returnFlightTime,
    });
  }, [
    item,
    plannedItems,
    prefillDate,
    prefillCheckOutDate,
    folderStartDate,
    folderEndDate,
    arrivalFlightTime,
    returnFlightTime,
  ]);

  const sealedItemConflict = useMemo(() => {
    if (!item) return null;
    if (item.category === 'accommodation') {
      const existingStay = plannedItems.find((it) => it.category === 'accommodation');
      if (existingStay) {
        return `Un seul hébergement est prévu pour tout le séjour (« ${existingStay.serviceTitle} »). Cliquez sur « Modifier » depuis votre dossier pour en changer.`;
      }
    }
    if (item.category === 'transport') {
      const existingTransport = plannedItems.find((it) => it.category === 'transport');
      if (existingTransport) {
        return `Un seul transport est prévu pour tout votre séjour (« ${existingTransport.serviceTitle} »). Cliquez sur « Modifier » depuis votre dossier pour en changer.`;
      }
    }
    return null;
  }, [item, plannedItems]);

  const hasLockedFolderStay = Boolean(
    folderStartDate && folderEndDate && folderEndDate > folderStartDate
  );

  useEffect(() => {
    if (!item) return;
    if (modalContainerRef.current) {
      modalContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    setDetailImgError(false);
    setActivePhotoIdx(0);
    setLightboxOpen(false);
    setMinCapacityFilter('');
    setMaxPriceXofFilter('');
    setAcOnlyFilter(false);
    setDriverFilter('all');
    setRestaurantBookingType('table_simple');
    setFixedMenuPrice(15000);
    setShoppingDeliveryMode('retrait_boutique');
    setShoppingAddress('');
    const nextScope: TransportScope = item.category === 'transport' ? 'multi_day' : 'single_day';
    setTransportScope(nextScope);
    const initTravelers = Math.max(1, Number(defaultTravelersCount || 2));
    setParticipants(initTravelers);
    const initialDate =
      (item.category === 'accommodation' || item.category === 'transport') && folderStartDate
        ? folderStartDate
        : targetDate || defaultDate;
    const initialCheckOut =
      (item.category === 'accommodation' || item.category === 'transport') && hasLockedFolderStay
        ? folderEndDate!
        : addDaysIso(initialDate, 1);
    setPrefillDate(initialDate);
    setPrefillCheckOutDate(initialCheckOut);
    const initialAvailable = getAvailableTimeSlotsForDay({
      existingItems: plannedItems,
      date: initialDate,
      cityId: item.cityId,
      category: item.category,
      durationMinutes: item.durationMinutes,
      folderStartDate,
      folderEndDate,
      arrivalFlightTime,
      returnFlightTime,
      openingHours: item.openingHours,
      serviceId: item.id,
      serviceTitle: item.title,
    });
    setPrefillTime(initialAvailable[0]?.startTime || '');
    if (resolvedOffers.length > 0) {
      const defaultQty =
        item.category === 'accommodation' ? getRecommendedMinRooms(initTravelers) : 1;
      setQuantitiesByOfferId({ [resolvedOffers[0].id]: defaultQty });
    } else {
      setQuantitiesByOfferId({});
    }
  }, [
    item,
    resolvedOffers,
    targetDate,
    defaultDate,
    plannedItems,
    folderStartDate,
    folderEndDate,
    hasLockedFolderStay,
    defaultTravelersCount,
    arrivalFlightTime,
    returnFlightTime,
  ]);

  if (!item) return null;
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;
  const imgMeta = resolveItemEditorialImage(item);
  const galleryUrls = Array.from(
    new Set(
      [
        item.customPhotoUrl?.trim() || '',
        ...(item.galleryPhotos || []).map((u) => (u || '').trim()),
        imgMeta.src || '',
      ].filter(Boolean)
    )
  );
  const photoSrc = galleryUrls[activePhotoIdx] || imgMeta.src;
  const isPhotoVerified = Boolean(item.photoVerified && item.customPhotoUrl?.trim());
  const isAmaroAssistance = isAmaroOwnAssistanceOffer(item);
  const isPartnerVerified =
    !isAmaroAssistance &&
    (item.dataOrigin === 'verified_partner' || Boolean(item.pilotConventionSigned));
  const itemReviews = approvedReviews.filter(
    (rv) => rv.serviceId === item.id && rv.moderationStatus === 'approved'
  );
  const itemAverageRating =
    itemReviews.length > 0
      ? Math.round(
          (itemReviews.reduce((acc, rv) => acc + (Number(rv.rating) || 0), 0) /
            itemReviews.length) *
            10
        ) / 10
      : null;
  const ed = item.siteEditorial;
  const effectiveActivationKey: PartnerActivationLevel =
    item.activationLevel ||
    (item.dataOrigin === 'verified_partner' ? 'level_b_validation' : 'directory_only');
  const activationMeta = ACTIVATION_LEVEL_LABELS[effectiveActivationKey];
  const todayIso = new Date().toISOString().slice(0, 10);
  const validItemStocks = activeStocks.filter(
    (s) => s.serviceId === item.id && s.status === 'active' && s.expiresAt.slice(0, 10) >= todayIso
  );

  // Honest availability resolution (B5)
  const honestAvailability = resolveHonestOfferAvailability({
    dataOrigin: item.dataOrigin,
    serviceId: item.id,
    blockedDates: item.blockedDates,
    activeStocks: validItemStocks,
    todayIso,
  });

  // Filtered offers for display (B1)
  const filteredOffers = resolvedOffers.filter((off) => {
    const capMin = Number(minCapacityFilter);
    if (Number.isFinite(capMin) && capMin > 0) {
      const cap = off.maxGuests ?? off.seats ?? item.capacity;
      if (cap < capMin) return false;
    }
    const maxPx = Number(maxPriceXofFilter);
    if (Number.isFinite(maxPx) && maxPx > 0 && off.priceState !== 'price_on_request') {
      const inXof =
        off.originalCurrency === 'EUR'
          ? Math.round(off.priceAmount * 655.957)
          : off.originalCurrency === 'USD'
          ? Math.round(off.priceAmount * 605)
          : off.priceAmount;
      if (inXof > maxPx) return false;
    }
    if (acOnlyFilter && off.hasAirConditioning !== true) {
      return false;
    }
    if (driverFilter !== 'all' && item.category === 'transport') {
      if (off.driverOption && off.driverOption !== 'both' && off.driverOption !== driverFilter) {
        return false;
      }
    }
    return true;
  });

  const selectedRequests = Object.entries(quantitiesByOfferId)
    .filter(([, q]) => q > 0)
    .map(([offerId, quantity]) => ({ offerId, quantity }));

  const stayNights =
    item.category === 'accommodation' ||
    (item.category === 'transport' && transportScope === 'multi_day')
      ? Math.max(
          1,
          Math.round(
            (Date.parse(`${prefillCheckOutDate}T00:00:00Z`) -
              Date.parse(`${prefillDate}T00:00:00Z`)) /
              86_400_000
          ) || 1
        )
      : 1;

  const selectionValidation = validateAndPriceOfferSelection({
    category: item.category,
    serviceCurrency: item.currency,
    defaultUnitCapacity: item.capacity,
    availableOffers: resolvedOffers,
    requestedLines: selectedRequests,
    totalTravelers: participants,
    defaultDurationUnits: stayNights,
    rates,
  });

  const adjustOfferQty = (offerId: string, delta: number) => {
    setQuantitiesByOfferId((prev) => {
      const nextQty = Math.max(0, Math.min(20, (prev[offerId] || 0) + delta));
      const copy = { ...prev };
      if (nextQty === 0) {
        delete copy[offerId];
      } else {
        copy[offerId] = nextQty;
      }
      return copy;
    });
  };

  const formatOfferPriceLabel = (off: ProviderOfferDoc): string => {
    if (off.priceState === 'price_on_request' || off.priceAmount <= 0) {
      return OFFER_PRICE_STATE_LABELS.price_on_request;
    }
    const rawStr =
      off.originalCurrency === 'XOF'
        ? `${Math.round(off.priceAmount).toLocaleString('fr-FR')} FCFA`
        : `${off.priceAmount.toLocaleString('fr-FR')} ${off.originalCurrency}`;
    return `${rawStr} · ${off.priceUnit}`;
  };

  const shoppingDeliveryError =
    item.category === 'shopping' &&
    shoppingDeliveryMode === 'livraison_hotel'
      ? (() => {
          const check = sanitizePlainText(shoppingAddress, {
            fieldLabel: 'Adresse de livraison',
            required: true,
            minLength: 3,
            maxLength: 180,
          });
          return check.valid ? null : check.error || 'Adresse de livraison invalide.';
        })()
      : null;

  const dateValidationError = useMemo(() => {
    const isRange =
      item.category === 'accommodation' ||
      (item.category === 'transport' && transportScope === 'multi_day');
    if (isRange) {
      const check = validateStayDates({
        arrivalDate: prefillDate,
        departureDate: prefillCheckOutDate,
        minAdvanceDays: 0,
        maxStayNights: 60,
      });
      if (!check.valid) {
        return check.errors.arrivalDate || check.errors.departureDate || 'Dates de séjour incohérentes.';
      }
      return null;
    }
    const single = validateDateWithinStayOrFuture({
      date: prefillDate,
      stayStartDate: folderStartDate,
      stayEndDate: folderEndDate,
    });
    return single.valid ? null : single.error || 'Date invalide.';
  }, [item.category, transportScope, prefillDate, prefillCheckOutDate, folderStartDate, folderEndDate]);

  const pickupLocationError = useMemo(() => {
    if (item.category !== 'transport' || !pickupLocation.trim()) return null;
    const c = sanitizePlainText(pickupLocation, {
      fieldLabel: 'Lieu de prise en charge',
      maxLength: 120,
    });
    return c.valid ? null : c.error || null;
  }, [item.category, pickupLocation]);

  const dropoffLocationError = useMemo(() => {
    if (item.category !== 'transport' || !dropoffLocation.trim()) return null;
    const c = sanitizePlainText(dropoffLocation, {
      fieldLabel: 'Lieu de destination',
      maxLength: 120,
    });
    return c.valid ? null : c.error || null;
  }, [item.category, dropoffLocation]);

  const isCityUnready = Boolean(cityBookability && !cityBookability.bookable);

  const canSubmitSelection =
    !isFolderReadOnly &&
    !isCityUnready &&
    !sealedItemConflict &&
    !transportConflict &&
    geoCompat.compatible &&
    timeValidation.valid &&
    (item.category === 'accommodation' ||
      (availableSlots.length > 0 && availableSlots.some((s) => s.startTime === prefillTime))) &&
    !dateValidationError &&
    !pickupLocationError &&
    !dropoffLocationError &&
    !shoppingDeliveryError &&
    selectionValidation.valid;

  const buildPrefillPayload = (): ServiceBookingPrefill => {
    const resolvedShoppingDropoff =
      item.category === 'shopping'
        ? shoppingDeliveryMode === 'livraison_hotel'
          ? `Livraison hébergement : ${shoppingAddress.trim()}`
          : shoppingDeliveryMode === 'remise_guide'
          ? 'Remise via le chauffeur ou guide AMARO'
          : 'Retrait sur place en boutique'
        : undefined;
    return {
      date: prefillDate,
      time: prefillTime,
      checkOutDate:
        item.category === 'accommodation' ||
        (item.category === 'transport' && transportScope === 'multi_day')
          ? prefillCheckOutDate
          : undefined,
      transportScope: item.category === 'transport' ? transportScope : undefined,
      participants,
      pickupLocation: item.category === 'transport' ? pickupLocation.trim() : undefined,
      dropoffLocation:
        item.category === 'transport'
          ? dropoffLocation.trim()
          : resolvedShoppingDropoff,
      shoppingDeliveryMode: item.category === 'shopping' ? shoppingDeliveryMode : undefined,
      shoppingAddress:
        item.category === 'shopping' && shoppingDeliveryMode === 'livraison_hotel'
          ? shoppingAddress.trim()
          : undefined,
      quantitiesByOfferId: { ...quantitiesByOfferId },
      restaurantBookingType: item.category === 'restaurant' ? restaurantBookingType : undefined,
      fixedMenuPrice:
        item.category === 'restaurant' && restaurantBookingType === 'menu_fixe'
          ? fixedMenuPrice
          : undefined,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div
        ref={modalContainerRef}
        className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl"
      >
        {/* Top Photo Banner & Gallery Controls */}
        <div className="relative h-60 sm:h-72 bg-slate-900 overflow-hidden">
          {photoSrc && !detailImgError ? (
            <img
              src={photoSrc}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setDetailImgError(true)}
              onClick={() => setLightboxOpen(true)}
              className="w-full h-full object-cover cursor-zoom-in"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B192C] to-slate-800 text-slate-300 p-6 text-center space-y-2">
              <Camera className="w-8 h-8 text-amber-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Il n’y a pas de photo sur le site du prestataire
              </span>
              <span className="text-xs text-slate-400 max-w-md">
                {imgMeta.sourceNote}
              </span>
            </div>
          )}
          {isPhotoVerified && !detailImgError ? (
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 backdrop-blur-xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Photo site du prestataire</span>
              </span>
            </div>
          ) : imgMeta.indicator === 'photo_a_ajouter' || !photoSrc || detailImgError ? (
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-900/85 text-amber-300 border border-amber-500/30 backdrop-blur-xs">
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>Pas de photo sur le site du prestataire</span>
              </span>
            </div>
          ) : (
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-black/60 text-slate-200 border border-white/10 backdrop-blur-xs">
                Photo d'illustration
              </span>
            </div>
          )}

          <div className="absolute top-3 right-3 flex items-center gap-2">
            {photoSrc && !detailImgError && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Agrandir la photo"
                className="min-h-[40px] min-w-[40px] rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
            {onToggleFavorite && (
              <button
                type="button"
                aria-pressed={isFavorite}
                onClick={() => onToggleFavorite(item.id)}
                aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors ${
                  isFavorite
                    ? 'bg-rose-600 text-white'
                    : 'bg-black/65 text-white hover:bg-black'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-white' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fiche détaillée"
              className="min-h-[44px] min-w-[44px] rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {galleryUrls.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDetailImgError(false);
                  setActivePhotoIdx(
                    (prev) => (prev - 1 + galleryUrls.length) % galleryUrls.length
                  );
                }}
                aria-label="Photo précédente"
                className="absolute left-3 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailImgError(false);
                  setActivePhotoIdx((prev) => (prev + 1) % galleryUrls.length);
                }}
                aria-label="Photo suivante"
                className="absolute right-3 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent text-white space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-teal-300 font-medium">
              <span>
                {t.categories[item.category]} · <span className="capitalize">{item.cityId}</span>
                {item.department ? ` (${item.department})` : ''}
              </span>
              {itemAverageRating !== null && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-300" />
                  <span>{itemAverageRating}/5</span>
                  <span className="text-slate-300 font-normal">({itemReviews.length})</span>
                </span>
              )}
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
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight">
              {item.title}
            </h2>
          </div>
        </div>

        {/* Multi-photo thumbnail strip when multiple verified/declared photos exist */}
        {galleryUrls.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
            {galleryUrls.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => {
                  setDetailImgError(false);
                  setActivePhotoIdx(idx);
                }}
                className={`shrink-0 w-16 h-11 rounded-lg overflow-hidden border-2 transition-all ${
                  idx === activePhotoIdx
                    ? 'border-amber-400 opacity-100'
                    : 'border-transparent opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={url}
                  alt={`${item.title} ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        {/* Lightbox Zoom Overlay */}
        {lightboxOpen && photoSrc && !detailImgError && (
          <div
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Fermer l’aperçu plein écran"
              className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={photoSrc}
              alt={item.title}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
            />
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-6">
          {isAdmin && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-900 dark:text-amber-200">
                  Mode administrateur · Statut :{' '}
                  {item.status === 'published'
                    ? 'Affichée aux clients'
                    : `Masquée (${item.status})`}
                  {' · '}
                  {item.verificationStatus === 'verified' ? 'Vérifiée' : 'À vérifier'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {onAdminEdit && (
                  <button
                    type="button"
                    onClick={() => onAdminEdit(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-[#0B192C] text-white"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modifier</span>
                  </button>
                )}
                {onAdminToggleStatus && (
                  <button
                    type="button"
                    onClick={() => onAdminToggleStatus(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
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
                )}
                {onAdminToggleVerify && (
                  <button
                    type="button"
                    onClick={() => onAdminToggleVerify(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {item.verificationStatus === 'verified'
                        ? 'Marquer « à vérifier »'
                        : 'Marquer « vérifié »'}
                    </span>
                  </button>
                )}
                {onAdminEditPrice && (
                  <button
                    type="button"
                    onClick={() => onAdminEditPrice(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>Changer le prix</span>
                  </button>
                )}
                {onAdminEditPhoto && (
                  <button
                    type="button"
                    onClick={() => onAdminEditPhoto(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Gérer la photo</span>
                  </button>
                )}
                {onAdminDelete && (
                  <button
                    type="button"
                    onClick={() => onAdminDelete(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Price & Transparency Summary */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs text-slate-500 block">Repère tarifaire de la fiche</span>
              <strong className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {item.priceKnown === false ? t.common.priceOnRequest : formattedPrice}
              </strong>
              {(item.priceKnown === false || !isPartnerVerified) && (
                <span className="block text-xs text-amber-800 dark:text-amber-300 font-medium">
                  Tarif indicatif — montant exact confirmé après retour du prestataire
                </span>
              )}
              {item.priceRangeNote && (
                <span className="block text-xs text-slate-600 dark:text-slate-400">
                  {item.priceRangeNote}
                </span>
              )}
            </div>

            <div className="text-xs text-right text-slate-600 dark:text-slate-400 space-y-0.5 tabular-nums">
              <div className="font-semibold text-teal-700 dark:text-teal-400">
                {t.origins[item.dataOrigin]}
              </div>
              <div>
                {item.category === 'transport'
                  ? `Capacité indicative : ${item.capacity} places (nombre de véhicules libre)`
                  : item.category === 'accommodation'
                  ? `1 chambre acceptée jusqu’à 5 pers. · Durée réf. : ${item.durationMinutes} min`
                  : `Capacité réf. : max ${item.capacity} pers. · Durée réf. : ${item.durationMinutes} min`}
              </div>
            </div>
          </div>

          {/* Location & Standing Metadata */}
          <div className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Localisation :</strong> {item.address}
                {item.neighborhood ? ` · Quartier / Zone : ${item.neighborhood}` : ''}
              </span>
            </p>
            {item.standing && (
              <p>
                <strong>Catégorie d’établissement :</strong> {STANDING_LABELS[item.standing]}
              </p>
            )}
            <p className="leading-relaxed">{item.description}</p>
          </div>

          {/* General Establishment Amenities / Languages / Covered Axes (non-duplicate of Offers) */}
          {(item.amenities?.length || item.languagesSpoken?.length || item.coveredCities?.length) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              {item.amenities && item.amenities.length > 0 && (
                <div className="space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Services &amp; équipements connus :
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400">
                    {item.amenities.join(' · ')}
                  </p>
                </div>
              )}
              {item.languagesSpoken && item.languagesSpoken.length > 0 && (
                <div className="space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 flex items-center gap-1">
                    <Languages className="w-3.5 h-3.5 text-teal-600" />
                    Langues couvertes :
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400">
                    {item.languagesSpoken.join(' · ')}
                  </p>
                </div>
              )}
              {item.coveredCities && item.coveredCities.length > 0 && (
                <div className="space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Villes &amp; axes desservis :
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 capitalize">
                    {item.coveredCities.join(', ')}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              SINGLE UNIFIED SECTION: « Offres de ce prestataire » (Partie B1–B6)
             ===================================================================== */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  Offres de ce prestataire
                </h3>
                {isLoadingStocks && honestAvailability.circuit !== 'A' ? (
                  <div
                    role="status"
                    aria-busy="true"
                    className="mt-1 h-4 w-56 max-w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse"
                  >
                    <span className="sr-only">Vérification des stocks disponibles…</span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {honestAvailability.circuit === 'A'
                      ? CIRCUIT_A_HONEST_AVAILABILITY_TEXT
                      : honestAvailability.availabilityLabel}
                  </p>
                )}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {resolvedOffers.length} offre{resolvedOffers.length > 1 ? 's' : ''} documentée
                {resolvedOffers.length > 1 ? 's' : ''}
              </span>
            </div>

            {/* Client Filters inside Offers (B1) */}
            {resolvedOffers.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Capacité min.</label>
                  <NumericField
                    min={0}
                    allowEmptyDefault={0}
                    placeholder="Ex: 2"
                    value={minCapacityFilter.trim() === '' ? NaN : Number(minCapacityFilter)}
                    onValueChange={(next) => setMinCapacityFilter(next > 0 ? String(next) : '')}
                    className="w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Prix max. (FCFA)
                  </label>
                  <NumericField
                    min={0}
                    allowEmptyDefault={0}
                    placeholder="Ex: 85000"
                    value={maxPriceXofFilter.trim() === '' ? NaN : Number(maxPriceXofFilter)}
                    onValueChange={(next) => setMaxPriceXofFilter(next > 0 ? String(next) : '')}
                    className="w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                {(item.category === 'accommodation' || item.category === 'transport') && (
                  <div className="flex items-end">
                    <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={acOnlyFilter}
                        onChange={(e) => setAcOnlyFilter(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Climatisé uniquement</span>
                    </label>
                  </div>
                )}
                {item.category === 'transport' && (
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Chauffeur</label>
                    <select
                      value={driverFilter}
                      onChange={(e) =>
                        setDriverFilter(
                          e.target.value as 'all' | 'with_driver' | 'without_driver'
                        )
                      }
                      className="w-full min-h-[44px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="all">Toutes options</option>
                      <option value="with_driver">Avec chauffeur</option>
                      <option value="without_driver">Sans chauffeur</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Offer List */}
            {filteredOffers.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Aucune offre ne correspond aux filtres sélectionnés.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {filteredOffers.map((off) => {
                  const qty = quantitiesByOfferId[off.id] || 0;
                  const metaParts: string[] = [];
                  if (item.category !== 'transport' && typeof off.maxGuests === 'number') {
                    metaParts.push(
                      item.category === 'accommodation'
                        ? '1 chambre acceptée de 1 à 5 pers. (min. 2 dès 6 pers.)'
                        : `Max ${off.maxGuests} pers.`
                    );
                  }
                  if (off.bedsDescription) {
                    metaParts.push(off.bedsDescription);
                  }
                  if (typeof off.seats === 'number') {
                    metaParts.push(
                      item.category === 'transport'
                        ? `${off.seats} places indicatives (nombre de voitures libre)`
                        : `${off.seats} places`
                    );
                  }
                  if (off.transmission && off.transmission !== 'non précisé') {
                    metaParts.push(
                      off.transmission === 'automatique' ? 'Boîte automatique' : 'Boîte manuelle'
                    );
                  }
                  if (off.driverOption && off.driverOption !== 'unspecified') {
                    metaParts.push(DRIVER_OPTION_LABELS[off.driverOption]);
                  }
                  if (off.hasAirConditioning === true) {
                    metaParts.push('Climatisé');
                  } else if (off.hasAirConditioning === false) {
                    metaParts.push('Non climatisé');
                  }
                  if (off.languages && off.languages.length > 0) {
                    metaParts.push(`Langues : ${off.languages.join(', ')}`);
                  }
                  if (off.durationLabel) {
                    metaParts.push(off.durationLabel);
                  }

                  return (
                    <div
                      key={off.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {off.name}
                          </h4>
                          <span className="text-xs text-slate-500">
                            · {OFFER_PRICE_STATE_LABELS[off.priceState]}
                          </span>
                        </div>

                        {off.shortDescription && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {off.shortDescription}
                          </p>
                        )}

                        {metaParts.length > 0 && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                            {metaParts.join(' · ')}
                          </p>
                        )}

                        {off.amenities && off.amenities.length > 0 && (
                          <p className="text-xs text-slate-500">
                            Équipements : {off.amenities.join(' · ')}
                          </p>
                        )}

                        {(off.routeOrigin || off.routeDestination || off.publishedSchedule) && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {off.routeOrigin && off.routeDestination
                              ? `Trajet : ${off.routeOrigin} → ${off.routeDestination}`
                              : ''}
                            {off.publishedSchedule
                              ? ` · Horaires publiés : ${off.publishedSchedule}`
                              : ''}
                          </p>
                        )}

                        {(off.depositInfo ||
                          off.fuelPolicy ||
                          off.mileagePolicy ||
                          off.licenseRequired) && (
                          <p className="text-xs text-slate-500">
                            {[
                              off.depositInfo ? `Caution : ${off.depositInfo}` : null,
                              off.fuelPolicy ? `Carburant : ${off.fuelPolicy}` : null,
                              off.mileagePolicy ? `Kilométrage : ${off.mileagePolicy}` : null,
                              off.licenseRequired ? `Permis : ${off.licenseRequired}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}

                        {/* Honest Availability & Traceable Source per Offer (B1 & B5) */}
                        <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          {isLoadingStocks && honestAvailability.circuit !== 'A' ? (
                            <span
                              aria-hidden="true"
                              className="inline-block h-3.5 w-44 rounded bg-slate-200 dark:bg-slate-800 animate-pulse"
                            />
                          ) : (
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {honestAvailability.circuit === 'A'
                                ? CIRCUIT_A_HONEST_AVAILABILITY_TEXT
                                : honestAvailability.availabilityLabel}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            Source : {off.sourceName} ({off.consultedAt})
                          </span>
                          {(() => {
                            const safeOffSrc = toSafeExternalUrl(off.sourceUrl);
                            if (!safeOffSrc) return null;
                            return (
                              <>
                                <span aria-hidden="true">·</span>
                                <a
                                  href={safeOffSrc}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-teal-700 dark:text-teal-400 hover:underline"
                                >
                                  <span>Voir la source</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Price & Quantity Stepper */}
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-left sm:text-right">
                          <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 block">
                            {formatOfferPriceLabel(off)}
                          </span>
                        </div>

                        <div className="inline-flex items-center gap-2 border border-slate-300 dark:border-slate-700 rounded-lg p-1 bg-slate-50 dark:bg-slate-950">
                          <button
                            type="button"
                            onClick={() => adjustOfferQty(off.id, -1)}
                            disabled={qty === 0}
                            aria-label={`Retirer une unité de ${off.name}`}
                            className="min-h-[44px] min-w-[32px] inline-flex items-center justify-center rounded text-slate-700 dark:text-slate-200 disabled:opacity-35 hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustOfferQty(off.id, 1)}
                            aria-label={`Ajouter une unité de ${off.name}`}
                            className="min-h-[44px] min-w-[32px] inline-flex items-center justify-center rounded text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Dates, Travelers, Pickup/Dropoff & Live Selection Validation (B2, B3, B6) */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
              {(item.category === 'accommodation' || item.category === 'transport') &&
                hasLockedFolderStay && (
                  <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                    Dates alignées et verrouillées sur votre séjour ({folderStartDate} → {folderEndDate}, {stayNights}{' '}
                    {item.category === 'accommodation'
                      ? `nuit${stayNights > 1 ? 's' : ''}`
                      : `jour${stayNights > 1 ? 's' : ''}`}
                    ). Modifiez les dates depuis votre dossier si besoin.
                  </p>
                )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {item.category === 'accommodation'
                      ? 'Date d’arrivée'
                      : item.category === 'transport'
                      ? 'Début du séjour'
                      : 'Date souhaitée'}
                  </label>
                  <input
                    type="date"
                    disabled={
                      (item.category === 'accommodation' || item.category === 'transport') &&
                      hasLockedFolderStay
                    }
                    min={folderStartDate || getTodayIso()}
                    value={prefillDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPrefillDate(next);
                      if (item.category === 'accommodation' || item.category === 'transport') {
                        if (prefillCheckOutDate <= next) {
                          setPrefillCheckOutDate(addDaysIso(next, 1));
                        }
                      } else {
                        const nextAvailable = getAvailableTimeSlotsForDay({
                          existingItems: plannedItems,
                          date: next,
                          cityId: item.cityId,
                          category: item.category,
                          durationMinutes: item.durationMinutes,
                          folderStartDate,
                          folderEndDate,
                          arrivalFlightTime,
                          returnFlightTime,
                          openingHours: item.openingHours,
                          serviceId: item.id,
                          serviceTitle: item.title,
                        });
                        setPrefillTime(nextAvailable[0]?.startTime || '');
                      }
                    }}
                    className={`w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-900 border rounded-lg disabled:opacity-70 disabled:cursor-not-allowed ${
                      dateValidationError
                        ? 'border-rose-500 dark:border-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                </div>

                {item.category === 'accommodation' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Date de départ ({stayNights} nuit
                      {stayNights > 1 ? 's' : ''})
                    </label>
                    <input
                      type="date"
                      disabled={hasLockedFolderStay}
                      min={addDaysIso(prefillDate, 1)}
                      value={prefillCheckOutDate}
                      onChange={(e) => setPrefillCheckOutDate(e.target.value)}
                      className="w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-70 disabled:cursor-not-allowed"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Créneau horaire ({availableSlots.length} disponible{availableSlots.length > 1 ? 's' : ''})
                    </label>
                    {availableSlots.length > 0 ? (
                      <select
                        value={prefillTime}
                        onChange={(e) => setPrefillTime(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                      >
                        {availableSlots.map((slot) => (
                          <option key={slot.startTime} value={slot.startTime}>
                            {slot.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                        Aucun créneau disponible pour ce jour (horaires complets, déjà réservés ou incompatibles avec vos trajets). Changez de date.
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nombre de voyageurs
                  </label>
                    <NumericField
                      min={1}
                      max={50}
                      value={participants}
                      onValueChange={setParticipants}
                      className="w-full min-h-[44px] px-2.5 py-1.5 font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    {item.category === 'accommodation' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        1 à 5 pers. : 1 chambre minimum. Dès 6 pers. : min. {getRecommendedMinRooms(6)} chambres.
                      </p>
                    )}
                    {item.category === 'transport' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Nombre de véhicules libre selon votre choix.
                        {prefillDate === folderStartDate && arrivalFlightTime
                          ? ` Atterrissage à ${arrivalFlightTime} : prise en charge possible à partir d’1 h après.`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>

              {item.category === 'accommodation' &&
                (() => {
                  const overRoomMsg = getOverRoomAdvisoryMessage(
                    participants,
                    selectionValidation.totalSelectedUnits
                  );
                  if (!overRoomMsg) return null;
                  return (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200">
                      {overRoomMsg}
                    </div>
                  );
                })()}

              {item.category === 'transport' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-950 dark:text-teal-100 space-y-1">
                    <p className="font-bold">
                      Transport unique pour tout le séjour ({stayNights} jour{stayNights > 1 ? 's' : ''}) · {prefillDate} → {prefillCheckOutDate}
                    </p>
                    <p className="text-teal-800 dark:text-teal-300">
                      Tarif calculé sur tout le séjour (tarif journalier × {stayNights} jour{stayNights > 1 ? 's' : ''}). Couvre l’accueil et le retour aéroport{lodgingCityId && lodgingCityId !== 'abidjan' ? ` ainsi que le trajet Abidjan → ${lodgingCityId}` : ''} (à confirmer avec le prestataire selon sa fiche).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Lieu de prise en charge
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                        placeholder={
                          item.countryCode === 'CI'
                            ? 'Ex: Aéroport FHB Abidjan ou hôtel'
                            : 'Ex: Aéroport international ou hôtel'
                        }
                        className={`w-full min-h-[44px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded-lg ${
                          pickupLocationError
                            ? 'border-rose-500 dark:border-rose-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {pickupLocationError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                          {pickupLocationError}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Lieu de restitution / destination
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={dropoffLocation}
                        onChange={(e) => setDropoffLocation(e.target.value)}
                        placeholder={
                          item.countryCode === 'CI'
                            ? 'Ex: Grand-Bassam ou Plateau'
                            : 'Ex: Centre-ville ou lieu de séjour'
                        }
                        className={`w-full min-h-[44px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded-lg ${
                          dropoffLocationError
                            ? 'border-rose-500 dark:border-rose-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {dropoffLocationError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                          {dropoffLocationError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Restaurant Specific Case 1 (Table simple) vs Case 2 (Menu fixe) */}
              {item.category === 'restaurant' && (
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                  <span className="text-xs font-semibold block text-slate-800 dark:text-slate-200">
                    Formule de réservation restaurant :
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setRestaurantBookingType('table_simple')}
                      className={`p-2.5 rounded-lg text-left transition-colors border ${
                        restaurantBookingType === 'table_simple'
                          ? 'bg-white dark:bg-slate-900 border-teal-600 dark:border-teal-400 text-teal-950 dark:text-teal-200 shadow-xs'
                          : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <strong className="block">Cas 1 : Table simple (réservation sur place)</strong>
                      <span className="text-xs block text-slate-500">
                        Réservé pour vous sans paiement en ligne : vous réglez votre addition sur place selon ce que vous consommez.
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestaurantBookingType('menu_fixe')}
                      className={`p-2.5 rounded-lg text-left transition-colors border ${
                        restaurantBookingType === 'menu_fixe'
                          ? 'bg-white dark:bg-slate-900 border-teal-600 dark:border-teal-400 text-teal-950 dark:text-teal-200 shadow-xs'
                          : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <strong className="block">Cas 2 : Menu indicatif</strong>
                      <span className="text-xs block text-slate-500">
                        Réservé pour vous : le repas et les boissons se règlent directement sur place selon ce que vous consommez.
                      </span>
                    </button>
                  </div>
                  {restaurantBookingType === 'menu_fixe' && (
                    <div className="pt-1 flex items-center gap-2 text-xs">
                      <label className="text-slate-600 dark:text-slate-400 font-medium">
                        Prix du menu par personne :
                      </label>
                      <NumericField
                        min={2000}
                        step={500}
                        value={fixedMenuPrice}
                        onValueChange={setFixedMenuPrice}
                        className="w-28 min-h-[44px] px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-right font-mono font-bold"
                      />
                      <span className="font-mono text-slate-500">FCFA</span>
                    </div>
                  )}
                </div>
              )}

              {/* Shopping C2 Delivery / Pickup Mode */}
              {item.category === 'shopping' && (
                <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
                  <span className="text-xs font-semibold block text-slate-800 dark:text-slate-200">
                    Mode de réception de vos achats :
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'retrait_boutique' as const, label: 'Retrait sur place' },
                      { id: 'livraison_hotel' as const, label: 'Livraison hébergement' },
                      { id: 'remise_guide' as const, label: 'Via chauffeur / guide' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShoppingDeliveryMode(opt.id)}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
                          shoppingDeliveryMode === opt.id
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {shoppingDeliveryMode === 'livraison_hotel' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Nom de votre hébergement ou adresse de livraison
                      </label>
                      <input
                        type="text"
                        value={shoppingAddress}
                        onChange={(e) => setShoppingAddress(e.target.value)}
                        placeholder="Ex: Hôtel Ivoire, chambre ou réception..."
                        className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {(isFolderReadOnly ||
                sealedItemConflict ||
                transportConflict ||
                !geoCompat.compatible ||
                !timeValidation.valid ||
                dateValidationError ||
                pickupLocationError ||
                dropoffLocationError ||
                shoppingDeliveryError) && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {isFolderReadOnly
                      ? 'Ce dossier est déjà réglé ou terminé : aucune modification n’est possible.'
                      : dateValidationError ||
                        sealedItemConflict ||
                        transportConflict ||
                        (!geoCompat.compatible && geoCompat.reason) ||
                        (!timeValidation.valid && timeValidation.reason) ||
                        pickupLocationError ||
                        dropoffLocationError ||
                        shoppingDeliveryError}
                  </span>
                </div>
              )}

              {!selectionValidation.valid ? (
                <div className="flex items-start gap-2 text-red-700 dark:text-red-300 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{selectionValidation.error}</span>
                </div>
              ) : (
                (() => {
                  const rawBasePrice =
                    item.category === 'restaurant' && restaurantBookingType === 'table_simple'
                      ? 0
                      : selectionValidation.providerSubtotalInServiceCurrency > 0
                      ? selectionValidation.providerSubtotalInServiceCurrency
                      : item.priceKnown !== false && item.priceAmount > 0
                      ? item.priceAmount * participants
                      : 0;
                  const isPriceOnRequest =
                    item.category !== 'restaurant' &&
                    rawBasePrice === 0 &&
                    (item.priceKnown === false || selectionValidation.hasPriceToVerify);

                  const sched = computeCategoryPaymentSchedule({
                    category: item.category,
                    circuit: isPartnerVerified ? 'B' : 'A',
                    providerPrice: rawBasePrice,
                    currency: item.currency,
                    restaurantBookingType: item.category === 'restaurant' ? restaurantBookingType : undefined,
                    fixedMenuPrice: item.category === 'restaurant' && restaurantBookingType === 'menu_fixe' ? fixedMenuPrice : undefined,
                  });

                  return (
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      {/* Client Transparency: Single Dossier Fee & Direct Pricing */}
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {isPartnerVerified
                              ? 'Prestataire Partenaire Conventionné'
                              : 'Prestataire du Catalogue AMARO'}
                          </span>
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                            {CLIENT_TAXES_AND_FEES_LABEL}
                          </span>
                        </div>

                        {selectionValidation.priceBreakdownFormula && (
                          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
                            Formule : {selectionValidation.priceBreakdownFormula}
                          </div>
                        )}

                        {isPriceOnRequest ? (
                          <p className="font-medium text-amber-800 dark:text-amber-300">
                            Tarif sur demande : le prestataire confirmera son tarif réel avant tout règlement.
                          </p>
                        ) : (
                          <div className="space-y-1 text-slate-600 dark:text-slate-300">
                            {selectionValidation.hasPriceToVerify ? (
                              <div className="space-y-1 font-mono">
                                <p className="font-bold text-emerald-800 dark:text-emerald-300">
                                  Total sûr (tarif ferme) :{' '}
                                  {(selectionValidation.firmSubtotalInServiceCurrency || 0).toLocaleString('fr-FR')} FCFA
                                </p>
                                {(selectionValidation.toVerifySubtotalInServiceCurrency || 0) > 0 && (
                                  <p className="font-bold text-amber-800 dark:text-amber-300">
                                    Montant indicatif à vérifier :{' '}
                                    {(selectionValidation.toVerifySubtotalInServiceCurrency || 0).toLocaleString('fr-FR')} FCFA
                                  </p>
                                )}
                                {(selectionValidation.onRequestLinesCount || 0) > 0 && (
                                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                                    + {selectionValidation.onRequestLinesCount} offre(s) « Tarif sur demande »
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                {item.category === 'restaurant' ||
                                item.category === 'site' ||
                                item.category === 'translation'
                                  ? 'Réservé pour vous — Paiement sur place.'
                                  : `Prix sûr prestataire : ${sched.providerPrice.toLocaleString('fr-FR')} FCFA`}
                              </p>
                            )}
                            <p className="text-xs text-slate-500">
                              {CLIENT_TAXES_AND_FEES_LABEL} (réglés une seule fois par dossier).
                            </p>
                          </div>
                        )}
                      </div>

                      {/* The 2 Separated Totals: À PAYER EN LIGNE vs À PAYER SUR PLACE */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 block">
                            À PAYER EN LIGNE
                          </span>
                          <strong className="font-mono text-lg text-teal-950 dark:text-teal-100 block">
                            {item.category === 'restaurant' ||
                            item.category === 'site' ||
                            item.category === 'translation'
                              ? '0 FCFA (réservé pour vous)'
                              : isPriceOnRequest
                              ? 'Tarif sur demande'
                              : `${sched.payNowAmount.toLocaleString('fr-FR')} FCFA`}
                          </strong>
                          <span className="text-xs text-teal-900/80 dark:text-teal-300/80 block leading-tight">
                            {isPriceOnRequest
                              ? 'Montant confirmé par devis avant validation de votre paiement.'
                              : item.category === 'accommodation' || item.category === 'transport'
                              ? 'Transport et hébergement réglés en ligne à la réservation.'
                              : 'Aucun paiement en ligne requis pour cette prestation.'}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
                            À PAYER SUR PLACE
                          </span>
                          <strong className="font-mono text-lg text-slate-900 dark:text-slate-100 block">
                            {item.category === 'restaurant'
                              ? 'Selon votre consommation'
                              : item.category === 'site' || item.category === 'translation'
                              ? sched.payOnSiteAmount > 0
                                ? `${sched.payOnSiteAmount.toLocaleString('fr-FR')} FCFA`
                                : 'Selon tarif convenu'
                              : isPriceOnRequest
                              ? 'À confirmer'
                              : sched.payOnSiteAmount > 0
                              ? `${sched.payOnSiteAmount.toLocaleString('fr-FR')} FCFA`
                              : 'Aucun reste à payer'}
                          </strong>
                          <span className="text-xs text-slate-600 dark:text-slate-400 block leading-tight">
                            {sched.payOnSiteDescription}
                          </span>
                        </div>
                      </div>

                      {/* Category Specific Cancellation Policy (clear traveler summary) */}
                      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                        <strong className="font-bold flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatFriendlyCancellationSummary(item, locale)}</span>
                        </strong>
                        <p className="leading-relaxed text-xs opacity-90">
                          {sched.cancellationRuleDescription}
                        </p>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </section>

          {/* 14-Point Structured Heritage & Natural Site Sheet */}
          {ed && (
            <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Fiche Patrimoniale &amp; Touristique Complète — {ed.cityAndDepartment}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Histoire &amp; Origine du site
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ed.historyAndOrigin}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Signification culturelle, naturelle ou spirituelle
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ed.culturalOrNaturalSignificance}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Ce que l’on peut y découvrir
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ed.visitorDiscoveries}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Expériences &amp; activités possibles
                  </strong>
                  <ul className="list-disc list-inside text-slate-600 dark:text-slate-400 space-y-0.5">
                    {ed.possibleExperiences.map((ex) => (
                      <li key={ex}>{ex}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Informations pratiques &amp; Conditions d’accès
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ed.practicalInfo} — {ed.accessConditions}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1">
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Horaires, tarifs &amp; Visites guidées
                  </strong>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ed.hoursAndTariffs} · <strong>Guidage :</strong> {ed.guidedTourAvailable}
                  </p>
                </div>
                <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-1 md:col-span-2">
                  <strong className="text-amber-950 dark:text-amber-200 block">
                    Règles à respecter &amp; Recommandations aux voyageurs
                  </strong>
                  <ul className="list-disc list-inside text-amber-900 dark:text-amber-300 space-y-0.5">
                    {ed.respectRules.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-xs text-amber-900 dark:text-amber-200 pt-1">
                    <strong>Conseils terrain :</strong> {ed.visitorRecommendations.join(' · ')}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                <strong>Sources documentaires :</strong>{' '}
                {ed.sources.map((s) => s.name).join(' · ')}
              </p>
            </div>
          )}

          {/* Admin-designated Sacred or Ceremonial Site Respect Notice */}
          {isSacredOrCeremonialItem(item) && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl space-y-1.5 text-xs text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-2 font-bold">
                <HeartHandshake className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  Lieu sacré ou cérémoniel (signalé par l&apos;administrateur) — Information de
                  respect
                </span>
              </div>
              <p className="leading-relaxed">
                {item.sacredNotice ||
                  "Tenue vestimentaire respectueuse recommandée, interdiction de photographier sans autorisation explicite du gardien des lieux et présence d'un guide local agréé conseillée."}
              </p>
            </div>
          )}

          {/* Verified Post-Stay Traveler Reviews ONLY (zero fake ratings) */}
          {itemReviews.length > 0 && (
            <div className="p-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <strong className="text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  Avis de voyageurs ayant réservé et terminé cette prestation ({itemReviews.length})
                </strong>
              </div>
              <div className="space-y-2">
                {itemReviews.map((rv) => (
                  <div
                    key={rv.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <strong className="text-slate-800 dark:text-slate-200">
                        {rv.authorDisplayName} · {rv.rating}/5
                      </strong>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Séjour vérifié · {rv.createdAtIso.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 mt-1">{rv.comment}</p>
                    {rv.providerReply && (
                      <div className="mt-2 p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                        <strong className="text-slate-900 dark:text-white">
                          Réponse ({rv.providerReplyAuthorName || 'Prestataire'}) :
                        </strong>{' '}
                        {rv.providerReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Honest Origin, Source & Verification Date Disclaimer */}
          <div className="p-3.5 bg-slate-100 dark:bg-slate-800/70 rounded-xl flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            {isPartnerVerified ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {isAmaroAssistance
                  ? 'Offre propre d’accompagnement humain AMARO.VOYAGE'
                  : isPartnerVerified
                  ? 'Partenaire AMARO conventionné'
                  : 'Établissement recensé dans l’annuaire public — non vérifié contractuellement'}
              </p>
              <p>{activationMeta.publicNotice}</p>
              <p className="text-xs text-slate-500">
                Source : <strong>{item.sourceName || 'Répertoire public documenté'}</strong> · Date
                de vérification :{' '}
                <strong>
                  {item.verifiedAt ? item.verifiedAt.slice(0, 10) : 'à vérifier lors d’une demande'}
                </strong>
                {(() => {
                  const safeItemSrc = toSafeExternalUrl(item.sourceUrl);
                  if (!safeItemSrc) return null;
                  return (
                    <>
                      {' '}
                      ·{' '}
                      <a
                        href={safeItemSrc}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        Lien source consulté
                      </a>
                    </>
                  );
                })()}
              </p>
            </div>
          </div>

          {isCityUnready && cityBookability && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Bientôt disponible — Réservations non encore ouvertes pour cette ville</p>
                <p className="mt-0.5">{cityBookability.reasonText}</p>
              </div>
            </div>
          )}

          {/* Action Buttons — Single CTA rule */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
            >
              Fermer
            </button>
            {sealedItemConflict && onOpenJourneyTab ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenJourneyTab();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl whitespace-nowrap shrink-0"
              >
                <span>Modifier dans mon dossier</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSubmitSelection}
                onClick={async () => {
                  const prefill = buildPrefillPayload();
                  const ok = await onAddToJourney(item, prefill);
                  if (ok !== false) {
                    onClose();
                  }
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>
                  {isFolderReadOnly
                    ? 'Dossier réglé (verrouillé)'
                    : isCityUnready
                    ? 'Bientôt disponible'
                    : 'Ajouter à mon séjour'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface AccommodationComparatorModalProps {
  items: CatalogueItem[];
  onClose: () => void;
  onRemoveItem: (id: string) => void;
  onSelectForJourney: (item: CatalogueItem) => void;
  formatPrice: (item: CatalogueItem) => string;
}

export function AccommodationComparatorModal({
  items,
  onClose,
  onRemoveItem,
  onSelectForJourney,
  formatPrice,
}: AccommodationComparatorModalProps) {
  if (items.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-5xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              Comparateur d’Hébergements AMARO.VOYAGE
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Comparaison côte à côte ({items.length} établissement{items.length > 1 ? 's' : ''})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3.5 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 rounded-xl"
          >
            Fermer
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pr-3 w-40 text-slate-500 font-semibold">Critère</th>
                {items.map((it) => (
                  <th key={it.id} className="py-3 px-3 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {it.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(it.id)}
                        className="text-slate-400 hover:text-red-500"
                        aria-label="Retirer de la comparaison"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Ville &amp; Quartier</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className="py-3 px-3 capitalize text-slate-700 dark:text-slate-300"
                  >
                    {it.cityId} — {it.neighborhood || it.address}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Standing</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className="py-3 px-3 font-medium text-teal-700 dark:text-teal-400"
                  >
                    {it.standing ? STANDING_LABELS[it.standing] : 'Hôtellerie'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Tarif / Repère</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className="py-3 px-3 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  >
                    <div>{formatPrice(it)}</div>
                    {it.priceRangeNote && (
                      <div className="font-sans text-xs text-slate-500 mt-0.5">
                        {it.priceRangeNote}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Chambres / Formules</td>
                {items.map((it) => (
                  <td key={it.id} className="py-3 px-3 text-slate-600 dark:text-slate-400">
                    {it.roomTypes?.join(', ') || GENERIC_FALLBACK_ROOM_LABEL}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">
                  Services &amp; Équipements
                </td>
                {items.map((it) => (
                  <td key={it.id} className="py-3 px-3 text-slate-600 dark:text-slate-400">
                    {it.amenities?.join(' · ') || 'Non précisé publiquement'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Statut &amp; Capacité</td>
                {items.map((it) => (
                  <td
                    key={it.id}
                    className="py-3 px-3 text-slate-600 dark:text-slate-400 tabular-nums"
                  >
                    Max {it.capacity} pers. ·{' '}
                    {it.verificationStatus === 'verified'
                      ? 'Vérifié'
                      : it.verificationStatus === 'partially_verified'
                      ? 'Partiellement vérifié'
                      : 'À confirmer'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-3 font-semibold text-slate-500">Action</td>
                {items.map((it) => (
                  <td key={it.id} className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectForJourney(it);
                      }}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl whitespace-nowrap"
                    >
                      Ajouter à mon séjour
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

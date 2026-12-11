import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Clock,
  CreditCard,
  Edit3,
  FileText,
  Heart,
  Lock,
  Minus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type {
  CatalogueItem,
  CurrencyCode,
  IdentityVerificationDoc,
  JourneyItemDoc,
  NotificationDispatchDoc,
  NotificationDoc,
  ProviderOfferDoc,
  ReservationDoc,
  SystemSettingDoc,
  TravelerReviewDoc,
  UserSavedPreferencesDoc,
} from '../../types/amaro';
import { cleanClientSettingValue } from '../../data/amaroGovernanceDefaults';
import {
  CLIENT_TAXES_AND_FEES_LABEL,
  OFFER_PRICE_STATE_LABELS,
  parseSelectedOffersJson,
  resolveServiceOffers,
} from '../../lib/offerEngine';
import {
  getAvailableTimeSlotsForDay,
  mergeOccupiedReservationsIntoItems,
} from '../../lib/scheduleSlotHelper';
import { compressReceiptImageToDataUrl } from '../../lib/imageUploadHelper';
import { addDaysIso, getTodayIso, toSafeExternalUrl } from '../../lib/formValidation';
import { IDENTITY_STATUS_META } from './IdentityVerificationModal';
import { NumericField } from './NumericField';
import { TravelerVoucherModal } from './TravelerVoucherModal';

export interface OnlinePaymentGatewayClientStatus {
  configured: boolean;
  provider: string | null;
  modeLabel: string;
}

interface JourneyReservationsPanelProps {
  activeFolderExists: boolean;
  folderReservations: ReservationDoc[];
  dossierGlobalConfirmation: {
    badge: string;
    tone: string;
    confirmedCount: number;
    pendingCount: number;
    failedCount: number;
    dependentWarnings: string[];
  };
  catalogue: CatalogueItem[];
  providerOffers: ProviderOfferDoc[];
  countrySetting: SystemSettingDoc | null;
  activeTransportProvider: { providerId: string; title: string } | null;
  identityByReservation: Record<string, IdentityVerificationDoc>;
  notifications: NotificationDoc[];
  userSavedPrefs: UserSavedPreferencesDoc | null;
  serverChannelDiag: Record<
    string,
    { configured: boolean; status: string; providerMode?: string }
  >;
  recentChannelDispatches: NotificationDispatchDoc[];
  loadingChannelDispatches: boolean;
  loadingReceiptId: string | null;
  travelerReviews: TravelerReviewDoc[];
  activeFolderStatus?: string;
  activeFolderStartDate?: string;
  activeFolderEndDate?: string;
  activeFolderArrivalTime?: string;
  activeFolderReturnTime?: string;
  folderItems?: JourneyItemDoc[];
  gatewayStatus?: OnlinePaymentGatewayClientStatus | null;
  onStartOnlineReservationCheckout?: (res: ReservationDoc) => Promise<void>;
  onlineCheckoutBusyId?: string | null;
  onRefreshChannelDispatches: () => Promise<void>;
  onToggleNotificationChannel?: (channel: 'email' | 'sms' | 'whatsapp') => Promise<void>;
  onToggleMuteNonEssential?: () => Promise<void>;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead?: () => Promise<void>;
  onClientValidateReservation: (reservation: ReservationDoc) => Promise<void>;
  onClientInitiatePayment: (
    reservation: ReservationDoc,
    paymentDetails?: {
      paymentMethod?: string;
      transactionRef?: string;
      payerPhone?: string;
      paidAmountXof?: number;
      proofImageDataUrl?: string;
    }
  ) => Promise<void>;
  onClientCancelReservation: (reservation: ReservationDoc) => Promise<void>;
  onRequestAlternativeItem: (
    item: CatalogueItem,
    date: string,
    startTime: string,
    participants: number
  ) => Promise<boolean | void>;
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
  onSubmitTravelerReview?: (payload: {
    reservation: ReservationDoc;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onSendProviderThankYou?: (payload: {
    reservation: ReservationDoc;
    message: string;
  }) => Promise<void>;
  onOpenElectronicReceipt: (res: ReservationDoc) => Promise<void>;
  onOpenIdentityModal: (res: ReservationDoc) => void;
  onOpenNewFolderForm: () => void;
  onAbandonFolder: () => void;
  onFetchSmartAlternatives: (res: ReservationDoc, broaden: boolean) => Promise<void>;
  altDrawerRes: ReservationDoc | null;
  setAltDrawerRes: (res: ReservationDoc | null) => void;
  broadenAltSearch: boolean;
  loadingAlts: boolean;
  serverAlternatives: CatalogueItem[];
  altEmptyReason: string;
  recalcPreview: {
    candidate: CatalogueItem;
    forReservation: ReservationDoc;
    valid: boolean;
    conflicts: string[];
    warnings: string[];
    beforeTotalXof: number;
    afterTotalXof: number;
    deltaXof: number;
    summaryFr: string;
  } | null;
  setRecalcPreview: (val: null) => void;
  onPreviewRecalculation: (res: ReservationDoc, alt: CatalogueItem) => Promise<void>;
  onApplyRecalculationAlternative: () => Promise<void>;
  formatMoney: (amount: number, cur: CurrencyCode | string) => string;
  isPriceOnRequestSnapshot: (pricingSnapshot: string | undefined) => boolean;
  onRequestInterpreterChange?: (
    reservation: ReservationDoc,
    reason: string
  ) => Promise<{ ok: boolean; whatsappUrl?: string | null; message?: string }>;
  onNotify?: (msg: string) => void;
}

const RESERVATION_STATUS_LABELS: Record<ReservationDoc['status'], string> = {
  pending_provider: 'En attente de confirmation de l’établissement',
  accepted: 'Disponible — Prêt à payer',
  rejected: 'Complet / Indisponible à cette date',
  alternative_proposed: 'Une autre proposition est disponible',
  awaiting_payment: 'Validée — En attente de votre paiement',
  confirmed: 'Confirmée — Votre réservation est prête',
  cancelled: 'Annulée',
  refunded: 'Remboursée',
};

const PAYMENT_STATUS_LABELS: Record<ReservationDoc['paymentStatus'], string> = {
  unpaid: 'À payer',
  initiated: 'Paiement en cours de vérification',
  pending: 'Paiement en cours de vérification',
  succeeded: 'Payé et confirmé',
  failed: 'Paiement non abouti',
  refunded: 'Remboursé',
};

export function JourneyReservationsPanel({
  activeFolderExists,
  folderReservations,
  dossierGlobalConfirmation,
  catalogue,
  providerOffers,
  countrySetting,
  activeTransportProvider,
  identityByReservation,
  notifications,
  userSavedPrefs,
  serverChannelDiag,
  recentChannelDispatches,
  loadingChannelDispatches,
  loadingReceiptId,
  travelerReviews,
  activeFolderStatus,
  activeFolderStartDate,
  activeFolderEndDate,
  activeFolderArrivalTime,
  activeFolderReturnTime,
  folderItems = [],
  gatewayStatus = null,
  onStartOnlineReservationCheckout,
  onlineCheckoutBusyId = null,
  onRefreshChannelDispatches,
  onToggleNotificationChannel,
  onToggleMuteNonEssential,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClientValidateReservation,
  onClientInitiatePayment,
  onClientCancelReservation,
  onRequestAlternativeItem,
  onClientUpdateReservationOffers,
  onRequestReservationModification,
  onClientUpdateTransportDetails,
  onSubmitTravelerReview,
  onSendProviderThankYou,
  onOpenElectronicReceipt,
  onOpenIdentityModal,
  onOpenNewFolderForm,
  onAbandonFolder,
  onFetchSmartAlternatives,
  altDrawerRes,
  setAltDrawerRes,
  broadenAltSearch,
  loadingAlts,
  serverAlternatives,
  altEmptyReason,
  recalcPreview,
  setRecalcPreview,
  onPreviewRecalculation,
  onApplyRecalculationAlternative,
  formatMoney,
  isPriceOnRequestSnapshot,
  onRequestInterpreterChange,
  onNotify,
}: JourneyReservationsPanelProps) {
  const [busyReservationId, setBusyReservationId] = useState<string | null>(null);
  const [voucherModalRes, setVoucherModalRes] = useState<ReservationDoc | null>(null);
  const [resPayMethodByRes, setResPayMethodByRes] = useState<Record<string, string>>({});
  const [resTxRefByRes, setResTxRefByRes] = useState<Record<string, string>>({});
  const [resPhoneByRes, setResPhoneByRes] = useState<Record<string, string>>({});
  const [resAmountByRes, setResAmountByRes] = useState<Record<string, number>>({});
  const [resProofImgByRes, setResProofImgByRes] = useState<Record<string, string>>({});
  const [manualFallbackOpenByRes, setManualFallbackOpenByRes] = useState<Record<string, boolean>>({});
  const [editingOffersResId, setEditingOffersResId] = useState<string | null>(null);
  const [editOfferQuantities, setEditOfferQuantities] = useState<Record<string, number>>({});
  const [editOfferParticipants, setEditOfferParticipants] = useState<number>(2);
  const [editOfferCheckOutDate, setEditOfferCheckOutDate] = useState<string>('');
  const [savingOfferEdit, setSavingOfferEdit] = useState<boolean>(false);
  const [editingModReqResId, setEditingModReqResId] = useState<string | null>(null);
  const [modReqDate, setModReqDate] = useState<string>('');
  const [modReqCheckOutDate, setModReqCheckOutDate] = useState<string>('');
  const [modReqTime, setModReqTime] = useState<string>('');
  const [modReqPickup, setModReqPickup] = useState<string>('');
  const [modReqDropoff, setModReqDropoff] = useState<string>('');
  const [modReqRoomsCount, setModReqRoomsCount] = useState<number>(1);
  const [modReqAltServiceId, setModReqAltServiceId] = useState<string>('');
  const [modReqReason, setModReqReason] = useState<string>('');
  const [modReqBusyId, setModReqBusyId] = useState<string | null>(null);
  const [modReqFeedbackByRes, setModReqFeedbackByRes] = useState<
    Record<string, { ok: boolean; message: string; whatsappUrl?: string | null }>
  >({});
  const [reviewRatingByRes, setReviewRatingByRes] = useState<Record<string, number>>({});
  const [reviewTextByRes, setReviewTextByRes] = useState<Record<string, string>>({});
  const [thankYouTextByRes, setThankYouTextByRes] = useState<Record<string, string>>({});
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [togglingChannel, setTogglingChannel] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'action_needed' | 'confirmed'>('all');
  const [interpreterChangeResId, setInterpreterChangeResId] = useState<string | null>(null);
  const [interpreterChangeReasonByRes, setInterpreterChangeReasonByRes] = useState<Record<string, string>>({});
  const [interpreterChangeBusyId, setInterpreterChangeBusyId] = useState<string | null>(null);
  const [interpreterChangeFeedbackByRes, setInterpreterChangeFeedbackByRes] = useState<
    Record<string, { ok: boolean; message: string; whatsappUrl?: string | null }>
  >({});

  const buildAvailableSlotsForRes = (res: ReservationDoc, targetDate: string) => {
    const svc = catalogue.find((c) => c.id === res.serviceId);
    const matchingFolderItem = folderItems.find(
      (it) =>
        it.serviceId === res.serviceId &&
        it.date === res.scheduledDate &&
        it.startTime === res.scheduledTime
    );
    const occupiedItems = mergeOccupiedReservationsIntoItems(
      folderItems,
      folderReservations,
      res.folderId,
      res.id
    );
    return getAvailableTimeSlotsForDay({
      existingItems: occupiedItems,
      excludeItemId: matchingFolderItem?.id,
      date: targetDate,
      cityId: res.cityId,
      category: res.category,
      durationMinutes: matchingFolderItem?.durationMinutes || svc?.durationMinutes || 60,
      folderStartDate: activeFolderStartDate,
      folderEndDate: activeFolderEndDate,
      arrivalFlightTime: activeFolderArrivalTime,
      returnFlightTime: activeFolderReturnTime,
      openingHours: svc?.openingHours,
      serviceId: res.serviceId,
      serviceTitle: res.serviceTitle,
    });
  };

  if (!activeFolderExists) return null;

  const filteredReservations = folderReservations.filter((res) => {
    if (statusFilter === 'action_needed') {
      return (
        res.status === 'alternative_proposed' ||
        res.status === 'accepted' ||
        res.status === 'awaiting_payment' ||
        res.status === 'rejected'
      );
    }
    if (statusFilter === 'confirmed') {
      return res.status === 'confirmed' || res.paymentStatus === 'succeeded';
    }
    return true;
  });

  const actionNeededCount = folderReservations.filter(
    (r) =>
      r.status === 'alternative_proposed' ||
      r.status === 'accepted' ||
      r.status === 'awaiting_payment' ||
      r.status === 'rejected'
  ).length;
  const confirmedCount = folderReservations.filter(
    (r) => r.status === 'confirmed' || r.paymentStatus === 'succeeded'
  ).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
      <section className="lg:col-span-7 space-y-4">
        <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                Suivi de vos réservations · {dossierGlobalConfirmation.badge}
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Confirmer &amp; payer mes réservations ({folderReservations.length})
              </h2>
            </div>

            {folderReservations.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: `Toutes (${folderReservations.length})` },
                    { id: 'action_needed', label: `À agir (${actionNeededCount})` },
                    { id: 'confirmed', label: `Confirmées (${confirmedCount})` },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setStatusFilter(flt.id)}
                    className={`min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                      statusFilter === flt.id
                        ? 'bg-[#0B192C] text-white dark:bg-teal-500 dark:text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Confirmées : <strong>{dossierGlobalConfirmation.confirmedCount}</strong> · En attente :{' '}
            <strong>{dossierGlobalConfirmation.pendingCount}</strong> · Indisponibles/Expirées :{' '}
            <strong>{dossierGlobalConfirmation.failedCount}</strong> · Aucun débit sans disponibilité validée.
          </p>
        </div>

        {(dossierGlobalConfirmation.failedCount > 0 ||
          dossierGlobalConfirmation.dependentWarnings.length > 0) && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
            <p className="font-bold text-amber-950 dark:text-amber-200">
              Confirmation partielle détectée — Vous gardez le choix complet :
            </p>
            {dossierGlobalConfirmation.dependentWarnings.map((w, i) => (
              <p key={i} className="text-amber-900 dark:text-amber-300">
                • {w}
              </p>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const firstFailed = folderReservations.find(
                    (r) => r.status === 'rejected' || r.dispatchStatus === 'expired'
                  );
                  if (firstFailed) void onFetchSmartAlternatives(firstFailed, false);
                }}
                className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#0B192C] text-white font-bold"
              >
                1. Chercher une alternative disponible
              </button>
              <button
                type="button"
                onClick={() =>
                  onNotify?.(
                    'Vous avez choisi de conserver uniquement les prestations déjà confirmées de votre dossier.'
                  )
                }
                className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-emerald-700 text-white font-bold"
              >
                2. Continuer avec ce qui est confirmé
              </button>
              <button
                type="button"
                onClick={onAbandonFolder}
                className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-rose-100 text-rose-800 font-bold"
              >
                3. Abandonner le dossier
              </button>
            </div>
          </div>
        )}

        {altDrawerRes && (
          <div className="p-5 rounded-2xl bg-teal-50/80 dark:bg-slate-900 border-2 border-teal-400 dark:border-teal-700 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-sm text-slate-900 dark:text-white">
                  Alternatives réelles pour « {altDrawerRes.serviceTitle} » ({altDrawerRes.cityId})
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Jusqu’à 3 options compatibles (priorité aux Partenaires AMARO conventionnés et respect du transport unique du séjour).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAltDrawerRes(null);
                  setRecalcPreview(null);
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500"
                aria-label="Fermer les alternatives"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingAlts ? (
              <p className="text-slate-500">Recherche des disponibilités réelles du catalogue...</p>
            ) : serverAlternatives.length === 0 ? (
              <div className="space-y-2">
                <p className="text-amber-900 dark:text-amber-300 font-medium">
                  {altEmptyReason ||
                    'Aucune alternative exacte disponible dans cette ville et ce budget.'}
                </p>
                {!broadenAltSearch && (
                  <button
                    type="button"
                    onClick={() => void onFetchSmartAlternatives(altDrawerRes, true)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B192C] text-white font-bold"
                  >
                    Élargir la recherche (villes voisines / budget élargi)
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {serverAlternatives.map((alt) => (
                  <div
                    key={alt.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <strong className="text-slate-900 dark:text-white block">
                        {alt.title}{' '}
                        {alt.dataOrigin === 'verified_partner' ? '· Partenaire AMARO' : ''}
                      </strong>
                      <span className="text-slate-500 capitalize">
                        {alt.cityId} ·{' '}
                        {alt.priceKnown === false
                          ? 'Tarif sur demande'
                          : formatMoney(alt.priceAmount, alt.currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onPreviewRecalculation(altDrawerRes, alt)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold"
                    >
                      Vérifier l’impact avant/après
                    </button>
                  </div>
                ))}
              </div>
            )}

            {recalcPreview && (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-700 space-y-2.5">
                <p className="font-bold text-slate-900 dark:text-white">
                  Résumé Avant / Après :
                </p>
                <p className="text-slate-700 dark:text-slate-300">{recalcPreview.summaryFr}</p>
                <p className="font-mono">
                  Avant : {formatMoney(recalcPreview.beforeTotalXof, 'XOF')} → Après :{' '}
                  {formatMoney(recalcPreview.afterTotalXof, 'XOF')} (Différence :{' '}
                  <strong>
                    {recalcPreview.deltaXof >= 0 ? '+' : ''}
                    {formatMoney(recalcPreview.deltaXof, 'XOF')}
                  </strong>
                  )
                </p>
                {recalcPreview.conflicts.map((c, idx) => (
                  <p key={idx} className="text-rose-700 font-semibold">
                    • Conflit horaire/règle : {c}
                  </p>
                ))}
                {recalcPreview.warnings.map((w, idx) => (
                  <p key={idx} className="text-amber-700">
                    • Vigilance : {w}
                  </p>
                ))}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!recalcPreview.valid}
                    onClick={() => void onApplyRecalculationAlternative()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold"
                  >
                    Confirmer et demander cette alternative
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecalcPreview(null)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {filteredReservations.length === 0 ? (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-600 dark:text-slate-400 space-y-3">
            <p>
              {folderReservations.length === 0
                ? 'Aucune demande de réservation active pour ce dossier (0 réservation).'
                : 'Aucune réservation ne correspond au filtre sélectionné.'}
            </p>
            {folderReservations.length === 0 && (
              <button
                type="button"
                onClick={onOpenNewFolderForm}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
              >
                <span>Créer un nouveau dossier de voyage</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredReservations.map((res) => {
              const busy = busyReservationId === res.id || onlineCheckoutBusyId === res.id;
              const onRequestPrice = isPriceOnRequestSnapshot(res.pricingSnapshot);
              const stepIdx =
                res.status === 'pending_provider'
                  ? 1
                  : res.status === 'alternative_proposed'
                  ? 2
                  : res.status === 'accepted' || res.status === 'awaiting_payment'
                  ? res.paymentStatus === 'initiated' || res.paymentStatus === 'pending'
                    ? 4
                    : 3
                  : res.status === 'confirmed' || res.paymentStatus === 'succeeded'
                  ? 5
                  : 0;

              const nextActorLabel =
                res.status === 'pending_provider'
                  ? 'Rien à faire pour l’instant — notre équipe vérifie la disponibilité'
                  : res.status === 'alternative_proposed'
                  ? 'À vous de jouer : acceptez ou refusez la proposition ci-dessous'
                  : (res.status === 'accepted' || res.status === 'awaiting_payment') &&
                    res.paymentStatus === 'unpaid'
                  ? 'À vous de jouer : effectuez le paiement ci-dessous'
                  : res.paymentStatus === 'initiated' || res.paymentStatus === 'pending'
                  ? 'Paiement reçu en vérification par notre équipe'
                  : res.paymentStatus === 'succeeded'
                  ? 'Tout est prêt — votre reçu officiel est disponible'
                  : res.status === 'rejected'
                  ? 'Choisissez un autre établissement proposé ci-dessous'
                  : 'Terminée';

              const suggestedAlternatives =
                res.status === 'rejected'
                  ? catalogue
                      .filter(
                        (c) =>
                          c.cityId === res.cityId &&
                          c.category === res.category &&
                          c.id !== res.serviceId &&
                          c.dataOrigin !== 'demo_test' &&
                          (c.category !== 'transport' ||
                            !activeTransportProvider ||
                            c.providerId === activeTransportProvider.providerId)
                      )
                      .slice(0, 3)
                  : [];

              const isPayOnSiteCategory =
                res.category === 'restaurant' ||
                res.category === 'site' ||
                res.category === 'translation';
              const dueNow = isPayOnSiteCategory
                ? 0
                : res.payNowAmount !== undefined
                ? res.payNowAmount
                : res.providerPrice || res.totalAmount;
              const canPayReservation =
                !isPayOnSiteCategory &&
                (res.status === 'accepted' || res.status === 'awaiting_payment') &&
                res.paymentStatus === 'unpaid' &&
                dueNow > 0;
              const showOnlineFirst = Boolean(gatewayStatus?.configured && onStartOnlineReservationCheckout);
              const isManualOpen = showOnlineFirst ? Boolean(manualFallbackOpenByRes[res.id]) : true;

              return (
                <article
                  key={res.id}
                  className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      Réf. <span className="font-mono">{res.id.slice(0, 14)}</span> ·{' '}
                      {res.scheduledDate} à {res.scheduledTime} · {res.participants} pers. ·{' '}
                      <strong className="capitalize">{res.cityId}</strong>
                    </span>
                    {res.referralCode && (
                      <span className="font-mono text-xs text-teal-700 dark:text-teal-400">
                        Code partenaire : {res.referralCode}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {res.serviceTitle}
                      </h3>
                      {res.availabilityStatus === 'a_confirmer' && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200 border border-amber-300 dark:border-amber-800 text-[11px] font-semibold">
                          Disponibilité à confirmer
                        </span>
                      )}
                      {res.isUrgent && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-300 dark:border-rose-800 text-[11px] font-semibold">
                          Demande urgente (&lt; 72 h)
                        </span>
                      )}
                    </div>
                    {(() => {
                      const selLines = parseSelectedOffersJson(res.selectedOffersJson);
                      return (
                        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
                          {selLines.length > 0 && (
                            <p>
                              Offres demandées :{' '}
                              <strong>
                                {selLines
                                  .map((ln) =>
                                    typeof ln.acceptedQuantity === 'number' &&
                                    ln.acceptedQuantity !== ln.quantity
                                      ? `${ln.acceptedQuantity}/${ln.quantity}× ${ln.offerName}`
                                      : `${ln.quantity}× ${ln.offerName}`
                                  )
                                  .join(' · ')}
                              </strong>
                              {res.hasPriceToVerify ? ' · Estimation (prix à vérifier)' : ''}
                            </p>
                          )}
                          {res.checkOutDate && (
                            <p>
                              Nuits : arrivée <span className="font-mono">{res.scheduledDate}</span>{' '}
                              → départ <span className="font-mono">{res.checkOutDate}</span>
                            </p>
                          )}
                          {(res.pickupLocation || res.dropoffLocation) && (
                            <p>
                              Prise en charge : {res.pickupLocation || 'À préciser'} →{' '}
                              {res.dropoffLocation || 'À préciser'}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {res.isPartialAcceptance && (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-2 text-xs text-amber-950 dark:text-amber-200 tabular-nums">
                      <p className="font-semibold">
                        Disponibilité partielle confirmée :{' '}
                        <strong>
                          {res.acceptedUnitsTotal ?? 1} unité
                          {(res.acceptedUnitsTotal ?? 1) > 1 ? 's' : ''} disponible
                          {(res.acceptedUnitsTotal ?? 1) > 1 ? 's' : ''} sur{' '}
                          {res.requestedUnitsTotal ?? 1} demandée
                          {(res.requestedUnitsTotal ?? 1) > 1 ? 's' : ''}
                        </strong>
                        . Le total a été recalculé automatiquement à{' '}
                        <strong className="font-mono">
                          {formatMoney(res.totalAmount, res.currency)}
                        </strong>
                        .
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {res.status === 'alternative_proposed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusyReservationId(res.id);
                              try {
                                await onClientValidateReservation(res);
                              } finally {
                                setBusyReservationId(null);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                          >
                            Accepter les unités disponibles ({res.acceptedUnitsTotal ?? 1})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onFetchSmartAlternatives(res, false)}
                          className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#0B192C] text-white font-semibold"
                        >
                          Chercher un second établissement / véhicule complémentaire
                        </button>
                      </div>
                    </div>
                  )}

                  {stepIdx > 0 && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          '1. Demande',
                          '2. Disponibilité',
                          '3. Validation',
                          '4. Paiement',
                          '5. Confirmée',
                        ].map((lbl, idx) => {
                          const active = idx + 1 <= stepIdx;
                          return (
                            <div key={lbl} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  active
                                    ? 'bg-teal-600 dark:bg-teal-400'
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              />
                              <span className="block text-xs text-slate-500 truncate">{lbl}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                    <p>
                      Statut : <strong>{RESERVATION_STATUS_LABELS[res.status]}</strong>
                      {res.activationMode && (
                        <span className="text-slate-500">
                          {' '}
                          ·{' '}
                          {res.activationMode === 'level_c_instant'
                            ? 'Confirmation rapide'
                            : res.activationMode === 'level_b_validation'
                            ? 'Partenaire vérifié'
                            : 'Coordination AMARO'}
                        </span>
                      )}
                    </p>
                    <p>
                      Paiement : <strong>{PAYMENT_STATUS_LABELS[res.paymentStatus]}</strong>
                      {res.onlinePaymentRef && (
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          {' '}
                          · Réf. {res.onlinePaymentRef}
                        </span>
                      )}
                    </p>
                    <p>
                      Que faire maintenant :{' '}
                      <strong className="text-teal-800 dark:text-teal-300">
                        {nextActorLabel}
                      </strong>
                    </p>
                    <p className="font-mono tabular-nums pt-0.5">
                      {res.category === 'restaurant' ? (
                        <strong>
                          Réservé pour vous — Paiement sur place selon ce que vous consommez
                        </strong>
                      ) : res.category === 'site' || res.category === 'translation' ? (
                        <strong>
                          Réservé pour vous — À payer sur place :{' '}
                          {res.providerPrice > 0
                            ? formatMoney(res.providerPrice, res.currency)
                            : 'selon tarif convenu avec le prestataire'}
                        </strong>
                      ) : (onRequestPrice || res.hasPriceToVerify) && dueNow === 0 ? (
                        <strong>
                          Tarif à confirmer — montant exact confirmé après retour du prestataire
                        </strong>
                      ) : (
                        <>
                          À payer en ligne : <strong>{formatMoney(dueNow, res.currency)}</strong>
                          {res.hasPriceToVerify ? ' (tarif indicatif)' : ''} · {CLIENT_TAXES_AND_FEES_LABEL}
                        </>
                      )}
                    </p>
                  </div>

                  {res.alternativeProposal && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                      Proposition / message prestataire : {res.alternativeProposal}
                    </div>
                  )}

                  {/* Electronic Receipt Card */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    {res.paymentStatus === 'succeeded' ? (
                      <>
                        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                          <FileText className="w-4 h-4 shrink-0" />
                          <span>
                            Reçu électronique officiel AMARO disponible (paiement confirmé)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setVoucherModalRes(res)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-[#0B192C] bg-amber-300 hover:bg-amber-200 rounded-xl transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Pass QR</span>
                          </button>
                          <button
                            type="button"
                            disabled={loadingReceiptId === res.id}
                            onClick={() => void onOpenElectronicReceipt(res)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {loadingReceiptId === res.id
                                ? 'Vérification...'
                                : 'Afficher / Télécharger PDF'}
                            </span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Reçu électronique : délivré automatiquement après confirmation réelle du paiement.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Identity Verification Status */}
                  {(() => {
                    const idMeta = identityByReservation[res.id];
                    const categoryMayNeedId =
                      res.category === 'accommodation' || res.category === 'transport';
                    const idStatus = idMeta?.status || 'not_requested';
                    const statusUi = IDENTITY_STATUS_META[idStatus];
                    const isActionRequested =
                      idStatus === 'requested' || idStatus === 'renewal_required';

                    return (
                      <div className="p-3.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <span>Identité voyageur ·</span>
                            <span className={statusUi.badgeClass.split(' ').find((c) => c.startsWith('text-')) || 'text-slate-600'}>
                              {statusUi.label}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isActionRequested
                              ? 'Le prestataire demande un justificatif d’identité pour finaliser cette réservation.'
                              : categoryMayNeedId
                              ? res.providerOwnerId === 'manual_concierge'
                                ? 'Établissement du répertoire public : aucune transmission externe automatique.'
                                : 'Finalisation hébergement / transport : transmettez votre pièce uniquement si nécessaire, avec consentement explicite.'
                              : 'Aucune pièce d’identité requise pour cette prestation.'}
                          </p>
                        </div>

                        {!['cancelled', 'refunded', 'rejected'].includes(res.status) &&
                          (categoryMayNeedId || Boolean(idMeta)) && (
                            <button
                              type="button"
                              onClick={() => onOpenIdentityModal(res)}
                              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors ${
                                isActionRequested
                                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                  : 'bg-[#0B192C] hover:bg-slate-800 text-white'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>
                                {isActionRequested
                                  ? 'Fournir le justificatif'
                                  : idMeta &&
                                    idMeta.status !== 'not_requested' &&
                                    idMeta.status !== 'deleted_retention_policy'
                                  ? 'Gérer mon justificatif'
                                  : 'Justificatif d’identité'}
                              </span>
                            </button>
                          )}
                      </div>
                    );
                  })()}

                  {/* Same-city Alternatives on rejection */}
                  {res.status === 'rejected' && suggestedAlternatives.length > 0 && (
                    <div className="p-4 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-xl space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-300">
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>
                          Alternatives réelles disponibles dans la même localité ({res.cityId}) :
                        </span>
                      </div>
                      <div className="space-y-2">
                        {suggestedAlternatives.map((alt) => (
                          <div
                            key={alt.id}
                            className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <strong className="block text-slate-900 dark:text-slate-100">
                                {alt.title}
                              </strong>
                              <span className="text-slate-500">
                                {alt.priceKnown === false
                                  ? 'Tarif sur demande'
                                  : formatMoney(alt.priceAmount, alt.currency)}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusyReservationId(res.id);
                                try {
                                  await onRequestAlternativeItem(
                                    alt,
                                    res.scheduledDate,
                                    res.scheduledTime,
                                    res.participants
                                  );
                                } finally {
                                  setBusyReservationId(null);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-1.5 font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                            >
                              Demander cette alternative
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions & Payment Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {res.status === 'alternative_proposed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyReservationId(res.id);
                          try {
                            await onClientValidateReservation(res);
                          } finally {
                            setBusyReservationId(null);
                          }
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accepter l’alternative</span>
                      </button>
                    )}

                    {canPayReservation && (() => {
                      const waveNum = cleanClientSettingValue(countrySetting?.waveNumber);
                      const omNum = cleanClientSettingValue(countrySetting?.orangeMoneyNumber);
                      const mtnNum = cleanClientSettingValue(countrySetting?.mtnMoneyNumber);
                      const fallbackNum = cleanClientSettingValue(countrySetting?.amaroMobileMoneyNumber);
                      const holder = cleanClientSettingValue(countrySetting?.amaroMobileMoneyHolder);
                      const selectedMethod = resPayMethodByRes[res.id] || 'Wave';
                      const txRef = resTxRefByRes[res.id] || '';
                      const activeOperatorNumber =
                        selectedMethod === 'Wave'
                          ? waveNum || fallbackNum
                          : selectedMethod === 'Orange Money'
                          ? omNum || fallbackNum
                          : mtnNum || fallbackNum;

                      return (
                        <div className="w-full p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              Règlement sécurisé — Montant :{' '}
                              <span className="font-mono">{formatMoney(dueNow, res.currency)}</span>
                            </span>
                            {holder && (
                              <span className="text-slate-600 dark:text-slate-300">
                                Titulaire : <strong>{holder}</strong>
                              </span>
                            )}
                          </div>

                          {showOnlineFirst ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                              <div className="space-y-0.5">
                                <p className="font-bold text-emerald-800 dark:text-emerald-300">
                                  Paiement en ligne instantané ({gatewayStatus?.modeLabel})
                                </p>
                                <p className="text-slate-500">
                                  Confirmation automatique et émission immédiate du reçu électronique officiel.
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onStartOnlineReservationCheckout?.(res)}
                                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl"
                              >
                                <CreditCard className="w-4 h-4" />
                                <span>
                                  {onlineCheckoutBusyId === res.id
                                    ? 'Ouverture du paiement...'
                                    : 'Payer en ligne instantanément'}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <p className="text-slate-600 dark:text-slate-400">
                              1. Envoyez le montant via Wave, Orange Money ou MTN au numéro indiqué, puis 2. indiquez votre numéro, le montant payé et votre preuve de paiement (capture d’écran ou référence).
                            </p>
                          )}

                          {showOnlineFirst && (
                            <button
                              type="button"
                              onClick={() =>
                                setManualFallbackOpenByRes((prev) => ({
                                  ...prev,
                                  [res.id]: !prev[res.id],
                                }))
                              }
                              className="text-xs font-semibold underline text-slate-700 dark:text-slate-300"
                            >
                              {isManualOpen
                                ? 'Masquer le paiement par transfert Mobile Money'
                                : 'Ou payer par transfert Mobile Money'}
                            </button>
                          )}

                          {isManualOpen && (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                <div>
                                  <label className="block text-xs font-medium mb-1">
                                    Moyen de paiement
                                  </label>
                                  <select
                                    value={selectedMethod}
                                    onChange={(e) =>
                                      setResPayMethodByRes((prev) => ({
                                        ...prev,
                                        [res.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                  >
                                    <option value="Wave">Wave</option>
                                    <option value="Orange Money">Orange Money</option>
                                    <option value="MTN Mobile Money">MTN Mobile Money</option>
                                  </select>
                                </div>

                                <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-center">
                                  <span className="text-xs text-slate-500">
                                    Numéro {selectedMethod} AMARO
                                  </span>
                                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                                    {activeOperatorNumber || 'Communiqué par votre conseiller AMARO'}
                                  </strong>
                                </div>

                                <div>
                                  <label className="block text-xs font-medium mb-1">
                                    Votre numéro *
                                  </label>
                                  <input
                                    type="tel"
                                    value={resPhoneByRes[res.id] || ''}
                                    onChange={(e) =>
                                      setResPhoneByRes((prev) => ({
                                        ...prev,
                                        [res.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="+225 07 01 02 03 04"
                                    className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                                  />
                                </div>

                                <div>
                                  <label className="block text-xs font-medium mb-1">
                                    Montant payé (FCFA) *
                                  </label>
                                  <NumericField
                                    min={dueNow}
                                    step={500}
                                    value={resAmountByRes[res.id] ?? dueNow}
                                    onValueChange={(v) =>
                                      setResAmountByRes((prev) => ({
                                        ...prev,
                                        [res.id]: v,
                                      }))
                                    }
                                    className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                <div>
                                  <label className="block text-[11px] font-medium mb-1">
                                    Capture d’écran du paiement (option A)
                                  </label>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      try {
                                        const dataUrl = await compressReceiptImageToDataUrl(file);
                                        setResProofImgByRes((prev) => ({
                                          ...prev,
                                          [res.id]: dataUrl,
                                        }));
                                      } catch (err: any) {
                                        onNotify?.(err?.message || 'Image invalide.');
                                      }
                                    }}
                                    className="w-full text-xs file:mr-2 file:px-2.5 file:py-1.5 file:rounded-lg file:border-0 file:bg-teal-700 file:text-white file:font-semibold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium mb-1">
                                    Ou référence de paiement (option B)
                                  </label>
                                  <input
                                    type="text"
                                    value={txRef}
                                    onChange={(e) =>
                                      setResTxRefByRes((prev) => ({
                                        ...prev,
                                        [res.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Ex : WAVE-CI-849201"
                                    className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={
                                  busy ||
                                  (txRef.trim().length < 3 && !resProofImgByRes[res.id])
                                }
                                onClick={async () => {
                                  setBusyReservationId(res.id);
                                  try {
                                    const finalRef =
                                      txRef.trim() ||
                                      `WAVE-IMG-${Date.now().toString(36).toUpperCase()}`;
                                    await onClientInitiatePayment(res, {
                                      paymentMethod: selectedMethod,
                                      transactionRef: finalRef,
                                      payerPhone: (resPhoneByRes[res.id] || '').trim() || undefined,
                                      paidAmountXof: resAmountByRes[res.id] ?? dueNow,
                                      proofImageDataUrl: resProofImgByRes[res.id] || undefined,
                                    });
                                  } finally {
                                    setBusyReservationId(null);
                                  }
                                }}
                                className="min-h-[44px] px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-xl"
                              >
                                Valider
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {(res.paymentStatus === 'initiated' || res.paymentStatus === 'pending') && (
                      <div className="w-full p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                          <span>Paiement en attente de validation</span>
                        </p>
                        <p>
                          Règlement déclaré ({res.paymentMethodDeclared || 'Mobile Money'})
                          {res.clientTxRef ? (
                            <>
                              {' '}
                              · Référence : <strong className="font-mono">{res.clientTxRef}</strong>
                            </>
                          ) : null}
                          . L’administrateur AMARO valide votre paiement dès vérification.
                        </p>
                      </div>
                    )}

                    {!['cancelled', 'refunded', 'confirmed', 'rejected'].includes(res.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyReservationId(res.id);
                          try {
                            await onClientCancelReservation(res);
                          } finally {
                            setBusyReservationId(null);
                          }
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Annuler</span>
                      </button>
                    )}

                    {onClientUpdateReservationOffers &&
                      res.status === 'pending_provider' &&
                      res.paymentStatus !== 'succeeded' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingOffersResId === res.id) {
                              setEditingOffersResId(null);
                              return;
                            }
                            const svc = catalogue.find((c) => c.id === res.serviceId);
                            const resolved = svc ? resolveServiceOffers(svc, providerOffers) : [];
                            const existingLines = parseSelectedOffersJson(res.selectedOffersJson);
                            const nextQty: Record<string, number> = {};
                            if (existingLines.length > 0) {
                              for (const ln of existingLines) {
                                nextQty[ln.offerId] = ln.quantity;
                              }
                            } else if (resolved[0]) {
                              nextQty[resolved[0].id] = 1;
                            }
                            setEditOfferQuantities(nextQty);
                            setEditOfferParticipants(res.participants || 2);
                            setEditOfferCheckOutDate(res.checkOutDate || '');
                            setEditingOffersResId(res.id);
                            setEditingModReqResId(null);
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>
                            {editingOffersResId === res.id
                              ? 'Fermer l’édition'
                              : 'Modifier offres / quantités'}
                          </span>
                        </button>
                      )}

                    {(() => {
                      const isTransportDirectEdit =
                        res.category === 'transport' &&
                        res.status === 'pending_provider' &&
                        res.coordinationStatus !== 'confirmed' &&
                        res.paymentStatus !== 'succeeded';
                      const isTransportConfirmedPostRequest =
                        res.category === 'transport' &&
                        !isTransportDirectEdit &&
                        !['cancelled', 'refunded', 'rejected'].includes(res.status) &&
                        res.paymentStatus !== 'succeeded';
                      const canShowModifyAction =
                        (isTransportDirectEdit &&
                          Boolean(
                            onClientUpdateTransportDetails || onRequestReservationModification
                          )) ||
                        (isTransportConfirmedPostRequest &&
                          Boolean(onRequestReservationModification)) ||
                        (res.category !== 'transport' &&
                          Boolean(onRequestReservationModification) &&
                          !['confirmed', 'cancelled', 'refunded', 'rejected'].includes(
                            res.status
                          ) &&
                          res.paymentStatus !== 'succeeded');
                      if (!canShowModifyAction) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingModReqResId === res.id) {
                              setEditingModReqResId(null);
                              return;
                            }
                            setEditingOffersResId(null);
                            setEditingModReqResId(res.id);
                            setModReqDate(res.scheduledDate);
                            setModReqCheckOutDate(
                              res.checkOutDate || addDaysIso(res.scheduledDate, 1)
                            );
                            const initialSlots = buildAvailableSlotsForRes(res, res.scheduledDate);
                            const keepCurrentTime = initialSlots.some(
                              (s) => s.startTime === res.scheduledTime
                            );
                            setModReqTime(
                              res.category === 'accommodation'
                                ? res.scheduledTime || '14:00'
                                : keepCurrentTime
                                ? res.scheduledTime
                                : initialSlots[0]?.startTime || ''
                            );
                            setModReqPickup(res.pickupLocation || '');
                            setModReqDropoff(res.dropoffLocation || '');
                            setModReqRoomsCount(
                              Math.max(1, parseSelectedOffersJson(res.selectedOffersJson)[0]?.quantity || 1)
                            );
                            setModReqAltServiceId('');
                            setModReqReason('');
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B192C] dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>
                            {editingModReqResId === res.id
                              ? 'Fermer la modification'
                              : isTransportDirectEdit
                              ? 'Modifier date / heure / trajet'
                              : isTransportConfirmedPostRequest ||
                                res.status === 'accepted' ||
                                res.status === 'awaiting_payment'
                              ? 'Demander une modification'
                              : 'Modifier dates / trajet / prestataire'}
                          </span>
                        </button>
                      );
                    })()}

                    {onRequestInterpreterChange &&
                      res.category === 'translation' &&
                      !['cancelled', 'refunded', 'rejected'].includes(res.status) &&
                      activeFolderStatus !== 'completed' && (
                        <button
                          type="button"
                          onClick={() =>
                            setInterpreterChangeResId((cur) =>
                              cur === res.id ? null : res.id
                            )
                          }
                          className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Demander un changement d’interprète</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => void onFetchSmartAlternatives(res, false)}
                      className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 rounded-xl"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Voir jusqu’à 3 alternatives</span>
                    </button>
                  </div>

                  {interpreterChangeResId === res.id && onRequestInterpreterChange && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setInterpreterChangeBusyId(res.id);
                        try {
                          const resp = await onRequestInterpreterChange(
                            res,
                            (interpreterChangeReasonByRes[res.id] || '').trim() ||
                              'Changement d’interprète demandé par le client.'
                          );
                          setInterpreterChangeFeedbackByRes((prev) => ({
                            ...prev,
                            [res.id]: {
                              ok: resp.ok,
                              message:
                                resp.message ||
                                (resp.ok
                                  ? 'Demande de changement transmise à la conciergerie AMARO.'
                                  : 'Impossible d’envoyer la demande.'),
                              whatsappUrl: resp.whatsappUrl,
                            },
                          }));
                          if (resp.ok) {
                            setInterpreterChangeResId(null);
                          }
                        } finally {
                          setInterpreterChangeBusyId(null);
                        }
                      }}
                      className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs"
                    >
                      <label className="block font-semibold text-slate-800 dark:text-slate-200">
                        Précisez votre souhait de changement d’interprète
                      </label>
                      <textarea
                        rows={2}
                        value={interpreterChangeReasonByRes[res.id] || ''}
                        onChange={(e) =>
                          setInterpreterChangeReasonByRes((prev) => ({
                            ...prev,
                            [res.id]: e.target.value,
                          }))
                        }
                        placeholder="Ex : besoin d’un profil disponible plus tôt ou spécialisé..."
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={interpreterChangeBusyId === res.id}
                          className="min-h-[44px] px-4 py-2 font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl disabled:opacity-50"
                        >
                          {interpreterChangeBusyId === res.id
                            ? 'Envoi en cours...'
                            : 'Envoyer la demande à AMARO'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInterpreterChangeResId(null)}
                          className="min-h-[44px] px-3 py-2 text-slate-600 dark:text-slate-300"
                        >
                          Fermer
                        </button>
                      </div>
                    </form>
                  )}

                  {interpreterChangeFeedbackByRes[res.id] && (
                    <div
                      role="status"
                      className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                        interpreterChangeFeedbackByRes[res.id].ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <p className="font-semibold">
                        {interpreterChangeFeedbackByRes[res.id].message}
                      </p>
                      {toSafeExternalUrl(interpreterChangeFeedbackByRes[res.id].whatsappUrl) && (
                        <a
                          href={toSafeExternalUrl(interpreterChangeFeedbackByRes[res.id].whatsappUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                        >
                          Contacter AMARO sur WhatsApp
                        </a>
                      )}
                    </div>
                  )}

                  {editingModReqResId === res.id &&
                    (onClientUpdateTransportDetails || onRequestReservationModification) &&
                    (() => {
                      const availableSlotsForMod =
                        res.category === 'accommodation'
                          ? []
                          : buildAvailableSlotsForRes(res, modReqDate || res.scheduledDate);
                      const alternativeCandidates = catalogue.filter(
                        (c) =>
                          c.category === res.category &&
                          (c.countryCode || 'CI') === 'CI' &&
                          c.status === 'published' &&
                          c.id !== res.serviceId
                      );
                      const isTransportDirectEdit =
                        res.category === 'transport' &&
                        res.status === 'pending_provider' &&
                        res.coordinationStatus !== 'confirmed' &&
                        res.paymentStatus !== 'succeeded';
                      const isDirectTransportSave =
                        isTransportDirectEdit &&
                        Boolean(onClientUpdateTransportDetails) &&
                        !modReqAltServiceId;
                      const isAcceptedStatus =
                        res.coordinationStatus === 'confirmed' ||
                        res.status === 'accepted' ||
                        res.status === 'awaiting_payment' ||
                        res.status === 'confirmed';
                      const canSubmitModReq =
                        modReqBusyId !== res.id &&
                        Boolean(modReqDate) &&
                        (res.category === 'accommodation'
                          ? Boolean(modReqCheckOutDate && modReqCheckOutDate > modReqDate)
                          : availableSlotsForMod.some((s) => s.startTime === modReqTime));

                      return (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!canSubmitModReq) return;
                            setModReqBusyId(res.id);
                            try {
                              if (isDirectTransportSave && onClientUpdateTransportDetails) {
                                const directResp = await onClientUpdateTransportDetails(res.id, {
                                  scheduledDate: modReqDate,
                                  scheduledTime: modReqTime,
                                  pickupLocation: modReqPickup.trim(),
                                  dropoffLocation: modReqDropoff.trim(),
                                });
                                setModReqFeedbackByRes((prev) => ({
                                  ...prev,
                                  [res.id]: {
                                    ok: directResp.ok,
                                    message: directResp.ok
                                      ? 'Date, horaire et trajet du transport mis à jour.'
                                      : directResp.error ||
                                        'Impossible de mettre à jour ce transport.',
                                  },
                                }));
                                if (directResp.ok) {
                                  setEditingModReqResId(null);
                                }
                                return;
                              }
                              if (!onRequestReservationModification) return;
                              const chosenAlt = alternativeCandidates.find(
                                (c) => c.id === modReqAltServiceId
                              );
                              const resp = await onRequestReservationModification({
                                reservationId: res.id,
                                requestedDate: modReqDate,
                                ...(res.category === 'accommodation'
                                  ? {
                                      requestedCheckOutDate: modReqCheckOutDate,
                                      requestedRoomsCount: modReqRoomsCount,
                                    }
                                  : {
                                      requestedTime: modReqTime,
                                    }),
                                ...(res.category === 'transport'
                                  ? {
                                      requestedPickupLocation: modReqPickup.trim(),
                                      requestedDropoffLocation: modReqDropoff.trim(),
                                    }
                                  : {}),
                                ...(chosenAlt
                                  ? {
                                      requestedAlternativeServiceId: chosenAlt.id,
                                      requestedAlternativeServiceTitle: chosenAlt.title,
                                    }
                                  : {}),
                                reason: modReqReason.trim(),
                              });
                              setModReqFeedbackByRes((prev) => ({
                                ...prev,
                                [res.id]: {
                                  ok: resp.ok,
                                  message:
                                    resp.message ||
                                    (resp.ok
                                      ? 'Demande de modification transmise.'
                                      : 'Impossible d’enregistrer la demande.'),
                                  whatsappUrl: resp.whatsappUrl,
                                },
                              }));
                              if (resp.ok) {
                                setEditingModReqResId(null);
                              }
                            } finally {
                              setModReqBusyId(null);
                            }
                          }}
                          className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {isDirectTransportSave
                                ? 'Modifier la date, l’heure et le trajet de votre transport'
                                : isAcceptedStatus
                                ? 'Demande de modification (réservation déjà confirmée ou acceptée)'
                                : 'Demander une modification avant confirmation & paiement'}
                            </p>
                            {isDirectTransportSave ? (
                              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                Tant que l’équipe AMARO n’a pas confirmé ce transport, vous pouvez modifier directement la date, l’heure et le trajet sans impact sur votre tarif.
                              </p>
                            ) : (
                              isAcceptedStatus && (
                                <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
                                  Cette réservation a déjà été confirmée ou acceptée : elle ne sera pas modifiée directement. Cette demande est transmise à AMARO pour validation sans modifier votre paiement actuel.
                                </p>
                              )
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {res.category === 'accommodation'
                                  ? 'Nouvelle date d’arrivée'
                                  : 'Nouvelle date'}
                              </label>
                              <input
                                type="date"
                                min={activeFolderStartDate || getTodayIso()}
                                max={activeFolderEndDate || undefined}
                                value={modReqDate}
                                onChange={(e) => {
                                  const nextD = e.target.value;
                                  setModReqDate(nextD);
                                  if (res.category === 'accommodation') {
                                    if (!modReqCheckOutDate || modReqCheckOutDate <= nextD) {
                                      setModReqCheckOutDate(addDaysIso(nextD, 1));
                                    }
                                  } else {
                                    const nextSlots = buildAvailableSlotsForRes(res, nextD);
                                    setModReqTime(nextSlots[0]?.startTime || '');
                                  }
                                }}
                                required
                                className="w-full min-h-[44px] px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            {res.category === 'accommodation' ? (
                              <div>
                                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  Nouvelle date de départ
                                </label>
                                <input
                                  type="date"
                                  min={modReqDate ? addDaysIso(modReqDate, 1) : getTodayIso()}
                                  value={modReqCheckOutDate}
                                  onChange={(e) => setModReqCheckOutDate(e.target.value)}
                                  required
                                  className="w-full min-h-[44px] px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                />
                              </div>
                            ) : (
                              <div>
                                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  Nouvel horaire ({availableSlotsForMod.length} disponible
                                  {availableSlotsForMod.length > 1 ? 's' : ''})
                                </label>
                                {availableSlotsForMod.length > 0 ? (
                                  <select
                                    value={modReqTime}
                                    onChange={(e) => setModReqTime(e.target.value)}
                                    required
                                    className="w-full min-h-[44px] px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                  >
                                    {availableSlotsForMod.map((slot) => (
                                      <option key={slot.startTime} value={slot.startTime}>
                                        {slot.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <p className="text-rose-700 dark:text-rose-300 font-semibold py-2">
                                    Aucun créneau libre à cette date.
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {res.category === 'transport' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  Lieu de prise en charge
                                </label>
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={modReqPickup}
                                  onChange={(e) => setModReqPickup(e.target.value)}
                                  placeholder="Ex : Aéroport FHB Abidjan"
                                  className="w-full min-h-[44px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                />
                              </div>
                              <div>
                                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  Lieu de dépose / destination
                                </label>
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={modReqDropoff}
                                  onChange={(e) => setModReqDropoff(e.target.value)}
                                  placeholder="Ex : Cocody / Grand-Bassam"
                                  className="w-full min-h-[44px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                />
                              </div>
                            </div>
                          )}

                          {res.category === 'accommodation' && (
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Nombre de chambres souhaité
                              </label>
                              <NumericField
                                min={1}
                                max={10}
                                value={modReqRoomsCount}
                                onValueChange={(v) => setModReqRoomsCount(v)}
                                className="w-32 min-h-[44px] px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                          )}

                          {(res.category === 'transport' || res.category === 'accommodation') &&
                            alternativeCandidates.length > 0 && (
                              <div>
                                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  {res.category === 'transport'
                                    ? 'Changer de véhicule ou de prestataire (optionnel)'
                                    : 'Changer d’établissement (optionnel)'}
                                </label>
                                <select
                                  value={modReqAltServiceId}
                                  onChange={(e) => setModReqAltServiceId(e.target.value)}
                                  className="w-full min-h-[44px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                >
                                  <option value="">
                                    Conserver l’actuel : {res.serviceTitle}
                                  </option>
                                  {alternativeCandidates.map((cand) => (
                                    <option key={cand.id} value={cand.id}>
                                      {cand.title} ({cand.cityId})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                          {!isDirectTransportSave && (
                            <div>
                              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Précision pour le prestataire / AMARO
                              </label>
                              <textarea
                                rows={2}
                                maxLength={400}
                                value={modReqReason}
                                onChange={(e) => setModReqReason(e.target.value)}
                                placeholder="Ex : vol avancé d’une heure, demande de chambre communicante..."
                                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                              />
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="submit"
                              disabled={!canSubmitModReq}
                              className="min-h-[44px] px-4 py-2 font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl disabled:opacity-45"
                            >
                              {modReqBusyId === res.id
                                ? 'Enregistrement...'
                                : isDirectTransportSave
                                ? 'Enregistrer la modification'
                                : 'Envoyer la demande de modification'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingModReqResId(null)}
                              className="min-h-[44px] px-3 py-2 text-slate-600 dark:text-slate-300"
                            >
                              Fermer
                            </button>
                          </div>
                        </form>
                      );
                    })()}

                  {modReqFeedbackByRes[res.id] && (
                    <div
                      role="status"
                      className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                        modReqFeedbackByRes[res.id].ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <p className="font-semibold">{modReqFeedbackByRes[res.id].message}</p>
                      {toSafeExternalUrl(modReqFeedbackByRes[res.id].whatsappUrl) && (
                        <a
                          href={toSafeExternalUrl(modReqFeedbackByRes[res.id].whatsappUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                        >
                          Confirmer sur WhatsApp AMARO
                        </a>
                      )}
                    </div>
                  )}

                  {editingOffersResId === res.id &&
                    onClientUpdateReservationOffers &&
                    (() => {
                      const svc = catalogue.find((c) => c.id === res.serviceId);
                      const availOffers = svc ? resolveServiceOffers(svc, providerOffers) : [];
                      const payloadOffers = Object.entries(editOfferQuantities)
                        .filter(([, q]) => q > 0)
                        .map(([offerId, quantity]) => ({ offerId, quantity }));

                      return (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (payloadOffers.length === 0) return;
                            setSavingOfferEdit(true);
                            try {
                              await onClientUpdateReservationOffers(res.id, {
                                participants: editOfferParticipants,
                                checkOutDate: editOfferCheckOutDate || undefined,
                                pickupLocation: res.pickupLocation,
                                dropoffLocation: res.dropoffLocation,
                                selectedOffers: payloadOffers,
                              });
                              setEditingOffersResId(null);
                            } finally {
                              setSavingOfferEdit(false);
                            }
                          }}
                          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            Ajuster les offres et quantités demandées (tant que la demande n’est pas confirmée)
                          </p>
                          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                            {availOffers.map((off) => {
                              const q = editOfferQuantities[off.id] || 0;
                              return (
                                <div
                                  key={off.id}
                                  className="p-2.5 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <strong className="block text-slate-900 dark:text-slate-100">
                                      {off.name}
                                    </strong>
                                    <span className="text-xs text-slate-500 tabular-nums">
                                      {off.priceState === 'price_on_request' || off.priceAmount <= 0
                                        ? OFFER_PRICE_STATE_LABELS.price_on_request
                                        : `${off.priceAmount.toLocaleString('fr-FR')} ${
                                            off.originalCurrency === 'XOF'
                                              ? 'FCFA'
                                              : off.originalCurrency
                                          } · ${off.priceUnit}`}
                                    </span>
                                  </div>
                                  <div className="inline-flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 rounded-lg p-0.5">
                                    <button
                                      type="button"
                                      disabled={q === 0}
                                      onClick={() =>
                                        setEditOfferQuantities((prev) => {
                                          const next = Math.max(0, (prev[off.id] || 0) - 1);
                                          const copy = { ...prev };
                                          if (next === 0) delete copy[off.id];
                                          else copy[off.id] = next;
                                          return copy;
                                        })
                                      }
                                      className="min-h-[44px] min-w-[28px] inline-flex items-center justify-center disabled:opacity-35"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="w-5 text-center font-mono tabular-nums font-bold">
                                      {q}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditOfferQuantities((prev) => ({
                                          ...prev,
                                          [off.id]: Math.min(20, (prev[off.id] || 0) + 1),
                                        }))
                                      }
                                      className="min-h-[44px] min-w-[28px] inline-flex items-center justify-center"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">
                                Nombre de voyageurs
                              </label>
                              <NumericField
                                min={1}
                                max={50}
                                value={editOfferParticipants}
                                onValueChange={(v) => setEditOfferParticipants(v)}
                                className="w-full min-h-[44px] px-2.5 py-1 font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                            {res.category === 'accommodation' && (
                              <div>
                                <label className="block text-xs font-medium mb-1">
                                  Date de départ
                                </label>
                                <input
                                  type="date"
                                  value={editOfferCheckOutDate}
                                  onChange={(e) => setEditOfferCheckOutDate(e.target.value)}
                                  className="w-full min-h-[44px] px-2.5 py-1 font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={savingOfferEdit || payloadOffers.length === 0}
                              className="min-h-[44px] px-4 py-1.5 font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 disabled:opacity-45 rounded-lg"
                            >
                              {savingOfferEdit
                                ? 'Mise à jour...'
                                : 'Enregistrer et recalculer'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOffersResId(null)}
                              className="min-h-[44px] px-3 py-1.5 text-slate-500"
                            >
                              Annuler
                            </button>
                          </div>
                        </form>
                      );
                    })()}

                  {(res.status === 'confirmed' || res.paymentStatus === 'succeeded') && (() => {
                    const todayIso = new Date().toISOString().slice(0, 10);
                    const isStayCompleted =
                      activeFolderStatus === 'completed' ||
                      (Boolean(activeFolderEndDate) && activeFolderEndDate! < todayIso) ||
                      res.scheduledDate < todayIso;
                    const existingReview = travelerReviews.find((rv) => rv.reservationId === res.id);
                    const canLeaveVerifiedReview =
                      res.status === 'confirmed' && res.paymentStatus === 'succeeded' && isStayCompleted;

                    return (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {existingReview ? (
                          <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-slate-950 border border-emerald-200/70 dark:border-slate-800 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-bold flex items-center gap-1 text-emerald-900 dark:text-emerald-300">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                Séjour vérifié · {existingReview.rating}/5
                              </p>
                              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                                {existingReview.moderationStatus === 'approved'
                                  ? 'Publié'
                                  : existingReview.moderationStatus === 'rejected'
                                  ? 'Non retenu'
                                  : 'En attente de modération'}
                              </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300">« {existingReview.comment} »</p>
                            {existingReview.providerReply && (
                              <div className="mt-2 pl-2.5 border-l-2 border-amber-500 text-slate-700 dark:text-slate-300">
                                <p className="font-semibold text-amber-800 dark:text-amber-300">
                                  Réponse {existingReview.providerReplyAuthorName || 'du prestataire'} :
                                </p>
                                <p>{existingReview.providerReply}</p>
                              </div>
                            )}
                          </div>
                        ) : !canLeaveVerifiedReview ? (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                            <p className="font-bold flex items-center gap-1 text-slate-800 dark:text-slate-200">
                              <Lock className="w-3.5 h-3.5 text-slate-500" />
                              Avis « Séjour vérifié » après le séjour
                            </p>
                            <p className="text-slate-600 dark:text-slate-400">
                              Vous pourrez déposer votre avis vérifié dès que votre séjour confirmé et payé sera terminé (après le {activeFolderEndDate || res.scheduledDate}).
                            </p>
                          </div>
                        ) : onSubmitTravelerReview ? (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 space-y-2">
                            <p className="font-bold flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-500" />
                              Avis voyageur (Séjour vérifié)
                            </p>
                            <div className="flex gap-2">
                              <select
                                value={reviewRatingByRes[res.id] || 5}
                                onChange={(e) =>
                                  setReviewRatingByRes((p) => ({
                                    ...p,
                                    [res.id]: Number(e.target.value),
                                  }))
                                }
                                className="min-h-[44px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              >
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    {n}/5
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={reviewTextByRes[res.id] || ''}
                                onChange={(e) =>
                                  setReviewTextByRes((p) => ({
                                    ...p,
                                    [res.id]: e.target.value,
                                  }))
                                }
                                placeholder="Votre retour honnête..."
                                className="flex-1 min-h-[44px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                const txt = (reviewTextByRes[res.id] || '').trim();
                                if (!txt) return;
                                await onSubmitTravelerReview({
                                  reservation: res,
                                  rating: reviewRatingByRes[res.id] || 5,
                                  comment: txt,
                                });
                                setReviewTextByRes((p) => ({ ...p, [res.id]: '' }));
                              }}
                              className="min-h-[44px] px-3 py-1 rounded bg-[#0B192C] text-white font-semibold"
                            >
                              Soumettre mon avis vérifié
                            </button>
                          </div>
                        ) : null}

                      {onSendProviderThankYou && res.providerOwnerId !== 'manual_concierge' && (
                        <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-slate-950 space-y-2">
                          <p className="font-bold flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-rose-600" />
                            Remerciement privé au prestataire (non public)
                          </p>
                          <input
                            type="text"
                            value={thankYouTextByRes[res.id] || ''}
                            onChange={(e) =>
                              setThankYouTextByRes((p) => ({
                                ...p,
                                [res.id]: e.target.value,
                              }))
                            }
                            placeholder="Un mot personnel pour l’équipe..."
                            className="w-full min-h-[44px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const msg = (thankYouTextByRes[res.id] || '').trim();
                              if (!msg) return;
                              await onSendProviderThankYou({
                                reservation: res,
                                message: msg,
                              });
                              setThankYouTextByRes((p) => ({ ...p, [res.id]: '' }));
                            }}
                            className="min-h-[44px] px-3 py-1 rounded bg-amber-600 text-white font-semibold"
                          >
                            Envoyer en privé
                          </button>
                        </div>
                      )}
                    </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Notifications & Channel Controls */}
      <section id="journey-notifications-section" className="lg:col-span-5 space-y-3">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Mes notifications ({notifications.filter((n) => !n.read).length} non lues)
              </h2>
            </div>

            {onMarkAllNotificationsRead && notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={() => void onMarkAllNotificationsRead()}
                className="min-h-[44px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 underline"
              >
                Tout marquer lu
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setNotifFilter('all')}
              className={`min-h-[44px] px-3 py-1 rounded-lg font-semibold ${
                notifFilter === 'all'
                  ? 'bg-[#0B192C] text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Toutes ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setNotifFilter('unread')}
              className={`min-h-[44px] px-3 py-1 rounded-lg font-semibold ${
                notifFilter === 'unread'
                  ? 'bg-[#0B192C] text-white dark:bg-teal-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Non lues ({notifications.filter((n) => !n.read).length})
            </button>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Vos canaux d’alerte automatique
              </p>
              <button
                type="button"
                onClick={() => void onRefreshChannelDispatches()}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 underline"
              >
                {loadingChannelDispatches ? 'Actualisation...' : 'Actualiser'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-1">
                <span className="font-semibold text-slate-800 dark:text-slate-200">In-App</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Actif</span>
              </div>

              {(
                [
                  { key: 'email', label: 'E-mail', enabled: userSavedPrefs?.notifyEmail !== false },
                  { key: 'sms', label: 'SMS', enabled: userSavedPrefs?.notifySms !== false },
                  { key: 'whatsapp', label: 'WhatsApp', enabled: userSavedPrefs?.notifyWhatsapp !== false },
                ] as const
              ).map((ch) => {
                const srvConfigured = Boolean(serverChannelDiag[ch.key]?.configured);
                return (
                  <button
                    key={ch.key}
                    type="button"
                    disabled={!onToggleNotificationChannel || togglingChannel === ch.key}
                    onClick={async () => {
                      if (!onToggleNotificationChannel) return;
                      setTogglingChannel(ch.key);
                      try {
                        await onToggleNotificationChannel(ch.key);
                      } finally {
                        setTogglingChannel(null);
                      }
                    }}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border flex items-center justify-between gap-1 text-left transition-colors ${
                      ch.enabled
                        ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        : 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-75'
                    }`}
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {ch.label}
                    </span>
                    <span
                      className={`font-semibold ${
                        !ch.enabled
                          ? 'text-slate-500'
                          : srvConfigured
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {togglingChannel === ch.key
                        ? '...'
                        : !ch.enabled
                        ? 'Coupé'
                        : srvConfigured
                        ? 'Activé'
                        : 'Prêt'}
                    </span>
                  </button>
                );
              })}
            </div>
            {onToggleMuteNonEssential && (
              <button
                type="button"
                disabled={togglingChannel === 'mute'}
                onClick={async () => {
                  setTogglingChannel('mute');
                  try {
                    await onToggleMuteNonEssential();
                  } finally {
                    setTogglingChannel(null);
                  }
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                  userSavedPrefs?.muteNonEssentialNotifications
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {userSavedPrefs?.muteNonEssentialNotifications ? (
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Alertes non essentielles (rappels de confort)</span>
                </span>
                <span className="font-semibold shrink-0">
                  {togglingChannel === 'mute'
                    ? '...'
                    : userSavedPrefs?.muteNonEssentialNotifications
                    ? 'Mode calme actif'
                    : 'Actives'}
                </span>
              </button>
            )}
            {userSavedPrefs?.muteNonEssentialNotifications && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Mode calme actif : seules les alertes critiques de réservation et paiement sont envoyées.
              </p>
            )}
          </div>

          {notifications.filter((n) => (notifFilter === 'unread' ? !n.read : true)).length === 0 ? (
            <p className="text-xs text-slate-500 py-2">Aucune notification dans cette vue.</p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {notifications
                .filter((n) => (notifFilter === 'unread' ? !n.read : true))
                .slice(0, 20)
                .map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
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

          {recentChannelDispatches.some((d) => d.channel !== 'in_app') && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Suivi des envois externes récents
              </p>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {recentChannelDispatches
                  .filter((d) => d.channel !== 'in_app')
                  .slice(0, 8)
                  .map((d) => (
                    <div
                      key={d.id}
                      className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-bold uppercase text-slate-700 dark:text-slate-300">
                          [{d.channel}]
                        </span>{' '}
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {d.summary || d.title}
                        </span>
                      </div>
                      <span
                        className={`font-mono shrink-0 ${
                          d.status === 'sent'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : d.status === 'failed'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {d.status === 'sent'
                          ? 'Envoyé'
                          : d.status === 'failed'
                          ? 'Échec'
                          : d.status === 'created'
                          ? 'Suspendu'
                          : 'Non configuré'}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <TravelerVoucherModal
        reservation={voucherModalRes}
        onClose={() => setVoucherModalRes(null)}
      />
    </div>
  );
}

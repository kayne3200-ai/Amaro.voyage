import type { CurrencyCode, EmergencyNumberEntry, JourneyFolderDoc, JourneyItemDoc, ReservationDoc } from '../types/amaro';

export interface OfflineTravelStepSnapshot {
  id: string;
  date: string;
  startTime: string;
  serviceTitle: string;
  cityId: string;
  category: string;
  stage: string;
  notes?: string;
}

export interface OfflineReservationSnapshot {
  id: string;
  serviceTitle: string;
  cityId: string;
  scheduledDate: string;
  scheduledTime: string;
  participants: number;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  currency: CurrencyCode;
  clientTxRef?: string;
  onlinePaymentRef?: string;
  cancellationRule?: string;
}

export interface OfflineTravelSnapshot {
  version: 1;
  uid: string;
  savedAtIso: string;
  countryCode: string;
  countryName: string;
  emergencyNumbers: Array<{
    serviceFr: string;
    serviceEn?: string;
    number: string;
    zoneFr?: string;
  }>;
  activeFolderSummary: {
    id: string;
    title: string;
    primaryCityId: string;
    startDate: string;
    endDate: string;
    travelersCount: number;
    status: string;
    dossierFeeStatus?: string;
    dossierReceiptNumber?: string;
    preferencesNotes?: string;
  } | null;
  steps: OfflineTravelStepSnapshot[];
  confirmedReservations: OfflineReservationSnapshot[];
}

const STORAGE_PREFIX = 'amaro_offline_vault_v1_';

export function getOfflineVaultStorageKey(uid: string): string {
  const safeUid = String(uid || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `${STORAGE_PREFIX}${safeUid}`;
}

export function buildOfflineTravelSnapshot(params: {
  uid: string;
  countryCode: string;
  countryName: string;
  emergencyNumbers: EmergencyNumberEntry[];
  activeFolder: JourneyFolderDoc | null;
  folderItems: JourneyItemDoc[];
  folderReservations: ReservationDoc[];
  resolveServiceTitle: (serviceId: string) => string;
}): OfflineTravelSnapshot {
  return {
    version: 1,
    uid: params.uid,
    savedAtIso: new Date().toISOString(),
    countryCode: params.countryCode,
    countryName: params.countryName,
    emergencyNumbers: (params.emergencyNumbers || []).slice(0, 12).map((em) => ({
      serviceFr: em.serviceFr || em.labelFr || 'Urgence',
      serviceEn: em.serviceEn,
      number: em.number,
      zoneFr: em.zoneFr,
    })),
    activeFolderSummary: params.activeFolder
      ? {
          id: params.activeFolder.id,
          title: params.activeFolder.title,
          primaryCityId: params.activeFolder.primaryCityId,
          startDate: params.activeFolder.startDate,
          endDate: params.activeFolder.endDate,
          travelersCount: params.activeFolder.travelersCount,
          status: params.activeFolder.status,
          dossierFeeStatus: params.activeFolder.dossierFeeStatus,
          dossierReceiptNumber: params.activeFolder.dossierReceiptNumber,
          preferencesNotes: params.activeFolder.preferencesNotes,
        }
      : null,
    steps: (params.folderItems || []).slice(0, 80).map((item) => ({
      id: item.id,
      date: item.date,
      startTime: item.startTime,
      serviceTitle: params.resolveServiceTitle(item.serviceId),
      cityId: item.cityId,
      category: item.category,
      stage: item.stage,
      notes: item.notes,
    })),
    confirmedReservations: (params.folderReservations || [])
      .filter((r) => {
        const st = String(r.status || '');
        return st !== 'cancelled' && st !== 'expired' && st !== 'rejected';
      })
      .slice(0, 40)
      .map((r) => ({
        id: r.id,
        serviceTitle: params.resolveServiceTitle(r.serviceId),
        cityId: r.cityId,
        scheduledDate: r.scheduledDate,
        scheduledTime: r.scheduledTime,
        participants: r.participants,
        status: r.status,
        paymentStatus: r.paymentStatus,
        totalAmount: r.totalAmount,
        currency: r.currency,
        clientTxRef: r.clientTxRef,
        onlinePaymentRef: r.onlinePaymentRef,
        cancellationRule: r.cancellationRule,
      })),
  };
}

export function saveOfflineTravelSnapshot(uid: string, snapshot: OfflineTravelSnapshot): boolean {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(getOfflineVaultStorageKey(uid), JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadOfflineTravelSnapshot(uid?: string | null): OfflineTravelSnapshot | null {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getOfflineVaultStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineTravelSnapshot;
    if (!parsed || parsed.version !== 1 || parsed.uid !== uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearOfflineTravelSnapshot(uid?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (uid) {
      window.localStorage.removeItem(getOfflineVaultStorageKey(uid));
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage limits
  }
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  CloudUpload,
  Copy,
  Database,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Filter,
  FolderKanban,
  GitBranch,
  Globe,
  HeartHandshake,
  HelpCircle,
  Info,
  Link2,
  Lock,
  Moon,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  CatalogueItem,
  CommunityPostDoc,
  CulturalStoryDoc,
  CurrencyCode,
  DataOriginType,
  IdentityVerificationDoc,
  JourneyFolderDoc,
  LocaleCode,
  NotificationDispatchDoc,
  PartnerActivationLevel,
  PartnerCommissionStatus,
  PartnerProfileDoc,
  PartnerReferralDoc,
  PhotoIndicatorType,
  PilotPartnerDoc,
  PilotStockDoc,
  PlatformContentDoc,
  ProviderOfferDoc,
  ProviderProfileDoc,
  ProviderThankYouDoc,
  ReservationDispatchChannel,
  ReservationDoc,
  ServiceCategory,
  SystemSettingDoc,
  TravelerReviewDoc,
  UserSavedPreferencesDoc,
  VerificationLevel,
} from '../../types/amaro';
import { FIREBASE_CLOUD_META } from '../../lib/firebase';
import { authorizedFetch } from '../../lib/apiClient';
import {
  ADMIN_CIRCUIT_A_FEE_LABEL,
  ADMIN_CIRCUIT_B_COMMISSION_LABEL,
  calculateCircuitAFee,
  CLIENT_TAXES_AND_FEES_LABEL,
  parseSelectedOffersJson,
  PROVIDER_COMMISSION_LABEL,
  simulateCircuitAFees,
  DEFAULT_CIRCUIT_A_FEE_CONFIG,
  type CircuitAFeeConfig,
} from '../../lib/offerEngine';
import {
  ALL_PUBLIC_DIRECTORIES,
  COUNTRIES_REGISTRY,
  EDITORIAL_IMAGES,
  VALIDATION_MATRIX,
} from '../../data/amaroRegistry';
import {
  AdminCatalogueModal,
  type AdminCatalogueModalMode,
  type AdminCatalogueUpsertInput,
} from './AdminCatalogueModal';
import {
  cleanClientSettingValue,
  CONVENTION_EXPECTED_CLAUSES_REMINDER,
  DEFAULT_PLATFORM_CONTENT,
  isConfiguredSettingValue,
  OWNER_PLACEHOLDER,
} from '../../data/amaroGovernanceDefaults';
import {
  UN_COUNTRIES_REGISTRY,
  getEffectiveCountryState,
  type UNCountryMeta,
  type UNCountryState,
} from '../../data/unCountries';
import {
  CENTRAL_EMERGENCY_REGISTRY,
  getEmergencyNumbersForCountry,
} from '../../data/emergencyRegistry';
import { TRANSLATIONS } from '../../i18n/translations';
import { AdminCensusTab } from './AdminCensusTab';
import { AmaroPartnersView, type PartnerRegistrationInput } from './AmaroPartnersView';
import { PilotConventioningView } from './PilotConventioningView';
import {
  IDENTITY_STATUS_META,
  IdentityVerificationModal,
} from './IdentityVerificationModal';
import { NumericField } from './NumericField';

interface UserPublicData {
  uid: string;
  displayName: string;
  accountType: 'traveler' | 'provider';
  preferredLocale: LocaleCode;
  preferredCurrency: CurrencyCode;
}

interface UserPrivateData {
  uid: string;
  email: string;
  phone: string;
  emergencyContact: string;
}

interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  summary: string;
}

interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  isPrivate: boolean;
  defaultBranch: string;
  cloneUrl: string;
  htmlUrl: string;
}

interface WorkspacesAdminViewProps {
  locale: LocaleCode;
  isDark: boolean;
  onToggleTheme: () => void;
  isSignedIn: boolean;
  currentUserEmail: string | null;
  isAdmin: boolean;
  onRequireSignIn: () => void;
  firestoreProbe: { reachable: boolean; checkedAt: string; error?: string } | null;
  onRecheckFirestore: () => Promise<void>;
  // User profile & RGPD PII
  userPublic: UserPublicData | null;
  userPrivate: UserPrivateData | null;
  onSaveUserProfile: (
    pub: Omit<UserPublicData, 'uid'>,
    priv: Omit<UserPrivateData, 'uid'>
  ) => Promise<void>;
  userSavedPrefs?: UserSavedPreferencesDoc | null;
  onSaveUserPreferences?: (
    prefs: Omit<UserSavedPreferencesDoc, 'userId' | 'updatedAtIso'>
  ) => Promise<void>;
  onSignOutAfterDelete?: () => Promise<void>;
  onOpenPromoteServices?: () => void;
  onOpenLegalDoc?: (slug: string) => void;
  // Provider reference (for profile role badge & shortcut to PromoteServicesView)
  myProvider: ProviderProfileDoc | null;
  // Partners / Affiliate Program
  myPartner: PartnerProfileDoc | null;
  myReferrals: PartnerReferralDoc[];
  allPartners: PartnerProfileDoc[];
  allReferrals: PartnerReferralDoc[];
  onRegisterPartner: (payload: PartnerRegistrationInput) => Promise<void>;
  onAdminUpdatePartnerStatus: (
    partnerId: string,
    status: 'active' | 'suspended' | 'pending',
    customCommissionRate: number
  ) => Promise<void>;
  onAdminUpdateReferral: (
    referral: PartnerReferralDoc,
    nextStatus: PartnerCommissionStatus,
    clientPaid: boolean,
    providerSettled: boolean
  ) => Promise<void>;
  onAdminMarkReferralPaid?: (referralId: string) => Promise<void>;
  userReferralBinding?: {
    referredByCode?: string | null;
    referredPartnerId?: string | null;
  } | null;
  allCommunityPosts?: CommunityPostDoc[];
  onAdminModerateCommunityPost?: (
    postId: string,
    decision: 'approved' | 'rejected'
  ) => Promise<void>;
  // Admin workspace & Catalogue Management
  countrySetting: SystemSettingDoc | null;
  allCatalogueServices: CatalogueItem[];
  allProviders: ProviderProfileDoc[];
  adminProviderPrivateMap?: Record<
    string,
    {
      payoutChannel?: string;
      payoutNumber?: string;
      contactPhone?: string;
      contactEmail?: string;
      registrationRef?: string;
    }
  >;
  allReservations: ReservationDoc[];
  allFolders?: JourneyFolderDoc[];
  allStories: CulturalStoryDoc[];
  auditLogs: AuditLogEntry[];
  onAdminUpsertCatalogueService: (
    payload: AdminCatalogueUpsertInput
  ) => Promise<boolean | void>;
  onAdminDeleteCatalogueService?: (serviceId: string) => Promise<boolean | void>;
  onAdminBatchCatalogueAction?: (
    serviceIds: string[],
    action: 'hide' | 'show' | 'mark_verified' | 'mark_to_confirm'
  ) => Promise<boolean | void>;
  onAdminPreviewCountry?: (countryCode: string) => void;
  onAdminVerifyProvider: (
    providerId: string,
    status: 'verified' | 'rejected'
  ) => Promise<void>;
  onAdminReviewProvider?: (params: {
    providerId: string;
    action: 'accept' | 'reject' | 'request_clarification' | 'set_trust';
    reason?: string;
    note?: string;
    trustedPartner?: boolean;
  }) => Promise<void>;
  onAdminLinkProviderToDirectoryListing?: (
    provider: ProviderProfileDoc,
    directoryServiceId: string
  ) => Promise<void>;
  onAdminModerateStory: (
    storyId: string,
    status: 'approved' | 'rejected'
  ) => Promise<void>;
  onAdminSaveExtendedSettings: (patch: Partial<SystemSettingDoc>) => Promise<void>;
  effectiveCountryStates?: Record<string, UNCountryState>;
  onCountryStatesUpdated?: (states: Record<string, UNCountryState>) => void;
  platformContents?: Record<string, PlatformContentDoc>;
  onAdminSavePlatformContent?: (
    doc: Omit<PlatformContentDoc, 'updatedBy' | 'updatedAtIso'>
  ) => Promise<void>;
  allReviews?: TravelerReviewDoc[];
  onAdminModerateReview?: (
    reviewId: string,
    status: 'approved' | 'rejected'
  ) => Promise<void>;
  allThankYous?: ProviderThankYouDoc[];
  onAdminUpdateThankYou?: (
    thankYouId: string,
    status: 'transmitted_to_provider' | 'archived'
  ) => Promise<void>;
  adminsList?: Array<{ id: string; email?: string; role?: string }>;
  onAdminAddAdminUid?: (uid: string, email: string) => Promise<void>;
  onAdminRemoveAdminUid?: (uid: string) => Promise<void>;
  adminIdentityByRes?: Record<string, IdentityVerificationDoc>;
  pilotPartners?: PilotPartnerDoc[];
  pilotStocks?: PilotStockDoc[];
  providerOffers?: ProviderOfferDoc[];
  onRefreshOffers?: () => void;
  onSavePilotPartner?: (
    draft: Omit<PilotPartnerDoc, 'id' | 'updatedBy' | 'updatedAtIso'> & { id?: string }
  ) => Promise<void>;
  onDeletePilotPartner?: (pilotId: string) => Promise<void>;
  onSyncPilotOfferActivation?: (params: {
    pilot: PilotPartnerDoc;
    activationLevel: PartnerActivationLevel;
    priceAmount: number;
    currency: CurrencyCode;
    capacity: number;
    cancellationPolicy: string;
  }) => Promise<void>;
  onSavePilotStock?: (
    draft: Omit<PilotStockDoc, 'id' | 'updatedBy' | 'updatedAtIso'> & { id?: string }
  ) => Promise<void>;
  onDeletePilotStock?: (stockId: string) => Promise<void>;
  onDispatchReservationAction: (params: {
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
  }) => Promise<void>;
  onNotify: (message: string) => void;
}

type SubWorkspace =
  | 'github'
  | 'partners'
  | 'profile'
  | 'pilots'
  | 'census'
  | 'admin'
  | 'matrix'
  | 'money_flow'
  | 'countries_photos';

const CATEGORIES: ServiceCategory[] = [
  'accommodation',
  'transport',
  'restaurant',
  'site',
  'translation',
  'shopping',
  'wellness',
];

const GITHUB_SESSION_STORAGE_KEY = 'amaro_github_session_id';

function downloadJsonBlob(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function WorkspacesAdminView({
  locale,
  isDark,
  onToggleTheme,
  isSignedIn,
  currentUserEmail,
  isAdmin,
  onRequireSignIn,
  firestoreProbe,
  onRecheckFirestore,
  userPublic,
  userPrivate,
  onSaveUserProfile,
  userSavedPrefs,
  onSaveUserPreferences,
  onSignOutAfterDelete,
  onOpenPromoteServices,
  onOpenLegalDoc,
  myProvider,
  myPartner,
  myReferrals,
  allPartners,
  allReferrals,
  onRegisterPartner,
  onAdminUpdatePartnerStatus,
  onAdminUpdateReferral,
  onAdminMarkReferralPaid,
  userReferralBinding = null,
  allCommunityPosts = [],
  onAdminModerateCommunityPost,
  countrySetting,
  allCatalogueServices,
  allProviders,
  adminProviderPrivateMap = {},
  allReservations,
  allFolders = [],
  allStories,
  auditLogs,
  onAdminUpsertCatalogueService,
  onAdminDeleteCatalogueService,
  onAdminBatchCatalogueAction,
  onAdminPreviewCountry,
  onAdminVerifyProvider,
  onAdminReviewProvider,
  onAdminLinkProviderToDirectoryListing,
  onAdminModerateStory,
  onAdminSaveExtendedSettings,
  effectiveCountryStates,
  onCountryStatesUpdated,
  platformContents = {},
  onAdminSavePlatformContent,
  allReviews = [],
  onAdminModerateReview,
  allThankYous = [],
  onAdminUpdateThankYou,
  adminsList = [],
  onAdminAddAdminUid,
  onAdminRemoveAdminUid,
  adminIdentityByRes = {},
  pilotPartners = [],
  pilotStocks = [],
  providerOffers = [],
  onRefreshOffers,
  onSavePilotPartner,
  onDeletePilotPartner,
  onSyncPilotOfferActivation,
  onSavePilotStock,
  onDeletePilotStock,
  onDispatchReservationAction,
  onNotify,
}: WorkspacesAdminViewProps) {
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fr;
  const [subTab, setSubTab] = useState<SubWorkspace>('profile');
  const [adminPartialUnitsByRes, setAdminPartialUnitsByRes] = useState<
    Record<string, number>
  >({});
  const [confirmedPriceByRes, setConfirmedPriceByRes] = useState<
    Record<string, number>
  >({});
  const [identityModalContext, setIdentityModalContext] = useState<{
    reservation: ReservationDoc;
    role: 'admin';
  } | null>(null);
  const [rejectReasonByProvider, setRejectReasonByProvider] = useState<Record<string, string>>({});
  const [clarifyNoteByProvider, setClarifyNoteByProvider] = useState<Record<string, string>>({});
  const [activeDecisionForm, setActiveDecisionForm] = useState<Record<string, 'reject' | 'clarify' | null>>({});
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (
      !isAdmin &&
      (subTab === 'admin' ||
        subTab === 'github' ||
        subTab === 'pilots' ||
        subTab === 'census' ||
        subTab === 'money_flow' ||
        subTab === 'countries_photos')
    ) {
      setSubTab('profile');
    }
  }, [isAdmin, subTab]);

  // 1. User Profile & RGPD Preferences State
  const [displayName, setDisplayName] = useState<string>('');
  const [accountType, setAccountType] = useState<'traveler' | 'provider'>('traveler');
  const [prefLocale, setPrefLocale] = useState<LocaleCode>('fr');
  const [prefCurrency, setPrefCurrency] = useState<CurrencyCode>('XOF');
  const [phone, setPhone] = useState<string>('');
  const [emergencyContact, setEmergencyContact] = useState<string>('');
  const [savingUser, setSavingUser] = useState<boolean>(false);

  const [prefsConsent, setPrefsConsent] = useState<boolean>(false);
  const [prefStanding, setPrefStanding] = useState<string>('equilibre');
  const [prefPace, setPrefPace] = useState<string>('respiration');
  const [prefDietary, setPrefDietary] = useState<string>('');
  const [prefMuteNonEssential, setPrefMuteNonEssential] = useState<boolean>(false);
  const [prefNotifyEmail, setPrefNotifyEmail] = useState<boolean>(true);
  const [prefNotifySms, setPrefNotifySms] = useState<boolean>(true);
  const [prefNotifyWhatsapp, setPrefNotifyWhatsapp] = useState<boolean>(true);
  const [savingPrefs, setSavingPrefs] = useState<boolean>(false);

  const [exportingPersonal, setExportingPersonal] = useState<boolean>(false);
  const [confirmAccountDelete, setConfirmAccountDelete] = useState<boolean>(false);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);
  const [deleteSummaryMessage, setDeleteSummaryMessage] = useState<string>('');

  useEffect(() => {
    if (userPublic) {
      setDisplayName(userPublic.displayName);
      setAccountType(myProvider ? userPublic.accountType : 'traveler');
      setPrefLocale(userPublic.preferredLocale);
      setPrefCurrency(userPublic.preferredCurrency);
    }
    if (userPrivate) {
      setPhone(userPrivate.phone);
      setEmergencyContact(userPrivate.emergencyContact);
    }
  }, [userPublic, userPrivate, myProvider]);

  useEffect(() => {
    if (userSavedPrefs) {
      setPrefsConsent(userSavedPrefs.consentEnabled);
      setPrefStanding(userSavedPrefs.preferredStanding || 'equilibre');
      setPrefPace(userSavedPrefs.travelPace || 'respiration');
      setPrefDietary(userSavedPrefs.dietaryNotes || '');
      setPrefMuteNonEssential(Boolean(userSavedPrefs.muteNonEssentialNotifications));
      setPrefNotifyEmail(userSavedPrefs.notifyEmail !== false);
      setPrefNotifySms(userSavedPrefs.notifySms !== false);
      setPrefNotifyWhatsapp(userSavedPrefs.notifyWhatsapp !== false);
    }
  }, [userSavedPrefs]);

  const [noShowConfirmReservationId, setNoShowConfirmReservationId] = useState<string | null>(null);
  const [submittingNoShow, setSubmittingNoShow] = useState<boolean>(false);

  // 2. Admin Settings & Extended Governance State
  const [, setCommPct] = useState<number>(countrySetting?.commissionPercent ?? 10);
  const [partnerMarginPct, setPartnerMarginPct] = useState<number>(
    countrySetting?.partnerMarginPercent ?? 10
  );
  const [directoryMarginPct, setDirectoryMarginPct] = useState<number>(
    countrySetting?.directoryMarginPercent ?? 6
  );
  const [flatFee, setFlatFee] = useState<number>(countrySetting?.serviceFeeFlat ?? 500);
  const [taxPct, setTaxPct] = useState<number>(countrySetting?.taxPercent ?? 0);
  const [dossierFeeXof, setDossierFeeXof] = useState<number>(
    countrySetting?.dossierFeeXof ?? 20000
  );
  const [providerRespHours, setProviderRespHours] = useState<number>(
    countrySetting?.providerResponseHours ?? 24
  );
  const [minAdvanceHours, setMinAdvanceHours] = useState<number>(
    countrySetting?.minAdvanceHours ?? 72
  );
  const [dossierFeeDeadlineHours, setDossierFeeDeadlineHours] = useState<number>(
    countrySetting?.dossierFeeDeadlineHours ?? 48
  );
  const [maxVisitsChange, setMaxVisitsChange] = useState<number>(
    countrySetting?.maxVisitsCityChangeDay ?? 1
  );
  const [maxVisitsSame, setMaxVisitsSame] = useState<number>(
    countrySetting?.maxVisitsSameCityDay ?? 2
  );
  const [localContribPct, setLocalContribPct] = useState<number>(
    countrySetting?.localContributionPercent ?? 0
  );
  const [localContribLabel, setLocalContribLabel] = useState<string>(
    cleanClientSettingValue(countrySetting?.localContributionLabel)
  );
  const [momoNumber, setMomoNumber] = useState<string>(
    cleanClientSettingValue(countrySetting?.amaroMobileMoneyNumber)
  );
  const [momoHolder, setMomoHolder] = useState<string>(
    cleanClientSettingValue(countrySetting?.amaroMobileMoneyHolder)
  );
  const [waSupport, setWaSupport] = useState<string>(
    cleanClientSettingValue(countrySetting?.amaroWhatsappNumber)
  );
  const [retentionDuration, setRetentionDuration] = useState<string>(
    cleanClientSettingValue(countrySetting?.financialRetentionDuration) || '5 ans'
  );
  const [legalCompanyName, setLegalCompanyName] = useState<string>(
    cleanClientSettingValue(countrySetting?.legalCompanyName)
  );
  const [legalRccm, setLegalRccm] = useState<string>(
    cleanClientSettingValue(countrySetting?.legalRccm)
  );
  const [legalIfu, setLegalIfu] = useState<string>(
    cleanClientSettingValue(countrySetting?.legalIfu)
  );
  const [legalAddress, setLegalAddress] = useState<string>(
    cleanClientSettingValue(countrySetting?.legalAddress)
  );
  const [legalContact, setLegalContact] = useState<string>(
    cleanClientSettingValue(countrySetting?.legalContact)
  );
  const [waveNumber, setWaveNumber] = useState<string>(
    cleanClientSettingValue(countrySetting?.waveNumber)
  );
  const [orangeMoneyNumber, setOrangeMoneyNumber] = useState<string>(
    cleanClientSettingValue(countrySetting?.orangeMoneyNumber)
  );
  const [mtnMoneyNumber, setMtnMoneyNumber] = useState<string>(
    cleanClientSettingValue(countrySetting?.mtnMoneyNumber)
  );
  const [vaultKeyConfirmed, setVaultKeyConfirmed] = useState<boolean>(
    Boolean(countrySetting?.vaultKeyConfirmedByOwner)
  );
  const [includeDemo, setIncludeDemo] = useState<boolean>(
    Boolean(countrySetting?.includeDemoData)
  );
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  // C2: Paramètres des frais de service Circuit A & TVA
  const [amaroFeePercent, setAmaroFeePercent] = useState<number>(
    countrySetting?.amaroFeePercent ?? Math.round(DEFAULT_CIRCUIT_A_FEE_CONFIG.percentRate * 100)
  );
  const [amaroFeeFixed, setAmaroFeeFixed] = useState<number>(
    countrySetting?.amaroFeeFixed ?? DEFAULT_CIRCUIT_A_FEE_CONFIG.fixedAmount
  );
  const [amaroFeeCap, setAmaroFeeCap] = useState<number>(
    countrySetting?.amaroFeeCap ?? DEFAULT_CIRCUIT_A_FEE_CONFIG.capAmount
  );
  const [amaroFeeRounding, setAmaroFeeRounding] = useState<number>(
    countrySetting?.amaroFeeRounding ?? DEFAULT_CIRCUIT_A_FEE_CONFIG.roundingStep
  );
  const [tvaActive, setTvaActive] = useState<boolean>(
    Boolean(countrySetting?.tvaActive)
  );
  const [tvaRate, setTvaRate] = useState<number>(
    countrySetting?.tvaRate ?? 0
  );

  // C5: Interrupteur 193 États membres de l'ONU
  const [countryStates, setCountryStates] = useState<Record<string, UNCountryState>>({});
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('CI');
  const [countrySearchQuery, setCountrySearchQuery] = useState<string>('');
  const [countryStatusFilter, setCountryStatusFilter] = useState<'all' | UNCountryState>('all');

  // C1: Gestion des 11 photographies et indicateurs
  const [photoOverrides, setPhotoOverrides] = useState<
    Record<string, { indicator?: PhotoIndicatorType; sourceAndLicense?: string }>
  >({});
  const [savingCountriesPhotos, setSavingCountriesPhotos] = useState<boolean>(false);

  useEffect(() => {
    const mergedStates = {
      ...(effectiveCountryStates || {}),
      ...(countrySetting?.countryOperationalStates || {}),
    };
    if (Object.keys(mergedStates).length > 0) {
      setCountryStates(mergedStates);
    }
    if (countrySetting?.photoRegistryOverrides) {
      setPhotoOverrides(countrySetting.photoRegistryOverrides);
    }
    if (countrySetting?.amaroFeePercent !== undefined) setAmaroFeePercent(countrySetting.amaroFeePercent);
    if (countrySetting?.amaroFeeFixed !== undefined) setAmaroFeeFixed(countrySetting.amaroFeeFixed);
    if (countrySetting?.amaroFeeCap !== undefined) setAmaroFeeCap(countrySetting.amaroFeeCap);
    if (countrySetting?.amaroFeeRounding !== undefined) setAmaroFeeRounding(countrySetting.amaroFeeRounding);
    if (countrySetting?.tvaActive !== undefined) setTvaActive(countrySetting.tvaActive);
    if (countrySetting?.tvaRate !== undefined) setTvaRate(countrySetting.tvaRate);
  }, [countrySetting, effectiveCountryStates]);

  // Admin Catalogue Editor State
  const [admCountryCode, setAdmCountryCode] = useState<string>('CI');
  const [admSrvId, setAdmSrvId] = useState<string>('');
  const [admProvId, setAdmProvId] = useState<string>('dir-admin-ci');
  const [admTitle, setAdmTitle] = useState<string>('');
  const [admCategory, setAdmCategory] = useState<ServiceCategory>('accommodation');
  const [admCity, setAdmCity] = useState<string>('abidjan');
  const [admAddress, setAdmAddress] = useState<string>('');
  const [admDesc, setAdmDesc] = useState<string>('');
  const [admPrice, setAdmPrice] = useState<number>(0);
  const [admPriceKnown, setAdmPriceKnown] = useState<boolean>(false);
  const [admDuration, setAdmDuration] = useState<number>(720);
  const [admCapacity, setAdmCapacity] = useState<number>(4);
  const [admOrigin, setAdmOrigin] = useState<DataOriginType>('public_directory');
  const [admVerif, setAdmVerif] = useState<VerificationLevel>('verified');
  const [admStatus, setAdmStatus] = useState<'published' | 'draft' | 'archived'>('published');
  const [admImgKey, setAdmImgKey] = useState<string>('photo_a_ajouter');
  const [admCustomPhotoUrl, setAdmCustomPhotoUrl] = useState<string>('');
  const [admPhotoVerified, setAdmPhotoVerified] = useState<boolean>(false);
  const [admPhotoSource, setAdmPhotoSource] = useState<string>('');
  const [admSourceUrl, setAdmSourceUrl] = useState<string>('');
  const [admSourceName, setAdmSourceName] = useState<string>('');
  const [admVerifiedAt, setAdmVerifiedAt] = useState<string>('');
  const [admSacred, setAdmSacred] = useState<boolean>(false);
  const [admSacredNotice, setAdmSacredNotice] = useState<string>('');
  const [admRespHours, setAdmRespHours] = useState<number>(24);
  const [savingAdminSrv, setSavingAdminSrv] = useState<boolean>(false);
  const [togglingCountryCode, setTogglingCountryCode] = useState<string | null>(null);

  // Admin Catalogue Governance Table state
  const [tableCountryCode, setTableCountryCode] = useState<string>('CI');
  const [tableCityFilter, setTableCityFilter] = useState<string>('all');
  const [tableStatusFilter, setTableStatusFilter] = useState<
    'all' | 'to_verify' | 'no_photo' | 'no_price' | 'hidden'
  >('all');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState<boolean>(false);
  const [tableModalState, setTableModalState] = useState<{
    isOpen: boolean;
    mode: AdminCatalogueModalMode;
    item: CatalogueItem | null;
    cityId?: string;
  }>({ isOpen: false, mode: 'edit', item: null });
  const [tableDeleteConfirmItem, setTableDeleteConfirmItem] =
    useState<CatalogueItem | null>(null);

  const mergedAllServices = useMemo(() => {
    const byId = new Map<string, CatalogueItem>();
    for (const b of ALL_PUBLIC_DIRECTORIES) {
      byId.set(b.id, b);
    }
    for (const s of allCatalogueServices) {
      const staticMatch = byId.get(s.id);
      byId.set(s.id, {
        ...(staticMatch || {}),
        ...s,
        siteEditorial: staticMatch?.siteEditorial,
      });
    }
    return Array.from(byId.values());
  }, [allCatalogueServices]);

  const admCountryCities = useMemo(() => {
    const found = COUNTRIES_REGISTRY.find((c) => c.code === admCountryCode);
    return found?.cities || COUNTRIES_REGISTRY.find((c) => c.code === 'CI')?.cities || [];
  }, [admCountryCode]);

  const tableCountryDef = useMemo(() => {
    return (
      COUNTRIES_REGISTRY.find((c) => c.code === tableCountryCode) ||
      COUNTRIES_REGISTRY.find((c) => c.code === 'CI') ||
      COUNTRIES_REGISTRY[0]
    );
  }, [tableCountryCode]);

  const tableCountryServices = useMemo(() => {
    return mergedAllServices.filter(
      (s) => (s.countryCode || 'CI').toUpperCase() === tableCountryCode
    );
  }, [mergedAllServices, tableCountryCode]);

  const tableCityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of tableCountryServices) {
      const cid = s.cityId || 'autre';
      counts[cid] = (counts[cid] || 0) + 1;
    }
    return counts;
  }, [tableCountryServices]);

  const tableFilteredServices = useMemo(() => {
    return tableCountryServices.filter((s) => {
      if (tableCityFilter !== 'all' && s.cityId !== tableCityFilter) return false;
      if (tableStatusFilter === 'to_verify') {
        if (s.verificationStatus === 'verified') return false;
      } else if (tableStatusFilter === 'no_photo') {
        if (Boolean(s.customPhotoUrl?.trim())) return false;
      } else if (tableStatusFilter === 'no_price') {
        if (s.priceKnown !== false && Number(s.priceAmount || 0) > 0) return false;
      } else if (tableStatusFilter === 'hidden') {
        if (s.status === 'published') return false;
      }
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        const hit =
          s.title.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.cityId || '').toLowerCase().includes(q) ||
          (s.address || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tableCountryServices, tableCityFilter, tableStatusFilter, tableSearch]);

  // Admin Operational Tools State (Notifications, Deadlines, Dossier Fee, Governance, Multi-Admin, Content)
  const [notifChannels, setNotifChannels] = useState<
    Record<string, { configured: boolean; status: string; providerMode?: string }>
  >({});
  const [notifIssues, setNotifIssues] = useState<NotificationDispatchDoc[]>([]);
  const [recentNotifDispatches, setRecentNotifDispatches] = useState<NotificationDispatchDoc[]>([]);
  const [loadingNotifIssues, setLoadingNotifIssues] = useState<boolean>(false);
  const [retryingDispatchId, setRetryingDispatchId] = useState<string | null>(null);
  const [testNotifChannel, setTestNotifChannel] = useState<'email' | 'sms' | 'whatsapp'>('email');
  const [testNotifDest, setTestNotifDest] = useState<string>('');
  const [testingNotif, setTestingNotif] = useState<boolean>(false);
  const [testNotifResult, setTestNotifResult] = useState<string>('');
  const [evaluatingDeadlines, setEvaluatingDeadlines] = useState<boolean>(false);
  const [deadlineSummary, setDeadlineSummary] = useState<string>('');
  const [feeRejectReasonByFolder, setFeeRejectReasonByFolder] = useState<Record<string, string>>(
    {}
  );
  const [verifyingFeeFolderId, setVerifyingFeeFolderId] = useState<string | null>(null);
  const [govTargetUid, setGovTargetUid] = useState<string>('');
  const [govReason, setGovReason] = useState<string>('');
  const [govBusy, setGovBusy] = useState<boolean>(false);
  const [newAdminUid, setNewAdminUid] = useState<string>('');
  const [newAdminEmail, setNewAdminEmail] = useState<string>('');
  const [linkDirectoryIdByProvider, setLinkDirectoryIdByProvider] = useState<
    Record<string, string>
  >({});
  const [exportingOperational, setExportingOperational] = useState<boolean>(false);
  const [adminPole, setAdminPole] = useState<
    'urgent' | 'finance' | 'catalogue' | 'comms' | 'governance' | 'all'
  >('urgent');
  const [gatewayDiag, setGatewayDiag] = useState<{
    configured: boolean;
    provider: string;
    webhookSecretConfigured: boolean;
    supportedProviders: string[];
    manualFallbackActive: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isAdmin || subTab !== 'admin') return;
    let active = true;
    authorizedFetch('/api/amaro/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setGatewayDiag({
          configured: Boolean(data.configured),
          provider: String(data.provider || ''),
          webhookSecretConfigured: Boolean(data.webhookSecretConfigured),
          supportedProviders: Array.isArray(data.supportedProviders)
            ? data.supportedProviders
            : [],
          manualFallbackActive: Boolean(data.manualFallbackActive ?? !data.configured),
        });
      })
      .catch(() => {
        // Non-blocking diagnostic check
      });
    return () => {
      active = false;
    };
  }, [isAdmin, subTab]);

  // Editable Platform Content State (excludes legacy combined duplicate 'transparence_garanties')
  const contentSlugs = Object.keys(DEFAULT_PLATFORM_CONTENT).filter(
    (slug) => slug !== 'transparence_garanties'
  );
  const [selectedContentSlug, setSelectedContentSlug] = useState<string>(
    contentSlugs[0] || 'cgv'
  );
  const activeContentDefault =
    DEFAULT_PLATFORM_CONTENT[selectedContentSlug] || DEFAULT_PLATFORM_CONTENT.cgv;
  const activeContentStored = platformContents[selectedContentSlug];
  const [contentTitle, setContentTitle] = useState<string>(activeContentDefault?.title || '');
  const [contentVersion, setContentVersion] = useState<string>(
    activeContentDefault?.version || '1.0'
  );
  const [contentBody, setContentBody] = useState<string>(activeContentDefault?.body || '');
  const [contentOwnerValidated, setContentOwnerValidated] = useState<boolean>(false);
  const [savingContent, setSavingContent] = useState<boolean>(false);

  useEffect(() => {
    const def = DEFAULT_PLATFORM_CONTENT[selectedContentSlug];
    const stored = platformContents[selectedContentSlug];
    setContentTitle(stored?.title || def?.title || selectedContentSlug);
    setContentVersion(stored?.version || def?.version || '1.0');
    setContentBody(stored?.body || def?.body || '');
    setContentOwnerValidated(Boolean(stored?.ownerValidated));
  }, [selectedContentSlug, platformContents]);

  useEffect(() => {
    if (countrySetting) {
      setCommPct(countrySetting.commissionPercent);
      setPartnerMarginPct(
        countrySetting.partnerMarginPercent ?? countrySetting.commissionPercent ?? 10
      );
      setDirectoryMarginPct(countrySetting.directoryMarginPercent ?? 5);
      setFlatFee(countrySetting.serviceFeeFlat);
      setTaxPct(countrySetting.taxPercent);
      setDossierFeeXof(countrySetting.dossierFeeXof ?? 20000);
      setProviderRespHours(countrySetting.providerResponseHours ?? 24);
      setMinAdvanceHours(countrySetting.minAdvanceHours ?? 72);
      setDossierFeeDeadlineHours(countrySetting.dossierFeeDeadlineHours ?? 48);
      setMaxVisitsChange(countrySetting.maxVisitsCityChangeDay ?? 1);
      setMaxVisitsSame(countrySetting.maxVisitsSameCityDay ?? 2);
      setLocalContribPct(countrySetting.localContributionPercent ?? 0);
      setLocalContribLabel(cleanClientSettingValue(countrySetting.localContributionLabel));
      setMomoNumber(cleanClientSettingValue(countrySetting.amaroMobileMoneyNumber));
      setMomoHolder(cleanClientSettingValue(countrySetting.amaroMobileMoneyHolder));
      setWaSupport(cleanClientSettingValue(countrySetting.amaroWhatsappNumber));
      setRetentionDuration(
        cleanClientSettingValue(countrySetting.financialRetentionDuration) || '5 ans'
      );
      setLegalCompanyName(cleanClientSettingValue(countrySetting.legalCompanyName));
      setLegalRccm(cleanClientSettingValue(countrySetting.legalRccm));
      setLegalIfu(cleanClientSettingValue(countrySetting.legalIfu));
      setLegalAddress(cleanClientSettingValue(countrySetting.legalAddress));
      setLegalContact(cleanClientSettingValue(countrySetting.legalContact));
      setWaveNumber(cleanClientSettingValue(countrySetting.waveNumber));
      setOrangeMoneyNumber(cleanClientSettingValue(countrySetting.orangeMoneyNumber));
      setMtnMoneyNumber(cleanClientSettingValue(countrySetting.mtnMoneyNumber));
      setVaultKeyConfirmed(Boolean(countrySetting.vaultKeyConfirmedByOwner));
      setIncludeDemo(Boolean(countrySetting.includeDemoData));
    }
  }, [countrySetting]);

  // Admin-only check of required legal & Mobile Money configuration fields (never shown to clients)
  const missingAdminRequiredFields = useMemo(() => {
    const missing: string[] = [];
    if (!isConfiguredSettingValue(legalCompanyName)) missing.push('Dénomination sociale');
    if (!isConfiguredSettingValue(legalRccm)) missing.push('Numéro RCCM');
    if (!isConfiguredSettingValue(legalIfu)) missing.push('Numéro IFU / NCC');
    if (!isConfiguredSettingValue(legalAddress)) missing.push('Adresse légale du siège');
    if (!isConfiguredSettingValue(legalContact)) missing.push('Contact officiel (e-mail / tél.)');
    if (!isConfiguredSettingValue(waveNumber)) missing.push('Numéro Wave AMARO');
    if (!isConfiguredSettingValue(orangeMoneyNumber)) missing.push('Numéro Orange Money AMARO');
    if (!isConfiguredSettingValue(mtnMoneyNumber)) missing.push('Numéro MTN Mobile Money AMARO');
    if (!isConfiguredSettingValue(momoHolder)) missing.push('Titulaire des comptes Mobile Money');
    if (!isConfiguredSettingValue(waSupport)) missing.push('Numéro WhatsApp Support AMARO');
    return missing;
  }, [
    legalCompanyName,
    legalRccm,
    legalIfu,
    legalAddress,
    legalContact,
    waveNumber,
    orangeMoneyNumber,
    mtnMoneyNumber,
    momoHolder,
    waSupport,
  ]);

  const loadNotificationIssues = async () => {
    if (!isSignedIn || !isAdmin) return;
    setLoadingNotifIssues(true);
    try {
      const res = await authorizedFetch('/api/amaro/admin/notifications-issues');
      if (res.ok) {
        const data = await res.json();
        setNotifChannels(data.channels || {});
        setNotifIssues(Array.isArray(data.issues) ? data.issues : []);
        setRecentNotifDispatches(Array.isArray(data.recentDispatches) ? data.recentDispatches : []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingNotifIssues(false);
    }
  };

  useEffect(() => {
    if (subTab === 'admin' && isAdmin && isSignedIn) {
      void loadNotificationIssues();
    }
  }, [subTab, isAdmin, isSignedIn]);

  // 4. GitHub & Spck Editor Backup State
  const [ghSessionId, setGhSessionId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(GITHUB_SESSION_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [patInput, setPatInput] = useState<string>('');
  const [ghUser, setGhUser] = useState<{ login: string; name: string } | null>(null);
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepoFull, setSelectedRepoFull] = useState<string>('kayne3200-ai/Amaro.voyage');
  const [targetBranch, setTargetBranch] = useState<string>('main');
  const [commitMessage, setCommitMessage] = useState<string>(
    'Sauvegarde complète plateforme AMARO.VOYAGE (AI Studio -> GitHub / Spck Editor)'
  );
  const [ghBusy, setGhBusy] = useState<boolean>(false);
  const [lastBackupResult, setLastBackupResult] = useState<{
    shortSha: string;
    commitUrl: string;
    cloneUrl: string;
    filesCount: number;
    pushedAt: string;
  } | null>(null);

  // PARTIE 5 : Tableau admin — Afficher par jour le total "Frais Amaro gagnés" + "Commissions à recevoir" + "Frais de dossier reçus"
  const dailyFinancialReport = useMemo(() => {
    const byDate: Record<
      string,
      {
        date: string;
        circuitAFeesEarned: number;
        circuitBCommissionsReceivable: number;
        dossierFeesReceived: number;
        reservationsCount: number;
        dossiersCount: number;
      }
    > = {};

    const getBucket = (dateStr: string) => {
      const clean = dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr) ? dateStr.slice(0, 10) : 'Non daté';
      if (!byDate[clean]) {
        byDate[clean] = {
          date: clean,
          circuitAFeesEarned: 0,
          circuitBCommissionsReceivable: 0,
          dossierFeesReceived: 0,
          reservationsCount: 0,
          dossiersCount: 0,
        };
      }
      return byDate[clean];
    };

    // 1. Process all active reservations
    for (const r of allReservations) {
      if (['cancelled', 'rejected', 'refunded'].includes(r.status)) continue;
      const bucket = getBucket(r.scheduledDate || (r as any).createdAt || '');
      bucket.reservationsCount += 1;
      const provPrice = Number(r.providerPrice || 0);

      if (r.circuitType === 'circuit_b_partner') {
        // Circuit B : Commission de 10% reversée par le partenaire après le séjour
        bucket.circuitBCommissionsReceivable += Math.round(provPrice * 0.10);
      } else {
        // Circuit A : Frais Amaro = 6% + 500f, plafonné à 4000f
        const fee = Number(r.amaroFee !== undefined ? r.amaroFee : calculateCircuitAFee(provPrice));
        bucket.circuitAFeesEarned += fee;
      }
    }

    // 2. Process all validated dossier fees (20 000 FCFA par dossier validé)
    const dossierFeeVal = countrySetting?.dossierFeeXof ?? 20000;
    for (const f of allFolders) {
      if (f.dossierFeeStatus === 'validated') {
        const dDate = f.dossierVerifiedAt || f.dossierDeclaredAt || (f as any).createdAt || new Date().toISOString();
        const bucket = getBucket(dDate);
        bucket.dossierFeesReceived += dossierFeeVal;
        bucket.dossiersCount += 1;
      }
    }

    const sortedDates = Object.values(byDate).sort((a, b) => b.date.localeCompare(a.date));

    const totalCircuitAFees = sortedDates.reduce((s, d) => s + d.circuitAFeesEarned, 0);
    const totalCircuitBCommissions = sortedDates.reduce((s, d) => s + d.circuitBCommissionsReceivable, 0);
    const totalDossierFees = sortedDates.reduce((s, d) => s + d.dossierFeesReceived, 0);
    const totalAmaroRevenue = totalCircuitAFees + totalCircuitBCommissions + totalDossierFees;

    return {
      dailyRows: sortedDates,
      totalCircuitAFees,
      totalCircuitBCommissions,
      totalDossierFees,
      totalAmaroRevenue,
    };
  }, [allReservations, allFolders, countrySetting]);

  const handleReportNoShow = (reservationId: string) => {
    setNoShowConfirmReservationId(reservationId);
  };

  const confirmReportNoShow = async () => {
    const reservationId = noShowConfirmReservationId;
    if (!reservationId || submittingNoShow) return;
    setSubmittingNoShow(true);
    try {
      const res = await authorizedFetch(`/api/amaro/reservations/${encodeURIComponent(reservationId)}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'report_no_show' }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Erreur lors du signalement de no-show.');
        return;
      }
      setNoShowConfirmReservationId(null);
      onNotify('No-show enregistré. La caution est conservée.' + (data.clientBlocked ? ' Compte client bloqué suite à 2 no-shows.' : ''));
      if (onRecheckFirestore) {
        await onRecheckFirestore();
      }
    } catch {
      onNotify('Erreur réseau lors du signalement no-show.');
    } finally {
      setSubmittingNoShow(false);
    }
  };

  const loadGitHubStatusAndRepos = async (sid: string) => {
    if (!isSignedIn || !isAdmin) {
      setGhUser(null);
      setGhRepos([]);
      return;
    }
    const headers: Record<string, string> = {};
    if (sid) headers['x-github-session'] = sid;
    try {
      const statusRes = await authorizedFetch('/api/github/status', { headers });
      if (!statusRes.ok) {
        setGhUser(null);
        return;
      }
      const statusJson = await statusRes.json();
      if (statusJson.authenticated && statusJson.user) {
        setGhUser(statusJson.user);
        const reposRes = await authorizedFetch('/api/github/repos', { headers });
        const reposJson = await reposRes.json();
        if (Array.isArray(reposJson.repos)) {
          setGhRepos(reposJson.repos);
          const preferred = reposJson.repos.find(
            (r: GitHubRepoSummary) =>
              r.fullName.toLowerCase() === 'kayne3200-ai/amaro.voyage'
          );
          if (preferred) {
            setSelectedRepoFull(preferred.fullName);
            setTargetBranch(preferred.defaultBranch || 'main');
          } else if (reposJson.repos[0]) {
            setSelectedRepoFull(reposJson.repos[0].fullName);
            setTargetBranch(reposJson.repos[0].defaultBranch || 'main');
          }
        }
      } else {
        setGhUser(null);
      }
    } catch {
      // Non-blocking status check
    }
  };

  useEffect(() => {
    if (subTab === 'github') {
      void loadGitHubStatusAndRepos(ghSessionId);
    }
  }, [ghSessionId, isSignedIn, isAdmin, subTab]);

  const handleConnectGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patInput.trim() || !isSignedIn || !isAdmin) return;
    setGhBusy(true);
    try {
      const res = await authorizedFetch('/api/github/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: patInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Jeton GitHub refusé.');
        return;
      }
      const sid = String(data.sessionId || '');
      setGhSessionId(sid);
      try {
        sessionStorage.setItem(GITHUB_SESSION_STORAGE_KEY, sid);
      } catch {
        // ignore storage restrictions
      }
      setPatInput('');
      onNotify(`Compte GitHub ${data.user?.login} connecté avec succès.`);
      await loadGitHubStatusAndRepos(sid);
    } finally {
      setGhBusy(false);
    }
  };

  const handleDisconnectGitHub = async () => {
    const headers: Record<string, string> = {};
    if (ghSessionId) headers['x-github-session'] = ghSessionId;
    await authorizedFetch('/api/github/disconnect', { method: 'POST', headers });
    setGhSessionId('');
    setGhUser(null);
    setGhRepos([]);
    try {
      sessionStorage.removeItem(GITHUB_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    onNotify('Session GitHub déconnectée.');
  };

  const handleRunGitHubBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !isAdmin) {
      onNotify('Accès réservé à l’Administrateur vérifié.');
      return;
    }
    const [owner, repo] = selectedRepoFull.split('/');
    if (!owner || !repo) {
      onNotify('Format de dépôt attendu : proprietaire/nom-du-depot');
      return;
    }
    setGhBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (ghSessionId) headers['x-github-session'] = ghSessionId;
      const res = await authorizedFetch('/api/github/backup-amaro', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          owner: owner.trim(),
          repo: repo.trim(),
          branch: targetBranch.trim() || 'main',
          message: commitMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Échec de la sauvegarde GitHub.');
        return;
      }
      setLastBackupResult({
        shortSha: data.shortSha,
        commitUrl: data.commitUrl,
        cloneUrl: data.cloneUrl,
        filesCount: data.filesCount,
        pushedAt: data.pushedAt,
      });
      onNotify(
        `Sauvegarde réussie : ${data.filesCount} fichiers envoyés sur ${selectedRepoFull} (commit ${data.shortSha}).`
      );
    } finally {
      setGhBusy(false);
    }
  };

  const loadItemIntoAdminEditor = (item: CatalogueItem) => {
    setAdmCountryCode((item.countryCode || 'CI').toUpperCase());
    setAdmSrvId(item.id);
    setAdmProvId(item.providerId);
    setAdmTitle(item.title);
    setAdmCategory(item.category);
    setAdmCity(item.cityId);
    setAdmAddress(item.address || '');
    setAdmDesc(item.description || '');
    setAdmPrice(item.priceAmount);
    setAdmPriceKnown(item.priceKnown !== false);
    setAdmDuration(item.durationMinutes);
    setAdmCapacity(item.capacity);
    setAdmOrigin(item.dataOrigin);
    setAdmVerif(item.verificationStatus || 'verified');
    setAdmStatus(item.status);
    setAdmImgKey(item.imageKey || '');
    setAdmCustomPhotoUrl(item.customPhotoUrl || '');
    setAdmPhotoVerified(Boolean(item.photoVerified));
    setAdmPhotoSource(item.photoSource || '');
    setAdmSourceUrl(item.sourceUrl || '');
    setAdmSourceName(item.sourceName || '');
    setAdmVerifiedAt(item.verifiedAt || '');
    setAdmSacred(Boolean(item.isSacredOrCeremonial));
    setAdmSacredNotice(item.sacredNotice || '');
    setAdmRespHours(item.providerResponseHours ?? 24);
  };

  const handlePersonalExport = async () => {
    setExportingPersonal(true);
    try {
      const res = await authorizedFetch('/api/amaro/account/export-personal');
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Export personnel indisponible.');
        return;
      }
      downloadJsonBlob(
        `amaro-export-personnel-${new Date().toISOString().slice(0, 10)}.json`,
        data
      );
      onNotify('Votre export personnel RGPD a été téléchargé.');
    } catch {
      onNotify('Erreur réseau lors de l’export personnel.');
    } finally {
      setExportingPersonal(false);
    }
  };

  const handleCompliantAccountDelete = async () => {
    if (!confirmAccountDelete) {
      onNotify('Veuillez cocher la confirmation avant de supprimer votre compte.');
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await authorizedFetch('/api/amaro/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmDelete: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Suppression du compte impossible.');
        return;
      }
      setDeleteSummaryMessage(
        data.legalDisclosure ||
          'Données personnelles et pièces d’identité supprimées. Enregistrements financiers minimaux et journal d’audit conservés.'
      );
      onNotify('Vos données personnelles et justificatifs d’identité ont été supprimés.');
      if (onSignOutAfterDelete) {
        await onSignOutAfterDelete();
      }
    } catch {
      onNotify('Erreur réseau lors de la suppression du compte.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleAdminOperationalExport = async () => {
    setExportingOperational(true);
    try {
      const res = await authorizedFetch('/api/amaro/admin/export-operational');
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Export opérationnel refusé.');
        return;
      }
      downloadJsonBlob(
        `amaro-export-operationnel-admin-${new Date().toISOString().slice(0, 10)}.json`,
        data
      );
      onNotify('Export opérationnel administrateur téléchargé (sans pièces d’identité ni secrets).');
    } catch {
      onNotify('Erreur réseau lors de l’export opérationnel.');
    } finally {
      setExportingOperational(false);
    }
  };

  const handleEvaluateDeadlinesNow = async () => {
    setEvaluatingDeadlines(true);
    try {
      const res = await authorizedFetch('/api/amaro/admin/evaluate-deadlines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Échec de l’évaluation des délais.');
        return;
      }
      const msg = `Délais évalués à la demande : ${data.halfTimeRemindersSent || 0} relance(s) mi-délai, ${data.expiredProviderRequests || 0} expiration(s) prestataire, ${data.balanceRemindersSent || 0} rappel(s) solde, ${data.expiredBalancesCancelled || 0} solde(s) expiré(s), ${data.manualRefundsFlagged || 0} remboursement(s) manuel(s) signalé(s).`;
      setDeadlineSummary(msg);
      onNotify(msg);
      await loadNotificationIssues();
    } catch {
      onNotify('Erreur lors de l’évaluation des délais.');
    } finally {
      setEvaluatingDeadlines(false);
    }
  };

  const handleRetryNotificationDispatch = async (dispatchId: string) => {
    setRetryingDispatchId(dispatchId);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/notifications/retry/${encodeURIComponent(dispatchId)}`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Échec de relance de la notification.');
        return;
      }
      onNotify(`${data.summary || 'Relance exécutée'} (${data.status}).`);
      await loadNotificationIssues();
    } catch {
      onNotify('Erreur réseau lors de la relance.');
    } finally {
      setRetryingDispatchId(null);
    }
  };

  const handleTestNotificationChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testNotifDest.trim()) return;
    setTestingNotif(true);
    setTestNotifResult('');
    try {
      const res = await authorizedFetch('/api/amaro/admin/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: testNotifChannel,
          destination: testNotifDest.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestNotifResult(data.error || 'Erreur lors du test.');
        return;
      }
      const msg = `[${String(data.channel || testNotifChannel).toUpperCase()}] ${data.summary}${
        data.errorDetail ? ` (${data.errorDetail})` : ''
      }`;
      setTestNotifResult(msg);
      await loadNotificationIssues();
    } catch {
      setTestNotifResult('Erreur réseau lors du test de canal.');
    } finally {
      setTestingNotif(false);
    }
  };

  const handleVerifyDossierFee = async (
    folderId: string,
    decision: 'approve' | 'reject'
  ) => {
    setVerifyingFeeFolderId(folderId);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/folders/${encodeURIComponent(folderId)}/verify-fee`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            reason:
              feeRejectReasonByFolder[folderId] ||
              (decision === 'approve'
                ? 'Frais de dossier vérifiés manuellement.'
                : 'Référence Mobile Money non retrouvée.'),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Impossible de mettre à jour les frais de dossier.');
        return;
      }
      onNotify(
        decision === 'approve'
          ? 'Frais de dossier validés : le client peut désormais envoyer ses demandes.'
          : 'Frais de dossier refusés avec motif transmis au client.'
      );
    } finally {
      setVerifyingFeeFolderId(null);
    }
  };

  const handleAccountGovernanceAction = async (blocked: boolean) => {
    if (!govTargetUid.trim()) {
      onNotify('Renseignez l’identifiant UID du compte concerné.');
      return;
    }
    setGovBusy(true);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/accounts/${encodeURIComponent(govTargetUid.trim())}/governance`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            blockedForRequests: blocked,
            blockReason: govReason.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Mise à jour de gouvernance refusée.');
        return;
      }
      onNotify(
        blocked
          ? `Compte ${govTargetUid.trim()} bloqué pour l’envoi de nouvelles demandes.`
          : `Blocage levé pour le compte ${govTargetUid.trim()}.`
      );
    } finally {
      setGovBusy(false);
    }
  };

  const feeQueueFolders = allFolders.filter(
    (f) =>
      f.dossierFeeStatus === 'in_verification' ||
      f.status === 'fees_in_verification' ||
      f.manualRefundRequired
  );
  const verifiedPartnersCount = allCatalogueServices.filter(
    (s) => s.dataOrigin === 'verified_partner' && s.status === 'published'
  ).length;
  const approvedReviewsCount = allReviews.filter(
    (r) => r.moderationStatus === 'approved'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 pb-24 md:pb-12 space-y-6">
      {/* Top Bar + Theme Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {isAdmin
              ? 'Architecture Multi-Rôles · Gouvernance Administrateur, Circuits A/B & Conformité'
              : 'Espace Personnel · Profil RGPD, Préférences & Programme Amaro Partners'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {isAdmin
              ? 'Mon Profil, Partenaires Pilotes & Administration'
              : 'Mon Profil & Amaro Partners'}
          </h1>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          <span>{isDark ? 'Mode Clair' : 'Mode Sombre'}</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            {
              id: 'profile' as SubWorkspace,
              label: 'Mon Profil & RGPD',
              icon: UserCheck,
              adminOnly: false,
            },
            {
              id: 'partners' as SubWorkspace,
              label: 'Amaro Partners (Affiliés)',
              icon: Award,
              adminOnly: false,
            },
            {
              id: 'matrix' as SubWorkspace,
              label: isAdmin ? 'Matrice & Légal' : 'Charte Légale & Confidentialité',
              icon: FileCheck2,
              adminOnly: false,
            },
            {
              id: 'pilots' as SubWorkspace,
              label: 'Partenaires pilotes — Conventionnement',
              icon: FolderKanban,
              adminOnly: true,
            },
            {
              id: 'census' as SubWorkspace,
              label: 'Recensement Web Bénin',
              icon: Database,
              adminOnly: true,
            },
            {
              id: 'admin' as SubWorkspace,
              label: 'Administration & Catalogue',
              icon: ShieldCheck,
              adminOnly: true,
            },
            {
              id: 'money_flow' as SubWorkspace,
              label: "Flux de l'argent",
              icon: Building2,
              adminOnly: true,
            },
            {
              id: 'countries_photos' as SubWorkspace,
              label: 'Pays & Photos',
              icon: Globe,
              adminOnly: true,
            },
            {
              id: 'github' as SubWorkspace,
              label: 'Sauvegarde GitHub & Spck',
              icon: GitBranch,
              adminOnly: true,
            },
          ] as const
        )
          .filter((tab) => !tab.adminOnly || isAdmin)
          .map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {/* =====================================================================
          TAB CENSUS: RECENSEMENT WEB BÉNIN & OFFRES STRUCTURÉES (ADMIN ONLY)
         ===================================================================== */}
      {subTab === 'census' && isAdmin && (
        <AdminCensusTab
          allCatalogueServices={mergedAllServices}
          providerOffers={providerOffers}
          onRefreshOffers={() => onRefreshOffers?.()}
          onNotify={onNotify}
        />
      )}

      {/* =====================================================================
          TAB PILOTS: PARTENAIRES PILOTES — CONVENTIONNEMENT (ADMIN ONLY)
         ===================================================================== */}
      {subTab === 'pilots' &&
        isAdmin &&
        onSavePilotPartner &&
        onDeletePilotPartner &&
        onSyncPilotOfferActivation &&
        onSavePilotStock &&
        onDeletePilotStock &&
        onDispatchReservationAction && (
          <PilotConventioningView
            pilotPartners={pilotPartners}
            pilotStocks={pilotStocks}
            allCatalogueServices={allCatalogueServices}
            allReservations={allReservations}
            defaultCommissionPercent={countrySetting?.partnerMarginPercent ?? 10}
            onSavePilotPartner={onSavePilotPartner}
            onDeletePilotPartner={onDeletePilotPartner}
            onSyncPilotOfferActivation={onSyncPilotOfferActivation}
            onSavePilotStock={onSavePilotStock}
            onDeletePilotStock={onDeletePilotStock}
            onDispatchReservationAction={onDispatchReservationAction}
          />
        )}

      {/* =====================================================================
          TAB 0: AMARO PARTNERS (INFLUENCERS, GUIDES & AFFILIATES)
         ===================================================================== */}
      {subTab === 'partners' && (
        <AmaroPartnersView
          isSignedIn={isSignedIn}
          isAdmin={isAdmin}
          onRequireSignIn={onRequireSignIn}
          myPartner={myPartner}
          myReferrals={myReferrals}
          allPartners={allPartners}
          allReferrals={allReferrals}
          countrySetting={countrySetting}
          onRegisterPartner={onRegisterPartner}
          onAdminUpdatePartnerStatus={onAdminUpdatePartnerStatus}
          onAdminUpdateReferral={onAdminUpdateReferral}
          onAdminMarkReferralPaid={onAdminMarkReferralPaid}
          onAdminSavePartnerSettings={async (
            partnerCommissionPercent,
            attributionWindowDays,
            attributionModel
          ) => {
            await onAdminSaveExtendedSettings({
              partnerCommissionPercent: Math.max(
                0,
                Math.min(100, Number(partnerCommissionPercent) || 0)
              ),
              attributionWindowDays: Math.max(
                1,
                Math.min(365, Math.round(attributionWindowDays || 30))
              ),
              attributionModel,
            });
          }}
          onNotify={onNotify}
        />
      )}

      {/* =====================================================================
          TAB 1: GITHUB & SPCK EDITOR BACKUP
         ===================================================================== */}
      {subTab === 'github' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <CloudUpload className="w-4 h-4" />
                <span>Sauvegarde Atomique Git Data API · Aucun secret inclus</span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Sauvegarder le code source AMARO.VOYAGE sur GitHub
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Envoyez manuellement les fichiers sources d’AMARO.VOYAGE vers votre dépôt{' '}
                <strong className="font-mono">kayne3200-ai/Amaro.voyage</strong> lorsque vous le souhaitez. Aucune synchronisation automatique n’est déclenchée sans votre action.
              </p>
            </div>

            {!isSignedIn ? (
              <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-3 text-xs">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Authentification Administrateur requise (contrôlée côté serveur via Firebase Admin SDK)
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="min-h-[44px] px-4 py-2 font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl"
                >
                  Se connecter (Administrateur)
                </button>
              </div>
            ) : !isAdmin ? (
              <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl space-y-1.5 text-xs text-red-900 dark:text-red-200">
                <p className="font-bold">Accès refusé (403 — Réservé à l’Administrateur)</p>
              </div>
            ) : !ghUser ? (
              <form onSubmit={handleConnectGitHub} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Collez votre jeton personnel GitHub (PAT avec permission « repo »)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={patInput}
                    onChange={(e) => setPatInput(e.target.value)}
                    placeholder="ghp_... ou github_pat_..."
                    required
                    className="flex-1 min-h-[44px] px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                  <button
                    type="submit"
                    disabled={ghBusy}
                    className="min-h-[44px] px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl whitespace-nowrap"
                  >
                    {ghBusy ? 'Vérification...' : 'Connecter mon jeton GitHub'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRunGitHubBackup} className="space-y-4">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Connecté à GitHub en tant que{' '}
                    <strong className="font-mono">{ghUser.login}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectGitHub()}
                    className="text-red-600 dark:text-red-400 font-semibold underline"
                  >
                    Déconnecter le jeton
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Dépôt GitHub cible</label>
                    {ghRepos.length > 0 ? (
                      <select
                        value={selectedRepoFull}
                        onChange={(e) => setSelectedRepoFull(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      >
                        {ghRepos.map((r) => (
                          <option key={r.id} value={r.fullName}>
                            {r.fullName} {r.isPrivate ? '(Privé)' : '(Public)'}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={selectedRepoFull}
                        onChange={(e) => setSelectedRepoFull(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Branche</label>
                    <input
                      type="text"
                      value={targetBranch}
                      onChange={(e) => setTargetBranch(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Message de sauvegarde (commit)
                  </label>
                  <input
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  disabled={ghBusy}
                  className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
                >
                  {ghBusy
                    ? 'Envoi des fichiers vers GitHub...'
                    : 'Sauvegarder tout AMARO.VOYAGE sur GitHub'}
                </button>
              </form>
            )}

            {lastBackupResult && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl space-y-1.5 text-xs text-emerald-900 dark:text-emerald-200 tabular-nums">
                <p className="font-bold">
                  Sauvegarde GitHub confirmée ({lastBackupResult.filesCount} fichiers)
                </p>
                <p className="font-mono">
                  Commit : {lastBackupResult.shortSha} · URL Clone Spck :{' '}
                  {lastBackupResult.cloneUrl}
                </p>
                <a
                  href={lastBackupResult.commitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-semibold underline pt-1"
                >
                  Vérifier le commit sur GitHub →
                </a>
              </div>
            )}
          </section>

          <section className="lg:col-span-5 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Smartphone className="w-4 h-4" />
              <span>Guide Téléphone Android · Spck Editor</span>
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Récupérer AMARO.VOYAGE dans Spck Editor
            </h3>
            <ol className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 space-y-2.5 list-decimal list-inside leading-relaxed">
              <li>
                Cliquez ci-contre sur <strong>Sauvegarder tout AMARO.VOYAGE sur GitHub</strong>.
              </li>
              <li>
                Ouvrez <strong>Spck Editor</strong> sur votre téléphone Android, appuyez sur le menu <strong>Projets → Clone Git</strong>.
              </li>
              <li>
                Entrez l’adresse{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  https://github.com/kayne3200-ai/Amaro.voyage.git
                </code>
                .
              </li>
              <li>
                Pour mettre à jour plus tard sur votre téléphone, utilisez simplement <strong>Git → Pull</strong> dans Spck Editor.
              </li>
            </ol>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 2: USER PROFILE, EXPLICIT SAVED PREFERENCES, RGPD EXPORT & DELETE
         ===================================================================== */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
            {!isSignedIn ? (
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold">Connexion requise</h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Connectez-vous par Google ou par e-mail et mot de passe pour gérer vos coordonnées privées isolées, vos préférences et vos droits RGPD.
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl"
                >
                  Se connecter / Créer un compte
                </button>
              </div>
            ) : (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingUser(true);
                    try {
                      await onSaveUserProfile(
                        {
                          displayName: displayName.trim() || 'Voyageur Amaro',
                          accountType: myProvider ? accountType : 'traveler',
                          preferredLocale: prefLocale,
                          preferredCurrency: prefCurrency,
                        },
                        {
                          email: currentUserEmail || '',
                          phone: phone.trim(),
                          emergencyContact: emergencyContact.trim(),
                        }
                      );
                    } finally {
                      setSavingUser(false);
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        Protection RGPD : coordonnées stockées séparément dans /users/&#123;uid&#125;/private/info
                      </span>
                    </div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                      Mon Profil &amp; Coordonnées Confidentielles
                    </h2>
                    {userReferralBinding?.referredByCode && (
                      <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                        Code parrain rattaché à votre inscription :{' '}
                        <span className="font-mono">{userReferralBinding.referredByCode}</span>
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nom affiché</label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        required
                        maxLength={95}
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">Rôle du compte</label>
                      {myProvider ? (
                        <select
                          value={accountType}
                          onChange={(e) =>
                            setAccountType(e.target.value as 'traveler' | 'provider')
                          }
                          className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        >
                          <option value="traveler">Client / Voyageur</option>
                          <option value="provider">Prestataire inscrit</option>
                        </select>
                      ) : (
                        <div className="min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between gap-2">
                          <span>Client / Voyageur</span>
                          {onOpenPromoteServices && (
                            <button
                              type="button"
                              onClick={onOpenPromoteServices}
                              className="text-teal-700 dark:text-teal-400 font-semibold underline"
                            >
                              Promouvoir mes services →
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Téléphone personnel{' '}
                        <span className="text-amber-700 dark:text-amber-400 font-normal">
                          (déclaré, non vérifié)
                        </span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+225 ... (aucun SMS automatique envoyé)"
                        maxLength={38}
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Contact d’urgence (isolé RGPD)
                      </label>
                      <input
                        type="text"
                        value={emergencyContact}
                        onChange={(e) => setEmergencyContact(e.target.value)}
                        placeholder="Nom & téléphone d'un proche"
                        maxLength={190}
                        className="w-full min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingUser}
                    className="min-h-[44px] px-6 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
                  >
                    {savingUser ? 'Enregistrement...' : 'Enregistrer mon profil sécurisé'}
                  </button>
                </form>

                {/* 10.4 Saved Travel Preferences with Explicit Consent */}
                {onSaveUserPreferences && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingPrefs(true);
                      try {
                        await onSaveUserPreferences({
                          consentEnabled: prefsConsent,
                          preferredStanding: prefsConsent ? prefStanding : '',
                          travelPace: prefsConsent ? prefPace : '',
                          dietaryNotes: prefsConsent ? prefDietary.trim() : '',
                          favoriteInterests: [],
                          muteNonEssentialNotifications: prefMuteNonEssential,
                          notifyEmail: prefNotifyEmail,
                          notifySms: prefNotifySms,
                          notifyWhatsapp: prefNotifyWhatsapp,
                          phoneNumberDeclared: phone.trim(),
                          phoneVerified: false,
                        });
                      } finally {
                        setSavingPrefs(false);
                      }
                    }}
                    className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Préférences de voyage mémorisées &amp; Canaux de notification
                    </h3>
                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefsConsent}
                        onChange={(e) => setPrefsConsent(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        J’accepte explicitement qu’AMARO mémorise mes préférences de séjour pour faciliter mes prochains dossiers (aucun suivi caché ni profilage publicitaire).
                      </span>
                    </label>

                    {prefsConsent && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={prefStanding}
                          onChange={(e) => setPrefStanding(e.target.value)}
                          className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        >
                          <option value="economique">Confort simple / économique</option>
                          <option value="equilibre">Équilibré</option>
                          <option value="confort">Confort supérieur</option>
                        </select>
                        <select
                          value={prefPace}
                          onChange={(e) => setPrefPace(e.target.value)}
                          className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        >
                          <option value="respiration">Rythme calme (temps libre chaque jour)</option>
                          <option value="modere">Rythme modéré (max 2 visites/jour)</option>
                        </select>
                        <input
                          type="text"
                          value={prefDietary}
                          onChange={(e) => setPrefDietary(e.target.value)}
                          maxLength={140}
                          placeholder="Habitudes alimentaires / mobilité"
                          className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <label className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefNotifyEmail}
                          onChange={(e) => setPrefNotifyEmail(e.target.checked)}
                        />
                        <span>Alertes E-mail</span>
                      </label>
                      <label className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefNotifySms}
                          onChange={(e) => setPrefNotifySms(e.target.checked)}
                        />
                        <span>Alertes SMS</span>
                      </label>
                      <label className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefNotifyWhatsapp}
                          onChange={(e) => setPrefNotifyWhatsapp(e.target.checked)}
                        />
                        <span>Alertes WhatsApp</span>
                      </label>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefMuteNonEssential}
                        onChange={(e) => setPrefMuteNonEssential(e.target.checked)}
                      />
                      <span>
                        Couper les notifications non essentielles en un clic (seules les alertes critiques de réservation et de paiement restent visibles).
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={savingPrefs}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl"
                    >
                      {savingPrefs ? 'Sauvegarde...' : 'Enregistrer mes préférences'}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>

          {/* 10.3 + Précisions 2 & 3: Personal RGPD Export & Compliant Account Deletion */}
          {isSignedIn && (
            <section className="lg:col-span-5 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
              <div className="space-y-2">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Vos Droits sur vos Données Personnelles (Export &amp; Suppression)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Téléchargez à tout moment l’intégralité des données personnelles associées à votre compte voyageur (profil, préférences, dossiers, réservations et journal).
                </p>
                <button
                  type="button"
                  disabled={exportingPersonal}
                  onClick={() => void handlePersonalExport()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-xl"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {exportingPersonal
                      ? 'Préparation de votre archive...'
                      : 'Exporter mes données personnelles (JSON)'}
                  </span>
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-display text-sm font-bold text-red-700 dark:text-red-400">
                  Suppression de mon compte client
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>Information transparente :</strong> la suppression efface immédiatement votre profil, vos coordonnées privées, vos préférences, vos intentions de voyage et tous vos justificatifs d’identité chiffrés. Elle n’efface pas tout : de façon minimale, les références de transaction, montants, dates et le journal d’audit anonymisé sont conservés pour les obligations comptables et de sécurité (durée paramétrée :{' '}
                  <strong className="font-mono">
                    {cleanClientSettingValue(countrySetting?.financialRetentionDuration) || '5 ans'}
                  </strong>
                  ).
                </p>

                <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmAccountDelete}
                    onChange={(e) => setConfirmAccountDelete(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Je confirme demander la suppression de mes données personnelles et de mes pièces d’identité, en ayant pris connaissance de la conservation minimale des écritures financières.
                  </span>
                </label>

                <button
                  type="button"
                  disabled={!confirmAccountDelete || deletingAccount}
                  onClick={() => void handleCompliantAccountDelete()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-700 disabled:opacity-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {deletingAccount
                      ? 'Suppression en cours...'
                      : 'Supprimer mes données personnelles et mon compte'}
                  </span>
                </button>

                {deleteSummaryMessage && (
                  <p className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-700 dark:text-slate-300">
                    {deleteSummaryMessage}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 4: CENTRAL ADMINISTRATION, GOVERNANCE, CIRCUITS A/B & CONTENT
         ===================================================================== */}
      {subTab === 'admin' && (
        <div className="space-y-6">
          {(!isAdmin || adminPole === 'governance' || adminPole === 'all') && (
            <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Database className="w-4 h-4" />
                    <span>Transparence Infrastructure · Cloud Firestore &amp; Export Opérationnel</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    État Vérifié de la Base de Données &amp; Sauvegarde Opérationnelle (7.3)
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void onRecheckFirestore()}
                    className="min-h-[44px] px-4 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 rounded-xl whitespace-nowrap shrink-0"
                  >
                    Tester la connexion Cloud
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={exportingOperational}
                      onClick={() => void handleAdminOperationalExport()}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {exportingOperational
                          ? 'Export en cours...'
                          : 'Export opérationnel Admin (JSON)'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono tabular-nums">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-500 block font-sans">Projet Cloud actif</span>
                  <strong className="text-slate-900 dark:text-slate-100 break-all">
                    {FIREBASE_CLOUD_META.projectId}
                  </strong>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-500 block font-sans">Base Firestore dédiée</span>
                  <strong className="text-slate-900 dark:text-slate-100 break-all">
                    {FIREBASE_CLOUD_META.firestoreDatabaseId}
                  </strong>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                  <span className="text-slate-500 block font-sans">Sonde réseau Cloud en direct</span>
                  <strong
                    className={
                      firestoreProbe?.reachable
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {firestoreProbe
                      ? firestoreProbe.reachable
                        ? 'Connectée & Règles déployées'
                        : `Hors-ligne (${firestoreProbe.error || 'vérifier réseau'})`
                      : 'Vérification...'}
                  </strong>
                </div>
              </div>
            </section>
          )}

          {!isAdmin ? (
            <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
              <h3 className="font-display text-base font-bold">
                Accès Administrateur Strictement Réservé
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Conformément à la Sécurité Zero-Trust, aucun compte visiteur, client ou prestataire ne peut s’auto-attribuer le rôle administrateur.
              </p>
            </div>
          ) : (
            <>
              {/* Segmented 6-Pole Admin Bar */}
              {(() => {
                const pendingPartnerRequestsCount = allProviders.filter(
                  (p) => p.verificationStatus === 'pending'
                ).length;
                const pendingPartnerServicesCount = mergedAllServices.filter(
                  (s) => s.providerId?.startsWith('prv-') && s.status !== 'published'
                ).length;
                const actionNeededReservationsCount = allReservations.filter(
                  (r) =>
                    r.status === 'pending_provider' ||
                    r.status === 'awaiting_payment' ||
                    r.paymentStatus === 'initiated'
                ).length;
                const urgentTotalCount =
                  feeQueueFolders.length +
                  pendingPartnerRequestsCount +
                  pendingPartnerServicesCount +
                  actionNeededReservationsCount +
                  notifIssues.length;
                const commsPendingCount =
                  notifIssues.length +
                  allReviews.filter((r) => r.moderationStatus === 'pending').length +
                  allThankYous.filter((t) => t.status === 'pending_admin').length +
                  allStories.filter((st) => st.moderationStatus === 'pending').length;

                const poles: Array<{
                  id: typeof adminPole;
                  label: string;
                  count?: number;
                }> = [
                  { id: 'urgent', label: 'À traiter', count: urgentTotalCount },
                  { id: 'finance', label: 'Paiements & Revenus', count: feeQueueFolders.length },
                  { id: 'catalogue', label: 'Catalogue & Offres', count: tableCountryServices.length },
                  { id: 'comms', label: 'Canaux & Avis', count: commsPendingCount },
                  {
                    id: 'governance',
                    label: 'Gouvernance & Légal',
                    count: missingAdminRequiredFields.length,
                  },
                  { id: 'all', label: 'Tout afficher' },
                ];

                return (
                  <div className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center gap-1.5 overflow-x-auto">
                    {poles.map((pole) => {
                      const active = adminPole === pole.id;
                      return (
                        <button
                          key={pole.id}
                          type="button"
                          onClick={() => setAdminPole(pole.id)}
                          className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-[#0B192C] text-white dark:bg-amber-400 dark:text-slate-950'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>{pole.label}</span>
                          {typeof pole.count === 'number' && pole.count > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                                active
                                  ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                                  : pole.id === 'urgent'
                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {pole.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Alertes en direct : nouvelles demandes partenaires & prestations à valider */}
              {(adminPole === 'urgent' || adminPole === 'all') && (() => {
                const pendingPartnerRequestsCount = allProviders.filter(
                  (p) => p.verificationStatus === 'pending'
                ).length;
                const pendingPartnerServicesCount = mergedAllServices.filter(
                  (s) => s.providerId?.startsWith('prv-') && s.status !== 'published'
                ).length;
                if (pendingPartnerRequestsCount === 0 && pendingPartnerServicesCount === 0) return null;
                return (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-bold text-amber-950 dark:text-amber-200 text-sm">
                        Nouvelles demandes à examiner par l&apos;administrateur
                      </p>
                      <p className="text-amber-900 dark:text-amber-300">
                        {pendingPartnerRequestsCount} demande(s) de partenaire en attente ·{' '}
                        {pendingPartnerServicesCount} prestation(s) partenaire(s) en attente de validation avant publication.
                      </p>
                    </div>
                  </div>
                );
              })()}

              {(adminPole === 'finance' || adminPole === 'all') && (
                <>
                  {/* Diagnostic Passerelle Paiements Automatisés (Priorité 4) */}
                  <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                        Encaissement Automatisé &amp; Reçus Signés
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                        {gatewayDiag?.configured
                          ? `Passerelle active : ${gatewayDiag.provider.toUpperCase()}`
                          : 'Mode Mobile Money Manuel Actif (Passerelle en ligne non configurée)'}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {gatewayDiag?.configured
                          ? gatewayDiag.webhookSecretConfigured
                            ? 'Webhook HMAC vérifié côté serveur. Les paiements confirmés débloquent automatiquement le reçu électronique.'
                            : 'Secret webhook non renseigné côté serveur : ajoutez PAYMENT_GATEWAY_WEBHOOK_SECRET pour activer la validation automatique.'
                          : 'Renseignez PAYMENT_GATEWAY_PROVIDER, PAYMENT_GATEWAY_API_KEY et PAYMENT_GATEWAY_WEBHOOK_SECRET côté serveur pour activer Paystack, CinetPay, FedaPay ou Stripe.'}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        gatewayDiag?.configured && gatewayDiag.webhookSecretConfigured
                          ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {gatewayDiag?.configured && gatewayDiag.webhookSecretConfigured
                        ? 'En ligne · Webhook actif'
                        : 'Repli Mobile Money actif'}
                    </span>
                  </section>

                  {/* 10.5 Real Factual Milestones ("Jalons réels" — zero invented goal numbers) */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 tabular-nums">
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Établissements tiers (CI)</span>
                      <strong className="font-mono text-2xl font-bold">
                        {
                          mergedAllServices.filter(
                            (x) =>
                              (x.countryCode || 'CI') === 'CI' &&
                              x.providerId !== 'dir-amaro-services' &&
                              x.dataOrigin !== 'demo_test' &&
                              x.status === 'published'
                          ).length
                        }
                      </strong>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Partenaires AMARO</span>
                      <strong className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                        {verifiedPartnersCount}
                      </strong>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Prestataires inscrits</span>
                      <strong className="font-mono text-2xl font-bold">{allProviders.length}</strong>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Dossiers suivis</span>
                      <strong className="font-mono text-2xl font-bold">{allFolders.length}</strong>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Réservations réelles</span>
                      <strong className="font-mono text-2xl font-bold">{allReservations.length}</strong>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                      <span className="text-xs text-slate-500 block">Avis vérifiés publiés</span>
                      <strong className="font-mono text-2xl font-bold">{approvedReviewsCount}</strong>
                    </div>
                  </div>

                  {/* Tableau de Bord Financier Journalier AMARO (Mission Rémunération & Réservations) */}
                  <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Gestion Financière &amp; Revenus
                    </span>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Tableau de Bord Financier Journalier (AMARO.VOYAGE)
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">Rémunération Totale AMARO</span>
                    <strong className="font-mono text-xl font-bold text-teal-800 dark:text-teal-300">
                      {dailyFinancialReport.totalAmaroRevenue.toLocaleString('fr-FR')} FCFA
                    </strong>
                  </div>
                </div>

                {/* 3 KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 space-y-1">
                    <span className="text-xs font-semibold text-amber-900 dark:text-amber-300 block">
                      {ADMIN_CIRCUIT_A_FEE_LABEL} gagnés (Circuit A)
                    </span>
                    <strong className="font-mono text-2xl font-bold text-amber-950 dark:text-amber-100 block">
                      {dailyFinancialReport.totalCircuitAFees.toLocaleString('fr-FR')} FCFA
                    </strong>
                    <span className="text-xs text-amber-800/80 dark:text-amber-400 block">
                      Formule : 6% + 500f (plafonné à 4 000f) sur catalogue public non conventionné.
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/40 space-y-1">
                    <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300 block">
                      {ADMIN_CIRCUIT_B_COMMISSION_LABEL}s à recevoir (Circuit B)
                    </span>
                    <strong className="font-mono text-2xl font-bold text-emerald-950 dark:text-emerald-100 block">
                      {dailyFinancialReport.totalCircuitBCommissions.toLocaleString('fr-FR')} FCFA
                    </strong>
                    <span className="text-xs text-emerald-800/80 dark:text-emerald-400 block">
                      10% reversés par les partenaires conventionnés après le séjour (en arrière-plan).
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-900/40 space-y-1">
                    <span className="text-xs font-semibold text-teal-900 dark:text-teal-300 block">
                      Frais de dossier reçus
                    </span>
                    <strong className="font-mono text-2xl font-bold text-teal-950 dark:text-teal-100 block">
                      {dailyFinancialReport.totalDossierFees.toLocaleString('fr-FR')} FCFA
                    </strong>
                    <span className="text-xs text-teal-800/80 dark:text-teal-400 block">
                      20 000 FCFA déductibles par dossier de voyage validé.
                    </span>
                  </div>
                </div>

                {/* Table journalière */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-medium">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3 text-center">Réservations</th>
                        <th className="py-2.5 px-3 text-center">Dossiers validés</th>
                        <th className="py-2.5 px-3 text-right">Frais Amaro (Circuit A)</th>
                        <th className="py-2.5 px-3 text-right">Commissions (Circuit B)</th>
                        <th className="py-2.5 px-3 text-right">Frais de dossier</th>
                        <th className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-slate-100">Total journalier</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                      {dailyFinancialReport.dailyRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-4 text-center text-slate-400 italic font-sans">
                            Aucune transaction financière enregistrée pour le moment.
                          </td>
                        </tr>
                      ) : (
                        dailyFinancialReport.dailyRows.map(
                          (row: {
                            date: string;
                            circuitAFeesEarned: number;
                            circuitBCommissionsReceivable: number;
                            dossierFeesReceived: number;
                            reservationsCount: number;
                            dossiersCount: number;
                          }) => {
                          const rowTotal =
                            row.circuitAFeesEarned +
                            row.circuitBCommissionsReceivable +
                            row.dossierFeesReceived;
                          return (
                            <tr key={row.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-3 font-sans font-semibold text-slate-800 dark:text-slate-200">
                                {row.date}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400">
                                {row.reservationsCount}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400">
                                {row.dossiersCount}
                              </td>
                              <td className="py-2.5 px-3 text-right text-amber-700 dark:text-amber-400">
                                {row.circuitAFeesEarned.toLocaleString('fr-FR')} FCFA
                              </td>
                              <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                                {row.circuitBCommissionsReceivable.toLocaleString('fr-FR')} FCFA
                              </td>
                              <td className="py-2.5 px-3 text-right text-teal-700 dark:text-teal-400">
                                {row.dossierFeesReceived.toLocaleString('fr-FR')} FCFA
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-slate-100">
                                {rowTotal.toLocaleString('fr-FR')} FCFA
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Jalons d'ouverture commerciale du Propriétaire (calculés en direct) */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Gouvernance &amp; Pré-lancement
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Les 6 Jalons du Propriétaire (AMARO.VOYAGE)
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 font-mono">
                    Calculé en temps réel sur la base
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">1. Catalogue initial</strong>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">175 / 175</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      172 établissements tiers réels + 3 offres conciergerie AMARO.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">2. Conventions partenaires</strong>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">
                        {verifiedPartnersCount} vérifié(s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Convention 8 clauses à signer avec chaque prestataire partenaire.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">3. Coordination &amp; Frais</strong>
                      <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold">
                        {allFolders.length} dossier(s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Frais de dossier 20 000 FCFA déductibles du total final après validation.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">4. Gouvernance &amp; Accès</strong>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                        {adminsList.length} admin(s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Accès sécurisés, 2FA obligatoire, audit logs conservés.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">5. Documents légaux</strong>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">
                        {Object.values(platformContents).filter((c) => c.ownerValidated).length} / {contentSlugs.length} validés
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Textes complets publiés côté client ; à faire valider par un juriste côté tableau de bord administrateur.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">6. Encaissement &amp; Domaine</strong>
                      <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold">
                        Mode manuel actif
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Validation manuelle Wave / Orange Money / MTN opérationnelle ; validation juridique externe &amp; domaine amaro.voyage à finaliser.
                    </p>
                  </div>
                </div>

                {missingAdminRequiredFields.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Avertissement Administrateur uniquement — Champs obligatoires encore vides ({missingAdminRequiredFields.length}) :
                      </span>
                    </p>
                    <p>
                      {missingAdminRequiredFields.join(' · ')}. Complétez ces champs dans le formulaire ci-dessous (les clients ne voient jamais cet avertissement).
                    </p>
              </div>
                )}
              </div>
                </>
              )}

              {/* BLOC 2 & LOT 1: Dossier Fees Queue + Notifications & Deadlines Control */}
              {(adminPole === 'urgent' ||
                adminPole === 'finance' ||
                adminPole === 'comms' ||
                adminPole === 'all') && (
              <div
                className={
                  adminPole === 'all'
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
                    : 'space-y-6'
                }
              >
                {(adminPole === 'urgent' || adminPole === 'finance' || adminPole === 'all') && (
                <section className={`${adminPole === 'all' ? 'lg:col-span-6 ' : ''}p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold">
                      Frais de dossier &amp; Remboursements manuels ({feeQueueFolders.length})
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Vérifiez manuellement la réception Mobile Money avant d’autoriser l’envoi des demandes prestataires. Les dossiers infructueux nécessitant un remboursement manuel sont signalés ici.
                  </p>
                  {feeQueueFolders.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aucun dossier en attente de vérification de frais ou de remboursement manuel.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {feeQueueFolders.map((f) => (
                        <div
                          key={f.id}
                          className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs"
                        >
                          <div className="flex justify-between gap-2">
                            <strong>{f.title}</strong>
                            <span className="font-mono text-xs text-amber-700 dark:text-amber-400">
                              {f.dossierFeeStatus || f.status}
                            </span>
                          </div>
                          <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
                            Réf MoMo : <strong>{f.dossierTxRef || '—'}</strong> · Payeur :{' '}
                            {f.dossierPayerName || '—'} ({f.dossierPayerPhone || '—'}) · Montant :{' '}
                            {f.dossierFeeAmountXof ?? 20000} FCFA
                          </p>
                          {f.manualRefundRequired && (
                            <p className="text-red-700 dark:text-red-400 font-semibold">
                              Remboursement manuel requis : {f.manualRefundReason || 'Indisponibilité globale'}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 items-center pt-1">
                            <button
                              type="button"
                              disabled={verifyingFeeFolderId === f.id}
                              onClick={() => void handleVerifyDossierFee(f.id, 'approve')}
                              className="min-h-[44px] px-3 py-1 font-semibold text-white bg-emerald-700 rounded-lg"
                            >
                              Valider les frais reçus
                            </button>
                            <input
                              type="text"
                              value={feeRejectReasonByFolder[f.id] || ''}
                              onChange={(e) =>
                                setFeeRejectReasonByFolder((p) => ({
                                  ...p,
                                  [f.id]: e.target.value,
                                }))
                              }
                              placeholder="Motif si refus..."
                              className="min-h-[44px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={verifyingFeeFolderId === f.id}
                              onClick={() => void handleVerifyDossierFee(f.id, 'reject')}
                              className="min-h-[44px] px-3 py-1 font-semibold text-red-700 bg-red-100 rounded-lg"
                            >
                              Refuser
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                )}

                {/* Lot 1.1 & 1.2: Unified Notification Layer Status + On-Demand Deadlines */}
                {(adminPole === 'comms' || adminPole === 'all') && (
                <section className={`${adminPole === 'all' ? 'lg:col-span-6 ' : ''}p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold">
                      Canaux de Notification &amp; Délais de Réponse (Lot 1)
                    </h3>
                    <button
                      type="button"
                      disabled={evaluatingDeadlines}
                      onClick={() => void handleEvaluateDeadlinesNow()}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {evaluatingDeadlines
                          ? 'Vérification...'
                          : 'Évaluer délais & relances maintenant'}
                      </span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-500">
                    Exécution honnête à la demande (ou via un planificateur externe branché par vos soins sur <code className="font-mono">POST /api/amaro/admin/evaluate-deadlines</code>). Les canaux externes sans clé API affichent le statut réel « canal non configuré ».
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                    {(['in_app', 'email', 'sms', 'whatsapp'] as const).map((ch) => {
                      const info = notifChannels[ch];
                      const active = ch === 'in_app' || info?.configured;
                      const modeLabel =
                        ch === 'in_app'
                          ? 'Temps réel'
                          : info?.providerMode === 'brevo_api'
                          ? 'Brevo API'
                          : info?.providerMode === 'resend_api'
                          ? 'Resend API'
                          : info?.providerMode === 'twilio_api'
                          ? 'Twilio SMS'
                          : info?.providerMode === 'meta_cloud_api'
                          ? 'Meta Cloud API'
                          : info?.providerMode === 'https_webhook'
                          ? 'Webhook HTTPS'
                          : info?.providerMode === 'custom_hook'
                          ? 'Connecteur actif'
                          : 'Non configuré';
                      return (
                        <div
                          key={ch}
                          className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                        >
                          <span className="block font-bold uppercase">{ch}</span>
                          <span
                            className={`block ${
                              active
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {active ? 'Actif' : 'Non configuré'}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            {modeLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Admin Quick External Channel Test */}
                  <form
                    onSubmit={(e) => void handleTestNotificationChannel(e)}
                    className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Tester un canal externe en direct
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={testNotifChannel}
                        onChange={(e) =>
                          setTestNotifChannel(e.target.value as 'email' | 'sms' | 'whatsapp')
                        }
                        className="min-h-[40px] px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                      >
                        <option value="email">E-mail</option>
                        <option value="sms">SMS</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                      <input
                        type="text"
                        value={testNotifDest}
                        onChange={(e) => setTestNotifDest(e.target.value)}
                        placeholder={
                          testNotifChannel === 'email'
                            ? 'destinataire@exemple.com'
                            : '+2250700000000'
                        }
                        className="flex-1 min-w-[180px] min-h-[40px] px-3 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="submit"
                        disabled={testingNotif || !testNotifDest.trim()}
                        className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-lg disabled:opacity-50"
                      >
                        {testingNotif ? 'Envoi...' : 'Envoyer un test'}
                      </button>
                    </div>
                    {testNotifResult && (
                      <p className="text-[11px] text-slate-700 dark:text-slate-300">
                        {testNotifResult}
                      </p>
                    )}
                  </form>

                  {deadlineSummary && (
                    <p className="p-2.5 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 rounded-xl text-xs text-teal-900 dark:text-teal-200">
                      {deadlineSummary}
                    </p>
                  )}

                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {loadingNotifIssues ? (
                      <p className="text-xs text-slate-500">Chargement du journal des canaux...</p>
                    ) : (recentNotifDispatches.length > 0 ? recentNotifDispatches : notifIssues).length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Aucune trace d’envoi multi-canal enregistrée pour le moment.
                      </p>
                    ) : (
                      (recentNotifDispatches.length > 0 ? recentNotifDispatches : notifIssues)
                        .slice(0, 15)
                        .map((n) => {
                          const canRetry =
                            n.channel !== 'in_app' &&
                            (n.status === 'failed' ||
                              n.status === 'channel_unconfigured' ||
                              n.status === 'created');
                          const linkedFolder = n.folderId
                            ? allFolders.find((f) => f.id === n.folderId)
                            : undefined;
                          const linkedRes = n.reservationId
                            ? allReservations.find((r) => r.id === n.reservationId)
                            : undefined;
                          const rawPhone =
                            linkedFolder?.dossierPayerPhone ||
                            (linkedRes
                              ? mergedAllServices.find((s) => s.id === linkedRes.serviceId)
                                  ?.contactWhatsapp ||
                                mergedAllServices.find((s) => s.id === linkedRes.serviceId)
                                  ?.contactPhone
                              : '') ||
                            '';
                          const waDigits = rawPhone.replace(/[^0-9]/g, '');
                          const waBody = `AMARO.VOYAGE — ${n.title}\n${n.summary || ''}`.trim();
                          const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(
                            waBody
                          )}`;
                          return (
                            <div
                              key={n.id}
                              className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate">
                                  <strong className="uppercase">[{n.channel}]</strong> {n.title}
                                </p>
                                {n.summary && (
                                  <p className="text-[11px] text-slate-500 truncate">{n.summary}</p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <span
                                  className={`font-mono ${
                                    n.status === 'sent'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : n.status === 'failed'
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {n.status}
                                </span>
                                {canRetry && (
                                  <>
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 rounded-md border border-emerald-300 dark:border-emerald-800"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Envoyer par WhatsApp</span>
                                    </a>
                                    <button
                                      type="button"
                                      disabled={retryingDispatchId === n.id}
                                      onClick={() => void handleRetryNotificationDispatch(n.id)}
                                      className="px-2 py-1 text-[11px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 rounded-md border border-amber-300 dark:border-amber-800"
                                    >
                                      {retryingDispatchId === n.id ? '...' : 'Relancer'}
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>
                </section>
                )}
              </div>
              )}

              {/* Extended System Settings BJ (Single Unified Save Handler) */}
              {(adminPole === 'governance' || adminPole === 'all') && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingSettings(true);
                  try {
                    await onAdminSaveExtendedSettings({
                      commissionPercent: Math.max(0, Math.min(100, partnerMarginPct)),
                      partnerMarginPercent: Math.max(0, Math.min(100, partnerMarginPct)),
                      directoryMarginPercent: Math.max(0, Math.min(100, directoryMarginPct)),
                      serviceFeeFlat: Math.max(0, flatFee),
                      taxPercent: Math.max(0, Math.min(100, taxPct)),
                      dossierFeeXof: Math.max(0, dossierFeeXof),
                      providerResponseHours: providerRespHours,
                      minAdvanceHours: Math.max(0, Math.round(minAdvanceHours)),
                      dossierFeeDeadlineHours: Math.max(1, Math.round(dossierFeeDeadlineHours)),
                      maxVisitsCityChangeDay: maxVisitsChange,
                      maxVisitsSameCityDay: maxVisitsSame,
                      localContributionPercent: localContribPct,
                      localContributionLabel: localContribLabel.trim(),
                      amaroMobileMoneyNumber:
                        momoNumber.trim() ||
                        waveNumber.trim() ||
                        orangeMoneyNumber.trim() ||
                        mtnMoneyNumber.trim(),
                      amaroMobileMoneyHolder: momoHolder.trim(),
                      amaroWhatsappNumber: waSupport.trim(),
                      financialRetentionDuration: retentionDuration.trim() || '5 ans',
                      legalCompanyName: legalCompanyName.trim(),
                      legalRccm: legalRccm.trim(),
                      legalIfu: legalIfu.trim(),
                      legalAddress: legalAddress.trim(),
                      legalContact: legalContact.trim(),
                      waveNumber: waveNumber.trim(),
                      orangeMoneyNumber: orangeMoneyNumber.trim(),
                      mtnMoneyNumber: mtnMoneyNumber.trim(),
                      vaultKeyConfirmedByOwner: vaultKeyConfirmed,
                      includeDemoData: includeDemo,
                      // C2: Paramètres des frais de service Circuit A & TVA
                      amaroFeePercent: Math.max(0, Math.min(100, amaroFeePercent)),
                      amaroFeeFixed: Math.max(0, amaroFeeFixed),
                      amaroFeeCap: Math.max(0, amaroFeeCap),
                      amaroFeeRounding: Math.max(1, amaroFeeRounding),
                      tvaActive,
                      tvaRate: Math.max(0, Math.min(100, tvaRate)),
                    });
                  } finally {
                    setSavingSettings(false);
                  }
                }}
                className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5"
              >
                <div>
                  <h3 className="font-display text-lg font-bold">
                    Identité Légale, Numéros Mobile Money, Circuits A/B &amp; Règles d’Itinéraire
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configuration de l’identité juridique, des numéros d’encaissement Wave / Orange Money / MTN, des plafonds et de la conformité.
                  </p>
                </div>

                {missingAdminRequiredFields.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200">
                    <strong>Champs administrateur obligatoires à compléter :</strong>{' '}
                    {missingAdminRequiredFields.join(', ')}.
                  </div>
                )}

                {/* Bloc 1: Rémunération Circuit A (Frais de service) & Circuit B (Commission) */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-teal-600" />
                      Rémunération &amp; Frais de Service (C2)
                    </span>
                    <span className="text-xs text-slate-500">
                      Circuit A (Non conventionné) &amp; Circuit B (Partenaire 10%)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Circuit A — Pourcentage (%)
                      </label>
                      <NumericField
                        min={0}
                        max={100}
                        step={0.1}
                        value={amaroFeePercent}
                        onValueChange={(v) => setAmaroFeePercent(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Défaut propriétaire : 6 %</span>
                    </div>

                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Circuit A — Montant fixe (FCFA)
                      </label>
                      <NumericField
                        min={0}
                        value={amaroFeeFixed}
                        onValueChange={(v) => setAmaroFeeFixed(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Défaut propriétaire : 500 FCFA</span>
                    </div>

                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Circuit A — Plafond max (FCFA)
                      </label>
                      <NumericField
                        min={0}
                        value={amaroFeeCap}
                        onValueChange={(v) => setAmaroFeeCap(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Défaut propriétaire : 4 000 FCFA</span>
                    </div>

                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Circuit A — Arrondi sup. (FCFA)
                      </label>
                      <NumericField
                        min={1}
                        value={amaroFeeRounding}
                        onValueChange={(v) => setAmaroFeeRounding(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Défaut : 100 FCFA supérieur</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Circuit B — Commission partenaire (%)
                      </label>
                      <NumericField
                        min={0}
                        max={100}
                        step={0.1}
                        value={partnerMarginPct}
                        onValueChange={(v) => setPartnerMarginPct(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Reversée en arrière-plan (10%)</span>
                    </div>

                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        TVA réservée à l'État (%)
                      </label>
                      <NumericField
                        min={0}
                        max={100}
                        step={0.1}
                        value={tvaRate}
                        onValueChange={(v) => setTvaRate(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Actuellement 0% (non assujetti)</span>
                    </div>

                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Frais de dossier réservation (FCFA)
                      </label>
                      <NumericField
                        min={0}
                        value={dossierFeeXof}
                        onValueChange={(v) => setDossierFeeXof(v)}
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <span className="text-xs text-slate-400">Déductible du total final (20 000 FCFA)</span>
                    </div>
                  </div>
                </div>

                {/* Bloc 2: Logistique & Règles de visite */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                  <div>
                    <label className="block text-xs mb-1">Délai min avant départ (h)</label>
                    <NumericField
                      min={0}
                      max={720}
                      value={minAdvanceHours}
                      onValueChange={(v) => setMinAdvanceHours(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <span className="text-xs text-slate-400">Défaut : 72 h (sinon URGENT)</span>
                  </div>
                  <div>
                    <label className="block text-xs mb-1">Expiration frais non payés (h)</label>
                    <NumericField
                      min={1}
                      max={336}
                      value={dossierFeeDeadlineHours}
                      onValueChange={(v) => setDossierFeeDeadlineHours(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <span className="text-xs text-slate-400">Défaut : 48 h</span>
                  </div>
                  <div>
                    <label className="block text-xs mb-1">Délai réponse défaut (h)</label>
                    <NumericField
                      min={2}
                      max={168}
                      value={providerRespHours}
                      onValueChange={(v) => setProviderRespHours(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">
                      Visites max (changement ville)
                    </label>
                    <NumericField
                      min={0}
                      max={6}
                      value={maxVisitsChange}
                      onValueChange={(v) => setMaxVisitsChange(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <span className="text-xs text-slate-400">Défaut : 1 visite</span>
                  </div>
                  <div>
                    <label className="block text-xs mb-1">Visites max (même ville)</label>
                    <NumericField
                      min={1}
                      max={6}
                      value={maxVisitsSame}
                      onValueChange={(v) => setMaxVisitsSame(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <span className="text-xs text-slate-400">Défaut : 2 visites</span>
                  </div>
                  <div>
                    <label className="block text-xs mb-1">
                      Contribution locale (%, 0 = désactivée)
                    </label>
                    <NumericField
                      min={0}
                      max={20}
                      step={0.1}
                      value={localContribPct}
                      onValueChange={(v) => setLocalContribPct(v)}
                      className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Identité légale de l’opérateur &amp; Numéros Mobile Money AMARO (visibles uniquement une fois renseignés)
                    </span>
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">
                      Textes légaux : à faire valider par un juriste
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Dénomination sociale *
                      </label>
                      <input
                        type="text"
                        value={legalCompanyName}
                        onChange={(e) => setLegalCompanyName(e.target.value)}
                        placeholder="Ex : AMARO VOYAGE SARL"
                        className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro RCCM *
                      </label>
                      <input
                        type="text"
                        value={legalRccm}
                        onChange={(e) => setLegalRccm(e.target.value)}
                        placeholder="Ex : CI-ABJ-..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro IFU / NCC *
                      </label>
                      <input
                        type="text"
                        value={legalIfu}
                        onChange={(e) => setLegalIfu(e.target.value)}
                        placeholder="Identifiant fiscal"
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs mb-1 font-medium">
                        Adresse du siège social *
                      </label>
                      <input
                        type="text"
                        value={legalAddress}
                        onChange={(e) => setLegalAddress(e.target.value)}
                        placeholder="Quartier, commune, ville, Côte d’Ivoire"
                        className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Contact officiel (e-mail / tél.) *
                      </label>
                      <input
                        type="text"
                        value={legalContact}
                        onChange={(e) => setLegalContact(e.target.value)}
                        placeholder="contact@... / +225 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro Wave AMARO *
                      </label>
                      <input
                        type="text"
                        value={waveNumber}
                        onChange={(e) => setWaveNumber(e.target.value)}
                        placeholder="+225 07 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro Orange Money AMARO *
                      </label>
                      <input
                        type="text"
                        value={orangeMoneyNumber}
                        onChange={(e) => setOrangeMoneyNumber(e.target.value)}
                        placeholder="+225 07 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro MTN Money AMARO *
                      </label>
                      <input
                        type="text"
                        value={mtnMoneyNumber}
                        onChange={(e) => setMtnMoneyNumber(e.target.value)}
                        placeholder="+225 05 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Titulaire Mobile Money *
                      </label>
                      <input
                        type="text"
                        value={momoHolder}
                        onChange={(e) => setMomoHolder(e.target.value)}
                        placeholder="Nom officiel du compte"
                        className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro Mobile Money générique (secours)
                      </label>
                      <input
                        type="text"
                        value={momoNumber}
                        onChange={(e) => setMomoNumber(e.target.value)}
                        placeholder="+225 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Numéro WhatsApp Support AMARO *
                      </label>
                      <input
                        type="text"
                        value={waSupport}
                        onChange={(e) => setWaSupport(e.target.value)}
                        placeholder="+225 ..."
                        className="w-full min-h-[44px] px-3 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1 font-medium">
                        Durée conservation comptable
                      </label>
                      <input
                        type="text"
                        value={retentionDuration}
                        onChange={(e) => setRetentionDuration(e.target.value)}
                        placeholder="5 ans"
                        className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vaultKeyConfirmed}
                      onChange={(e) => setVaultKeyConfirmed(e.target.checked)}
                    />
                    <span>
                      <strong>7.2 Clé de chiffrement dédiée confirmée en production</strong> (tant que décoché, le coffre d’identité affiche « Fonction en test : n’envoyez pas de vraie pièce d’identité » et refuse l’envoi).
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeDemo}
                      onChange={(e) => setIncludeDemo(e.target.checked)}
                    />
                    <span>5.8 Afficher les fiches de démonstration technique dans le catalogue</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
                >
                  {savingSettings
                    ? 'Application...'
                    : 'Enregistrer les paramètres de la plateforme'}
                </button>
              </form>
              )}

              {/* C2.3: Simulateur en lecture seule des frais de service Amaro */}
              {(adminPole === 'finance' || adminPole === 'all') && (
              <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
                      <Sparkles className="w-4 h-4" />
                      <span>Simulateur Frais de Service Amaro — Circuit A (C2.3, Lecture Seule)</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Calcul sur 4 Prix de Référence
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 font-mono">
                    Formule : {amaroFeePercent}% + {amaroFeeFixed} FCFA (Plafond : {amaroFeeCap} FCFA, Arrondi : {amaroFeeRounding} FCFA)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3">Prix prestataire</th>
                        <th className="p-3">Frais de service Amaro</th>
                        <th className="p-3">Montant total affiché</th>
                        <th className="p-3">Part réelle des frais</th>
                        <th className="p-3">Formule / Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                      {simulateCircuitAFees([20000, 50000, 100000, 300000], {
                        percentRate: amaroFeePercent / 100,
                        fixedAmount: amaroFeeFixed,
                        capAmount: amaroFeeCap,
                        roundingStep: amaroFeeRounding,
                      }).map((row) => (
                        <tr key={row.providerPriceXof} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                            {row.providerPriceXof.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="p-3 text-teal-700 dark:text-teal-400 font-bold">
                            + {row.amaroFeeXof.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="p-3 text-slate-900 dark:text-slate-100 font-bold">
                            {row.totalPriceXof.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="p-3 text-slate-600 dark:text-slate-400">
                            {row.effectiveFeePercent.toFixed(2)} %
                          </td>
                          <td className="p-3 text-xs font-sans text-slate-500">
                            {row.capped ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                                Plafonné au maximum ({amaroFeeCap.toLocaleString('fr-FR')} FCFA)
                              </span>
                            ) : (
                              <span className="text-slate-500">
                                {amaroFeePercent}% + {amaroFeeFixed} FCFA (arrondi {amaroFeeRounding}f)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-slate-500 italic">
                  Note : L'affichage au voyageur indique toujours la transparence stricte : « Prix prestataire : X + Frais de service Amaro : Y = Total : Z ». Le mot « Taxes » seul n'est jamais employé (réservé à l'État).
                </p>
              </section>
              )}

              {/* Tableau de Gestion Multi-Pays & Modification en Lot du Catalogue (Admin uniquement) */}
              {(adminPole === 'catalogue' || adminPole === 'all') && (
                <>
              <section className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 font-bold">
                      <FolderKanban className="w-4 h-4" />
                      <span>Tableau de gestion des prestations par pays et ville</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Gestion complète du catalogue ({tableCountryServices.length} fiches — {tableCountryDef.nameFr})
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={tableCountryCode}
                      onChange={(e) => {
                        setTableCountryCode(e.target.value);
                        setTableCityFilter('all');
                        setSelectedServiceIds([]);
                      }}
                      aria-label="Choisir le pays dans le tableau admin"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      {COUNTRIES_REGISTRY.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.nameFr} ({c.code}) —{' '}
                          {getEffectiveCountryState(c.code, countryStates) === 'ouvert'
                            ? 'Ouvert'
                            : 'En préparation'}
                        </option>
                      ))}
                    </select>

                    {onAdminPreviewCountry && (
                      <button
                        type="button"
                        onClick={() => onAdminPreviewCountry(tableCountryCode)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Aperçu Admin</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setTableModalState({
                          isOpen: true,
                          mode: 'edit',
                          item: null,
                          cityId:
                            tableCityFilter !== 'all'
                              ? tableCityFilter
                              : tableCountryDef.cities[0]?.id || 'abidjan',
                        })
                      }
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#0B192C] dark:bg-amber-400 text-white dark:text-slate-950"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        Ajouter une prestation
                        {tableCityFilter !== 'all' ? ` (${tableCityFilter})` : ''}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Compteurs par ville */}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTableCityFilter('all')}
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg font-semibold border ${
                      tableCityFilter === 'all'
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Toutes les villes ({tableCountryServices.length})
                  </button>
                  {Array.from(
                    new Set([
                      ...tableCountryDef.cities.map((c) => c.id),
                      ...Object.keys(tableCityCounts),
                    ])
                  ).map((cid) => {
                    const cityObj = tableCountryDef.cities.find((c) => c.id === cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() =>
                          setTableCityFilter((prev) => (prev === cid ? 'all' : cid))
                        }
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg font-semibold border ${
                          tableCityFilter === cid
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cityObj?.name || cid} ({tableCityCounts[cid] || 0})
                      </button>
                    );
                  })}
                </div>

                {/* Filtres statut + recherche */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {(
                    [
                      {
                        id: 'all',
                        label: `Toutes (${tableCountryServices.length})`,
                      },
                      {
                        id: 'to_verify',
                        label: `À vérifier (${
                          tableCountryServices.filter(
                            (s) => s.verificationStatus !== 'verified'
                          ).length
                        })`,
                      },
                      {
                        id: 'no_photo',
                        label: `Sans photo (${
                          tableCountryServices.filter((s) => !s.customPhotoUrl?.trim())
                            .length
                        })`,
                      },
                      {
                        id: 'no_price',
                        label: `Sans prix (${
                          tableCountryServices.filter(
                            (s) => s.priceKnown === false || Number(s.priceAmount || 0) <= 0
                          ).length
                        })`,
                      },
                      {
                        id: 'hidden',
                        label: `Masquées (${
                          tableCountryServices.filter((s) => s.status !== 'published')
                            .length
                        })`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTableStatusFilter(f.id)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg font-semibold border ${
                        tableStatusFilter === f.id
                          ? 'bg-[#0B192C] text-white border-[#0B192C] dark:bg-amber-400 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Rechercher titre, ville, adresse..."
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>
                </div>

                {/* Barre d'actions en lot */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="min-h-[44px] inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        tableFilteredServices.length > 0 &&
                        tableFilteredServices.every((s) => selectedServiceIds.includes(s.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedServiceIds(tableFilteredServices.map((s) => s.id));
                        } else {
                          setSelectedServiceIds([]);
                        }
                      }}
                      className="w-4 h-4"
                    />
                    <span>
                      Sélectionner les {tableFilteredServices.length} fiche(s) filtrées (
                      {selectedServiceIds.length} cochée(s))
                    </span>
                  </label>

                  {onAdminBatchCatalogueAction && selectedServiceIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={async () => {
                          setBatchBusy(true);
                          try {
                            const ok = await onAdminBatchCatalogueAction(
                              selectedServiceIds,
                              'hide'
                            );
                            if (ok !== false) setSelectedServiceIds([]);
                          } finally {
                            setBatchBusy(false);
                          }
                        }}
                        className="min-h-[44px] px-3 py-1.5 font-semibold rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      >
                        Masquer la sélection
                      </button>
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={async () => {
                          setBatchBusy(true);
                          try {
                            const ok = await onAdminBatchCatalogueAction(
                              selectedServiceIds,
                              'show'
                            );
                            if (ok !== false) setSelectedServiceIds([]);
                          } finally {
                            setBatchBusy(false);
                          }
                        }}
                        className="min-h-[44px] px-3 py-1.5 font-semibold rounded-lg bg-teal-700 text-white"
                      >
                        Afficher la sélection
                      </button>
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={async () => {
                          setBatchBusy(true);
                          try {
                            const ok = await onAdminBatchCatalogueAction(
                              selectedServiceIds,
                              'mark_verified'
                            );
                            if (ok !== false) setSelectedServiceIds([]);
                          } finally {
                            setBatchBusy(false);
                          }
                        }}
                        className="min-h-[44px] px-3 py-1.5 font-semibold rounded-lg bg-emerald-700 text-white"
                      >
                        Marquer vérifié
                      </button>
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={async () => {
                          setBatchBusy(true);
                          try {
                            const ok = await onAdminBatchCatalogueAction(
                              selectedServiceIds,
                              'mark_to_confirm'
                            );
                            if (ok !== false) setSelectedServiceIds([]);
                          } finally {
                            setBatchBusy(false);
                          }
                        }}
                        className="min-h-[44px] px-3 py-1.5 font-semibold rounded-lg bg-amber-600 text-white"
                      >
                        Marquer à vérifier
                      </button>
                    </div>
                  )}
                </div>

                {/* Liste / Tableau des fiches */}
                <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
                  {tableFilteredServices.length === 0 ? (
                    <p className="p-6 text-center text-slate-500">
                      Aucune prestation ne correspond aux filtres sélectionnés.
                    </p>
                  ) : (
                    tableFilteredServices.map((item) => {
                      const isChecked = selectedServiceIds.includes(item.id);
                      const hasPhoto = Boolean(item.customPhotoUrl?.trim());
                      const hasSource = Boolean(item.sourceUrl?.trim() || item.photoSource?.trim());
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedServiceIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((x) => x !== item.id)
                                    : [...prev, item.id]
                                )
                              }
                              aria-label={`Sélectionner ${item.title}`}
                              className="mt-1 w-4 h-4 shrink-0"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <strong className="text-sm text-slate-900 dark:text-slate-100">
                                  {item.title}
                                </strong>
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    item.status === 'published'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  }`}
                                >
                                  {item.status === 'published' ? 'Publiée' : `Masquée (${item.status})`}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    item.verificationStatus === 'verified'
                                      ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  }`}
                                >
                                  {item.verificationStatus === 'verified' ? 'Vérifié' : 'À vérifier'}
                                </span>
                              </div>
                              <p className="text-slate-500">
                                <span className="capitalize font-semibold">{item.cityId}</span> ·{' '}
                                {t.categories[item.category]} ·{' '}
                                <span className="font-mono">
                                  {item.priceKnown !== false && item.priceAmount > 0
                                    ? `${Number(item.priceAmount).toLocaleString('fr-FR')} ${item.currency}`
                                    : 'Sans prix / sur demande'}
                                </span>{' '}
                                ·{' '}
                                <span className={hasPhoto ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                                  {hasPhoto ? 'Avec photo' : 'Sans photo'}
                                </span>
                                {hasSource ? ' · Source enregistrée' : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setTableModalState({ isOpen: true, mode: 'edit', item })
                              }
                              className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg bg-[#0B192C] text-white"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Modifier</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTableModalState({ isOpen: true, mode: 'price', item })
                              }
                              className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>Prix</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTableModalState({ isOpen: true, mode: 'photo', item })
                              }
                              className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Photo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onAdminUpsertCatalogueService({
                                  serviceId: item.id,
                                  providerId: item.providerId,
                                  countryCode: item.countryCode || tableCountryCode,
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
                                  status: item.status === 'published' ? 'draft' : 'published',
                                  imageKey: item.imageKey || 'photo_a_ajouter',
                                })
                              }
                              className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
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
                            {onAdminDeleteCatalogueService && (
                              <button
                                type="button"
                                onClick={() => setTableDeleteConfirmItem(item)}
                                className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Supprimer</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Admin Catalogue Manager (/services/{serviceId}) */}
              <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
                      <FolderKanban className="w-4 h-4" />
                      <span>
                        Éditeur direct d’une fiche (/services/&#123;serviceId&#125;)
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Créer ou surcharger une fiche (tarif, photo réelle vérifiée, site sacré réservé Admin)
                    </h3>
                  </div>

                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const pickedId = e.target.value;
                      if (!pickedId) return;
                      const found = mergedAllServices.find((x) => x.id === pickedId);
                      if (found) loadItemIntoAdminEditor(found);
                    }}
                    className="min-h-[44px] max-w-xs px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  >
                    <option value="">
                      Charger une fiche ({admCountryCode} —{' '}
                      {
                        mergedAllServices.filter(
                          (x) => (x.countryCode || 'CI') === admCountryCode
                        ).length
                      }
                      )...
                    </option>
                    {mergedAllServices
                      .filter((x) => (x.countryCode || 'CI') === admCountryCode)
                      .map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.title} ({it.cityId})
                        </option>
                      ))}
                  </select>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingAdminSrv(true);
                    try {
                      const ok = await onAdminUpsertCatalogueService({
                        serviceId: admSrvId.trim() || undefined,
                        providerId:
                          admProvId.trim() || `dir-admin-${admCountryCode.toLowerCase()}`,
                        countryCode: admCountryCode,
                        title: admTitle.trim(),
                        category: admCategory,
                        cityId: admCity,
                        address: admAddress.trim(),
                        description: admDesc.trim(),
                        priceAmount: Math.max(0, Number(admPrice) || 0),
                        priceKnown: admPriceKnown,
                        durationMinutes: Math.max(0, Math.round(admDuration)),
                        capacity: Math.max(1, Math.round(admCapacity)),
                        dataOrigin: admOrigin,
                        verificationStatus: admVerif,
                        status: admStatus,
                        imageKey: admImgKey,
                        customPhotoUrl: admCustomPhotoUrl.trim(),
                        photoVerified: admPhotoVerified,
                        photoSource: admPhotoSource.trim(),
                        sourceUrl: admSourceUrl.trim(),
                        sourceName: admSourceName.trim(),
                        verifiedAt: admVerifiedAt.trim(),
                        isSacredOrCeremonial: admSacred,
                        sacredNotice: admSacredNotice.trim(),
                        providerResponseHours: Math.max(2, Math.round(admRespHours)),
                      });
                      if (ok !== false) {
                        setAdmSrvId('');
                        setAdmTitle('');
                        setAdmAddress('');
                        setAdmDesc('');
                        setAdmPhotoSource('');
                        setAdmSourceUrl('');
                      }
                    } finally {
                      setSavingAdminSrv(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                    <select
                      value={admCountryCode}
                      onChange={(e) => {
                        const next = e.target.value;
                        setAdmCountryCode(next);
                        const firstCity =
                          COUNTRIES_REGISTRY.find((c) => c.code === next)?.cities[0]?.id;
                        if (firstCity) setAdmCity(firstCity);
                      }}
                      aria-label="Pays de la fiche"
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      {COUNTRIES_REGISTRY.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.nameFr} ({c.code})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={admSrvId}
                      onChange={(e) => setAdmSrvId(e.target.value)}
                      placeholder="ID fiche (vide = auto)"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <input
                      type="text"
                      value={admProvId}
                      onChange={(e) => setAdmProvId(e.target.value)}
                      required
                      placeholder="ID prestataire"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <input
                      type="text"
                      value={admTitle}
                      onChange={(e) => setAdmTitle(e.target.value)}
                      required
                      minLength={2}
                      maxLength={155}
                      placeholder="Nom de l'établissement / site"
                      className="sm:col-span-2 min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <select
                      value={admCategory}
                      onChange={(e) => setAdmCategory(e.target.value as ServiceCategory)}
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t.categories[c]}
                        </option>
                      ))}
                    </select>

                    <select
                      value={admCity}
                      onChange={(e) => setAdmCity(e.target.value)}
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      {admCountryCities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                      {!admCountryCities.some((c) => c.id === admCity) && admCity && (
                        <option value={admCity}>{admCity}</option>
                      )}
                    </select>

                    <select
                      value={admOrigin}
                      onChange={(e) => setAdmOrigin(e.target.value as DataOriginType)}
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      <option value="public_directory">Recensé, non vérifié (Circuit A)</option>
                      <option value="verified_partner">Partenaire AMARO (Circuit B)</option>
                      <option value="pending_verification">En attente validation</option>
                      <option value="demo_test">Démo Test</option>
                    </select>

                    <select
                      value={admVerif}
                      onChange={(e) => setAdmVerif(e.target.value as VerificationLevel)}
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      <option value="verified">Vérifié</option>
                      <option value="partially_verified">Partiellement vérifié</option>
                      <option value="to_confirm">À confirmer</option>
                    </select>

                    <select
                      value={admStatus}
                      onChange={(e) =>
                        setAdmStatus(e.target.value as 'published' | 'draft' | 'archived')
                      }
                      className="min-h-[44px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      <option value="published">Publié</option>
                      <option value="draft">Brouillon (Masqué)</option>
                      <option value="archived">Archivé (Masqué)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                    <input
                      type="text"
                      value={admAddress}
                      onChange={(e) => setAdmAddress(e.target.value)}
                      required
                      maxLength={230}
                      placeholder="Adresse / Quartier vérifiable"
                      className="sm:col-span-2 min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <NumericField
                      min={0}
                      value={admPrice}
                      onValueChange={(v) => setAdmPrice(v)}
                      placeholder="Tarif"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={admPriceKnown}
                        onChange={(e) => setAdmPriceKnown(e.target.checked)}
                      />
                      <span>Tarif public confirmé</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select
                      value={admImgKey}
                      onChange={(e) => setAdmImgKey(e.target.value)}
                      className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      <option value="photo_a_ajouter">Aucune (Photo à ajouter)</option>
                      {Object.entries(EDITORIAL_IMAGES).map(([k, v]) => (
                        <option key={k} value={k}>
                          Illustration : {v.alt.slice(0, 44)}...
                        </option>
                      ))}
                    </select>
                    <NumericField
                      min={0}
                      value={admDuration}
                      onValueChange={(v) => setAdmDuration(v)}
                      placeholder="Durée min"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <NumericField
                      min={1}
                      value={admCapacity}
                      onValueChange={(v) => setAdmCapacity(v)}
                      placeholder="Capacité"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <NumericField
                      min={2}
                      max={168}
                      value={admRespHours}
                      onValueChange={(v) => setAdmRespHours(v)}
                      placeholder="Délai réponse (h)"
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  {/* 5.4 Photo réelle vérifiée + lien d'origine */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-1">
                    <input
                      type="url"
                      value={admCustomPhotoUrl}
                      onChange={(e) => setAdmCustomPhotoUrl(e.target.value)}
                      placeholder="URL photo propre à l'établissement (optionnel)"
                      className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <input
                      type="url"
                      value={admSourceUrl}
                      onChange={(e) => setAdmSourceUrl(e.target.value)}
                      placeholder="Lien d’origine de la photo / fiche (https://...)"
                      className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <input
                      type="text"
                      value={admPhotoSource}
                      onChange={(e) => setAdmPhotoSource(e.target.value)}
                      placeholder="Source / Auteur photo"
                      className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-1">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={admPhotoVerified}
                        onChange={(e) => setAdmPhotoVerified(e.target.checked)}
                      />
                      <span>Photo vérifiée de ce lieu</span>
                    </label>
                    <input
                      type="text"
                      value={admSourceName}
                      onChange={(e) => setAdmSourceName(e.target.value)}
                      placeholder="Source éditoriale (ex: Convention directe, terrain)"
                      className="min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <input
                      type="date"
                      value={admVerifiedAt}
                      onChange={(e) => setAdmVerifiedAt(e.target.value)}
                      className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <label className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={admSacred}
                        onChange={(e) => setAdmSacred(e.target.checked)}
                      />
                      <span>9.5 Lieu sacré ou cérémoniel (réservé Admin uniquement)</span>
                    </label>
                    <input
                      type="text"
                      value={admSacredNotice}
                      onChange={(e) => setAdmSacredNotice(e.target.value)}
                      placeholder="Règles de respect vérifiées auprès du gestionnaire du lieu (laisser vide sinon)"
                      className="sm:col-span-2 min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={admDesc}
                    onChange={(e) => setAdmDesc(e.target.value)}
                    required
                    maxLength={1900}
                    placeholder="Description honnête et source éditoriale..."
                    className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />

                  <button
                    type="submit"
                    disabled={savingAdminSrv}
                    className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-teal-500 dark:text-slate-950 rounded-xl"
                  >
                    {savingAdminSrv ? 'Enregistrement Cloud...' : 'Enregistrer dans /services'}
                  </button>
                </form>
              </section>
                </>
              )}

              {/* Demandes de partenaires + Prestations partenaires à valider + Rattachement sans doublon */}
              {(adminPole === 'urgent' || adminPole === 'governance' || adminPole === 'all') && (
              <div
                className={
                  adminPole === 'all'
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
                    : 'space-y-6'
                }
              >
                {(adminPole === 'urgent' || adminPole === 'all') && (
                <div className={`${adminPole === 'all' ? 'lg:col-span-7 ' : ''}p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5`}>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold">
                      Demandes de partenaires ({allProviders.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Examinez chaque demande (activité, description, WhatsApp, photos + lien d&apos;origine, moyen de réception confidentiel), puis acceptez, refusez avec motif ou demandez des précisions.
                    </p>
                  </div>

                  {allProviders.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aucune demande partenaire enregistrée pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {[...allProviders]
                        .sort((a, b) => {
                          const order: Record<string, number> = {
                            pending: 0,
                            clarification_requested: 1,
                            verified: 2,
                            rejected: 3,
                          };
                          return (order[a.verificationStatus] ?? 9) - (order[b.verificationStatus] ?? 9);
                        })
                        .map((p) => {
                          const priv = adminProviderPrivateMap[p.id];
                          const formMode = activeDecisionForm[p.id] || null;
                          const isBusy = reviewBusyId === p.id;
                          return (
                            <div
                              key={p.id}
                              className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <strong className="text-sm text-slate-900 dark:text-white">
                                      {p.businessName}
                                    </strong>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                        p.verificationStatus === 'verified'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : p.verificationStatus === 'clarification_requested'
                                          ? 'bg-orange-100 text-orange-900'
                                          : p.verificationStatus === 'rejected'
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-amber-100 text-amber-900'
                                      }`}
                                    >
                                      {p.verificationStatus === 'verified'
                                        ? 'Acceptée'
                                        : p.verificationStatus === 'clarification_requested'
                                        ? 'Précisions demandées'
                                        : p.verificationStatus === 'rejected'
                                        ? 'Refusée'
                                        : 'Demande en attente'}
                                    </span>
                                    {p.trustedPartner && (
                                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-900">
                                        Partenaire de confiance
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-300">
                                    {t.categories[p.category]} · {p.cityId}
                                    {p.publicZone ? ` (${p.publicZone})` : ''} · WhatsApp :{' '}
                                    <span className="font-mono">{p.whatsapp || p.businessPhone || priv?.contactPhone || 'non renseigné'}</span>
                                  </p>
                                  <p className="text-slate-600 dark:text-slate-300">
                                    {p.description}
                                  </p>
                                  {priv && (
                                    <p className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-mono">
                                      Réception confidentielle : <strong>{priv.payoutChannel || 'non précisé'}</strong> ·{' '}
                                      {priv.payoutNumber || priv.contactPhone || '—'}
                                    </p>
                                  )}
                                  {p.rejectionReason && (
                                    <p className="text-rose-700 font-semibold">
                                      Motif refus : {p.rejectionReason}
                                    </p>
                                  )}
                                  {p.clarificationNote && (
                                    <p className="text-orange-800 font-semibold">
                                      Précisions demandées : {p.clarificationNote}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Photos soumises + liens d'origine */}
                              {p.applicationPhotos && p.applicationPhotos.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {p.applicationPhotos.map((ph, idx) => (
                                    <div
                                      key={idx}
                                      className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
                                    >
                                      <img
                                        src={ph.url}
                                        alt={`${p.businessName} ${idx + 1}`}
                                        className="w-14 h-14 object-cover rounded-lg bg-slate-200 shrink-0"
                                      />
                                      <div className="min-w-0 space-y-0.5">
                                        <a
                                          href={ph.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="block text-[11px] font-semibold text-teal-700 underline truncate"
                                        >
                                          Voir photo #{idx + 1}
                                        </a>
                                        <a
                                          href={ph.sourceUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="block text-[11px] text-slate-500 underline truncate"
                                        >
                                          Origine : {ph.sourceUrl}
                                        </a>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Décisions Admin */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setReviewBusyId(p.id);
                                    try {
                                      if (onAdminReviewProvider) {
                                        await onAdminReviewProvider({
                                          providerId: p.id,
                                          action: 'accept',
                                        });
                                      } else {
                                        await onAdminVerifyProvider(p.id, 'verified');
                                      }
                                      setActiveDecisionForm((prev) => ({ ...prev, [p.id]: null }));
                                    } finally {
                                      setReviewBusyId(null);
                                    }
                                  }}
                                  className="min-h-[44px] px-3.5 py-1.5 font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
                                >
                                  Accepter
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setActiveDecisionForm((prev) => ({
                                      ...prev,
                                      [p.id]: formMode === 'reject' ? null : 'reject',
                                    }))
                                  }
                                  className="min-h-[44px] px-3.5 py-1.5 font-bold text-rose-800 bg-rose-100 hover:bg-rose-200 rounded-lg"
                                >
                                  Refuser (avec motif)
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setActiveDecisionForm((prev) => ({
                                      ...prev,
                                      [p.id]: formMode === 'clarify' ? null : 'clarify',
                                    }))
                                  }
                                  className="min-h-[44px] px-3.5 py-1.5 font-bold text-orange-900 bg-orange-100 hover:bg-orange-200 rounded-lg"
                                >
                                  Demander des précisions
                                </button>
                                {p.verificationStatus === 'verified' && onAdminReviewProvider && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setReviewBusyId(p.id);
                                      try {
                                        await onAdminReviewProvider({
                                          providerId: p.id,
                                          action: 'set_trust',
                                          trustedPartner: !Boolean(p.trustedPartner),
                                        });
                                      } finally {
                                        setReviewBusyId(null);
                                      }
                                    }}
                                    className={`min-h-[44px] px-3 py-1.5 font-semibold rounded-lg border ${
                                      p.trustedPartner
                                        ? 'bg-teal-700 text-white border-teal-700'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    {p.trustedPartner
                                      ? 'Partenaire de confiance : OUI'
                                      : 'Activer confiance directe'}
                                  </button>
                                )}
                              </div>

                              {formMode === 'reject' && (
                                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 space-y-2">
                                  <input
                                    type="text"
                                    value={rejectReasonByProvider[p.id] || ''}
                                    onChange={(e) =>
                                      setRejectReasonByProvider((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Indiquez le motif du refus (obligatoire)..."
                                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-rose-300 bg-white dark:bg-slate-900 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      const reason = (rejectReasonByProvider[p.id] || '').trim();
                                      if (reason.length < 3) {
                                        onNotify('Saisissez un motif de refus d’au moins 3 caractères.');
                                        return;
                                      }
                                      setReviewBusyId(p.id);
                                      try {
                                        if (onAdminReviewProvider) {
                                          await onAdminReviewProvider({
                                            providerId: p.id,
                                            action: 'reject',
                                            reason,
                                          });
                                        } else {
                                          await onAdminVerifyProvider(p.id, 'rejected');
                                        }
                                        setActiveDecisionForm((prev) => ({ ...prev, [p.id]: null }));
                                      } finally {
                                        setReviewBusyId(null);
                                      }
                                    }}
                                    className="min-h-[44px] px-4 py-1.5 rounded-lg bg-rose-700 text-white font-bold"
                                  >
                                    Confirmer le refus
                                  </button>
                                </div>
                              )}

                              {formMode === 'clarify' && (
                                <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 space-y-2">
                                  <input
                                    type="text"
                                    value={clarifyNoteByProvider[p.id] || ''}
                                    onChange={(e) =>
                                      setClarifyNoteByProvider((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Précisez ce que le partenaire doit compléter ou corriger..."
                                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-orange-300 bg-white dark:bg-slate-900 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      const note = (clarifyNoteByProvider[p.id] || '').trim();
                                      if (note.length < 3) {
                                        onNotify('Saisissez votre demande de précisions (3 caractères min).');
                                        return;
                                      }
                                      setReviewBusyId(p.id);
                                      try {
                                        if (onAdminReviewProvider) {
                                          await onAdminReviewProvider({
                                            providerId: p.id,
                                            action: 'request_clarification',
                                            note,
                                          });
                                        }
                                        setActiveDecisionForm((prev) => ({ ...prev, [p.id]: null }));
                                      } finally {
                                        setReviewBusyId(null);
                                      }
                                    }}
                                    className="min-h-[44px] px-4 py-1.5 rounded-lg bg-orange-600 text-white font-bold"
                                  >
                                    Envoyer la demande de précisions
                                  </button>
                                </div>
                              )}

                              {onAdminLinkProviderToDirectoryListing && (
                                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                                  <select
                                    value={
                                      linkDirectoryIdByProvider[p.id] ||
                                      p.linkedDirectoryServiceId ||
                                      ''
                                    }
                                    onChange={(e) =>
                                      setLinkDirectoryIdByProvider((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    className="flex-1 min-h-[44px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                                  >
                                    <option value="">
                                      Rattacher à une fiche existante de {p.cityId}...
                                    </option>
                                    {mergedAllServices
                                      .filter((d) => d.cityId === p.cityId)
                                      .map((d) => (
                                        <option key={d.id} value={d.id}>
                                          {d.title} ({d.id})
                                        </option>
                                      ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const targetId =
                                        linkDirectoryIdByProvider[p.id] ||
                                        p.linkedDirectoryServiceId ||
                                        '';
                                      if (!targetId) {
                                        onNotify('Sélectionnez une fiche du répertoire à rattacher.');
                                        return;
                                      }
                                      void onAdminLinkProviderToDirectoryListing(p, targetId);
                                    }}
                                    className="min-h-[44px] px-3 py-1 font-semibold bg-teal-700 text-white rounded-lg"
                                  >
                                    Rattacher sans doublon
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Prestations partenaires en attente de validation */}
                  {(() => {
                    const pendingPartnerSvcs = mergedAllServices.filter(
                      (s) => s.providerId?.startsWith('prv-') && s.status !== 'published'
                    );
                    if (pendingPartnerSvcs.length === 0) return null;
                    return (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Prestations partenaires en attente de validation ({pendingPartnerSvcs.length})
                        </h4>
                        <div className="space-y-2.5">
                          {pendingPartnerSvcs.map((s) => {
                            const hasPhoto = Boolean(s.customPhotoUrl && s.customPhotoUrl.trim().length >= 10);
                            return (
                              <div
                                key={s.id}
                                className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <strong className="text-sm">{s.title}</strong>
                                    {!hasPhoto && (
                                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                                        photo à ajouter
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-300">
                                    {s.cityId} · {Number(s.priceAmount || 0).toLocaleString('fr-FR')} FCFA ·{' '}
                                    {s.photoSource ? `Origine photo : ${s.photoSource}` : 'Aucune source photo'}
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={!hasPhoto}
                                    onClick={() =>
                                      void onAdminUpsertCatalogueService({
                                        serviceId: s.id,
                                        status: 'published',
                                        dataOrigin: 'verified_partner',
                                        verificationStatus: 'verified',
                                        photoVerified: true,
                                      })
                                    }
                                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 disabled:opacity-40 text-white font-bold"
                                  >
                                    Valider &amp; Publier
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTableModalState({ isOpen: true, mode: 'photo', item: s })
                                    }
                                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white dark:bg-slate-900 font-semibold"
                                  >
                                    Gérer photo
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                )}

                {/* Multi-Admin Governance (7.1) & Account Blocking (Bloc 2) */}
                {(adminPole === 'governance' || adminPole === 'all') && (
                <div className={`${adminPole === 'all' ? 'lg:col-span-5 ' : ''}p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4`}>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Users className="w-4 h-4" />
                      <span>7.1 Multi-Administrateurs &amp; Comptes à risque</span>
                    </div>
                    <h3 className="font-display text-base font-bold">
                      Gouvernance des Accès Administrateurs
                    </h3>
                    <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900">
                      <strong>Rappel sécurité 7.1 :</strong> activez impérativement la double authentification (2FA) sur le compte Google/e-mail de chaque administrateur inscrit.
                    </p>
                    {adminsList.map((adm) => (
                      <div
                        key={adm.id}
                        className="flex items-center justify-between gap-2 text-xs p-2 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800"
                      >
                        <span className="font-mono truncate">
                          {adm.email || adm.id} ({adm.id.slice(0, 10)}...)
                        </span>
                        {onAdminRemoveAdminUid && adm.email !== 'kayne3200@gmail.com' && (
                          <button
                            type="button"
                            onClick={() => void onAdminRemoveAdminUid(adm.id)}
                            className="text-red-600 font-semibold underline"
                          >
                            Retirer
                          </button>
                        )}
                      </div>
                    ))}
                    {onAdminAddAdminUid && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <input
                          type="text"
                          value={newAdminUid}
                          onChange={(e) => setNewAdminUid(e.target.value)}
                          placeholder="UID Firebase"
                          className="min-h-[44px] px-2.5 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                        <input
                          type="email"
                          value={newAdminEmail}
                          onChange={(e) => setNewAdminEmail(e.target.value)}
                          placeholder="Email admin"
                          className="min-h-[44px] px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newAdminUid.trim()) return;
                            void onAdminAddAdminUid(newAdminUid.trim(), newAdminEmail.trim());
                            setNewAdminUid('');
                            setNewAdminEmail('');
                          }}
                          className="min-h-[44px] px-3 py-1 text-xs font-semibold text-white bg-[#0B192C] rounded-lg"
                        >
                          Ajouter Admin
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="font-display text-sm font-bold">
                      Suspension manuelle d’un compte à risque (impayés répétés)
                    </h4>
                    <input
                      type="text"
                      value={govTargetUid}
                      onChange={(e) => setGovTargetUid(e.target.value)}
                      placeholder="UID client à suspendre ou débloquer"
                      className="w-full min-h-[44px] px-2.5 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="text"
                      value={govReason}
                      onChange={(e) => setGovReason(e.target.value)}
                      placeholder="Motif interne (ex: 3 soldes expirés consécutifs)"
                      className="w-full min-h-[44px] px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={govBusy}
                        onClick={() => void handleAccountGovernanceAction(true)}
                        className="min-h-[44px] px-3 py-1 text-xs font-semibold text-white bg-red-700 rounded-lg"
                      >
                        Bloquer nouvelles demandes
                      </button>
                      <button
                        type="button"
                        disabled={govBusy}
                        onClick={() => void handleAccountGovernanceAction(false)}
                        className="min-h-[44px] px-3 py-1 text-xs font-semibold bg-slate-200 dark:bg-slate-800 rounded-lg"
                      >
                        Débloquer
                      </button>
                    </div>
                  </div>
                </div>
                )}
              </div>
              )}

              {/* Manual Concierge Reservations (with Circuit A Coordination Helper!) & Reviews/Cultural Moderation */}
              {(adminPole === 'urgent' || adminPole === 'comms' || adminPole === 'all') && (
              <div
                className={
                  adminPole === 'all'
                    ? 'grid grid-cols-1 lg:grid-cols-2 gap-6'
                    : 'space-y-6'
                }
              >
                {(adminPole === 'urgent' || adminPole === 'all') && (
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                  <h3 className="font-display text-lg font-bold">
                    Coordination Circuit A / Circuit B &amp; Règlements ({allReservations.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pour les établissements du répertoire public (Circuit A), utilisez le message prêt à copier et le bouton « J’ai contacté l’établissement » avant d’enregistrer le résultat réel.
                  </p>
                  {allReservations.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucune réservation enregistrée.</p>
                  ) : (
                    <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                      {(() => {
                        const nowMs = Date.now();
                        const folderMap = new Map(allFolders.map((f) => [f.id, f]));
                        const getUrgencyRank = (res: ReservationDoc): number => {
                          const isTerminal = ['confirmed', 'cancelled', 'rejected', 'refunded'].includes(
                            res.status
                          );
                          if (isTerminal) return 4;
                          const overdueResp =
                            res.status === 'pending_provider' &&
                            Boolean(res.responseDeadlineAt) &&
                            Date.parse(res.responseDeadlineAt!) < nowMs;
                          const overdueBal =
                            (res.status === 'accepted' || res.status === 'awaiting_payment') &&
                            res.paymentStatus !== 'succeeded' &&
                            Boolean(res.balanceDeadlineAt) &&
                            Date.parse(res.balanceDeadlineAt!) < nowMs;
                          if (overdueResp || overdueBal) return 0;
                          const linkedF = folderMap.get(res.folderId);
                          const scheduledMs = Date.parse(`${res.scheduledDate}T${res.scheduledTime || '10:00'}:00Z`);
                          const soonThresholdMs = Math.max(24, minAdvanceHours) * 3600 * 1000;
                          const withinAdvanceWindow =
                            Number.isFinite(scheduledMs) && scheduledMs - nowMs <= soonThresholdMs;
                          if (res.isUrgent || linkedF?.isUrgent || withinAdvanceWindow) return 1;
                          if (
                            res.status === 'pending_provider' &&
                            (res.coordinationStatus === 'to_contact' || !res.coordinationStatus)
                          ) {
                            return 2;
                          }
                          return 3;
                        };
                        return [...allReservations]
                          .sort((a, b) => {
                            const ra = getUrgencyRank(a);
                            const rb = getUrgencyRank(b);
                            if (ra !== rb) return ra - rb;
                            return (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
                          })
                          .map((r) => {
                            const isCircuitA =
                              r.circuitType === 'circuit_a_directory' ||
                              r.providerOwnerId === 'manual_concierge';
                            const linkedFolder = folderMap.get(r.folderId);
                            const isOverdue = getUrgencyRank(r) === 0;
                            const isUrgentItem =
                              Boolean(r.isUrgent || linkedFolder?.isUrgent) || getUrgencyRank(r) === 1;
                            const catItem = mergedAllServices.find((x) => x.id === r.serviceId);
                            const chosenLines = parseSelectedOffersJson(r.selectedOffersJson);
                            const requestedUnits = Math.max(
                              1,
                              r.requestedUnitsTotal ||
                                chosenLines.reduce((sum, l) => sum + Math.max(1, l.quantity), 0) ||
                                1
                            );
                            const partialDraft =
                              adminPartialUnitsByRes[r.id] ?? Math.max(1, requestedUnits - 1);
                            const offersTextForMsg =
                              chosenLines.length > 0
                                ? ` · Offres : ${chosenLines
                                    .map((l) => `${l.quantity}x ${l.offerName}`)
                                    .join(', ')}`
                                : '';
                            const readyMessage = `Bonjour ${r.serviceTitle}, nous coordonnons via AMARO.VOYAGE une demande client pour le ${r.scheduledDate}${r.checkOutDate ? ` au ${r.checkOutDate}` : ''} à ${r.scheduledTime} (${r.participants} personne(s)${offersTextForMsg}). Pourriez-vous nous confirmer votre disponibilité réelle et votre tarif ? Merci.`;
                            const cleanPhone = (catItem?.contactWhatsapp || catItem?.contactPhone || '').replace(
                              /[^0-9]/g,
                              ''
                            );
                            const cleanClientPhone = (linkedFolder?.dossierPayerPhone || '').replace(
                              /[^0-9]/g,
                              ''
                            );
                            const clientMessage = `Bonjour, ici l’équipe AMARO.VOYAGE au sujet de votre réservation « ${r.serviceTitle} » prévue le ${r.scheduledDate} à ${r.scheduledTime}.`;
                            return (
                              <div
                                key={r.id}
                                className={`p-3.5 border rounded-xl space-y-2 text-xs ${
                                  isOverdue
                                    ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
                                    : isUrgentItem
                                    ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-bold flex flex-wrap items-center gap-1.5">
                                    <span>{r.serviceTitle}</span>
                                    {isOverdue && (
                                      <span className="px-2 py-0.5 rounded bg-rose-700 text-white font-mono text-[10px] font-bold">
                                        EN RETARD
                                      </span>
                                    )}
                                    {!isOverdue && isUrgentItem && (
                                      <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-bold">
                                        URGENT (&lt; {minAdvanceHours}h)
                                      </span>
                                    )}
                                    {r.availabilityStatus === 'a_confirmer' && (
                                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-300 dark:border-amber-800 font-semibold text-[10px]">
                                        À CONFIRMER
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-xs">
                                      {isCircuitA ? 'Circuit A · Répertoire' : 'Circuit B · Partenaire'}
                                    </span>
                                    {isCircuitA ? (
                                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 font-mono text-xs font-semibold">
                                        Frais Amaro : {(r.amaroFee !== undefined ? r.amaroFee : calculateCircuitAFee(Number(r.providerPrice || 0))).toLocaleString('fr-FR')} FCFA
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 font-mono text-xs font-semibold">
                                        Commission Amaro (10%) : {Math.round(Number(r.providerPrice || 0) * 0.1).toLocaleString('fr-FR')} FCFA
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="font-mono text-slate-500 tabular-nums">
                                  {r.scheduledDate}
                                  {r.checkOutDate ? ` → ${r.checkOutDate}` : ''} {r.scheduledTime} ·{' '}
                                  {r.totalAmount} {r.currency}
                                  {r.hasPriceToVerify ? ' (Estimation)' : ''} · {r.status} /{' '}
                                  {r.paymentStatus}
                                  {r.coordinationStatus && <> · Coord: {r.coordinationStatus}</>}
                                  {(linkedFolder?.arrivalFlightTime || linkedFolder?.returnFlightTime) && (
                                    <>
                                      {' '}
                                      · Vols : arr. {linkedFolder.arrivalFlightTime || '--'} / ret.{' '}
                                      {linkedFolder.returnFlightTime || '--'}
                                    </>
                                  )}
                                </div>
                                {(r.paymentStatus === 'initiated' ||
                                  r.paymentStatus === 'pending' ||
                                  Boolean(r.clientTxRef)) && (
                                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200">
                                    <strong>Paiement client déclaré (à valider) :</strong>{' '}
                                    {r.paymentMethodDeclared || 'Mobile Money'}{' '}
                                    {r.clientTxRef ? (
                                      <>
                                        · Réf. transaction :{' '}
                                        <span className="font-mono font-bold">{r.clientTxRef}</span>
                                      </>
                                    ) : null}
                                  </div>
                                )}
                                {(r.payNowAmount !== undefined || r.payOnSiteAmount !== undefined || r.restaurantCautionXof) && (
                                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                                    {r.payNowAmount !== undefined && (
                                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-900 dark:bg-teal-950/50 dark:text-teal-200 border border-teal-200 dark:border-teal-900">
                                        À payer maintenant : {r.payNowAmount.toLocaleString('fr-FR')} FCFA
                                      </span>
                                    )}
                                    {r.payOnSiteAmount !== undefined && r.payOnSiteAmount > 0 && (
                                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                                        À payer sur place : {r.payOnSiteAmount.toLocaleString('fr-FR')} FCFA
                                      </span>
                                    )}
                                    {Boolean(r.restaurantCautionXof) && (
                                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200 border border-amber-200 dark:border-amber-900">
                                        Caution restaurant : {r.restaurantCautionXof!.toLocaleString('fr-FR')} FCFA
                                      </span>
                                    )}
                                    {r.refundStatus === 'automatic_refund_initiated' && (
                                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200 font-sans font-semibold">
                                        Délai 2h dépassé · Remboursement automatique initié
                                      </span>
                                    )}
                                  </div>
                                )}
                                {chosenLines.length > 0 && (
                                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                                    Offres demandées :{' '}
                                    {chosenLines
                                      .map((l) => `${l.quantity} × ${l.offerName} (${l.priceUnit})`)
                                      .join(' · ')}
                                  </div>
                                )}
                                {r.isPartialAcceptance && (
                                  <div className="text-xs font-semibold text-teal-800 dark:text-teal-300 tabular-nums">
                                    Confirmation partielle enregistrée : {r.acceptedUnitsTotal}/
                                    {r.requestedUnitsTotal} unité(s) confirmée(s).
                                  </div>
                                )}
                                {r.adminNotifyProviderTask === 'pending_inform_cancellation' && (
                                  <p className="text-amber-800 dark:text-amber-300 font-semibold">
                                    À faire : informer manuellement cet établissement de l’annulation du dossier.
                                  </p>
                                )}

                                {/* Pre-filled WhatsApp contacts (Client & Provider) */}
                                <div className="flex flex-wrap items-center gap-2">
                                  <a
                                    href={`https://wa.me/${cleanClientPhone}?text=${encodeURIComponent(
                                      clientMessage
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1 bg-teal-100 text-teal-950 dark:bg-teal-950 dark:text-teal-200 border border-teal-300 dark:border-teal-800 rounded font-semibold"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>WhatsApp Client</span>
                                  </a>
                                  <a
                                    href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                                      readyMessage
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 rounded font-semibold"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>WhatsApp Prestataire</span>
                                  </a>
                                </div>

                                {/* Bloc 1 Circuit A Admin Coordination Assistant */}
                                {isCircuitA && r.status === 'pending_provider' && (
                                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                      Contact recensé :{' '}
                                      <strong className="font-mono">
                                        {catItem?.contactPhone || 'À compléter sur la fiche'}
                                      </strong>
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void navigator.clipboard?.writeText(readyMessage);
                                          onNotify('Message de coordination copié dans le presse-papiers.');
                                        }}
                                        className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-semibold"
                                      >
                                        <Copy className="w-3 h-3" />
                                        <span>Copier le message</span>
                                      </button>
                                      {cleanPhone && (
                                        <a
                                          href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                                            readyMessage
                                          )}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-900 rounded font-semibold"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          <span>Ouvrir WhatsApp</span>
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onDispatchReservationAction({
                                            reservationId: r.id,
                                            action: 'admin_confirm_contacted',
                                            dispatchChannel: 'manual_concierge',
                                          })
                                        }
                                        className="min-h-[44px] px-2.5 py-1 bg-amber-300 text-slate-950 rounded font-semibold"
                                      >
                                        J’ai contacté l’établissement
                                      </button>
                                    </div>
                                  </div>
                                )}

                            <div className="flex flex-wrap items-center gap-2">
                              {r.status === 'pending_provider' && (() => {
                                const confirmedPriceValue =
                                  confirmedPriceByRes[r.id] ?? Number(r.providerPrice || 0);
                                return (
                                <>
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                      Tarif confirmé (FCFA) :
                                    </span>
                                    <NumericField
                                      min={0}
                                      value={confirmedPriceValue}
                                      onValueChange={(v) =>
                                        setConfirmedPriceByRes((prev) => ({
                                          ...prev,
                                          [r.id]: v,
                                        }))
                                      }
                                      aria-label="Tarif confirmé par le prestataire"
                                      className="w-24 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono tabular-nums text-xs"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onDispatchReservationAction(
                                        isCircuitA
                                          ? {
                                              reservationId: r.id,
                                              action: 'admin_record_coordination_result',
                                              outcomeKind: 'confirmed_available',
                                              ...(confirmedPriceValue > 0
                                                ? { confirmedProviderPrice: confirmedPriceValue }
                                                : {}),
                                            }
                                          : {
                                              reservationId: r.id,
                                              action: 'provider_accept',
                                              ...(confirmedPriceValue > 0
                                                ? { confirmedProviderPrice: confirmedPriceValue }
                                                : {}),
                                            }
                                      )
                                    }
                                    className="min-h-[44px] px-2.5 py-1 font-semibold bg-slate-200 dark:bg-slate-800 rounded-lg"
                                  >
                                    Confirmer dispo réelle
                                  </button>

                                  {requestedUnits > 1 && (
                                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                                      <NumericField
                                        min={1}
                                        max={requestedUnits - 1}
                                        value={partialDraft}
                                        onValueChange={(v) =>
                                          setAdminPartialUnitsByRes((prev) => ({
                                            ...prev,
                                            [r.id]: v,
                                          }))
                                        }
                                        className="w-12 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono tabular-nums"
                                      />
                                      <span className="text-slate-500 tabular-nums">
                                        / {requestedUnits}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onDispatchReservationAction(
                                            isCircuitA
                                              ? {
                                                  reservationId: r.id,
                                                  action: 'admin_record_coordination_result',
                                                  outcomeKind: 'confirmed_available',
                                                  acceptedUnits: partialDraft,
                                                  ...(confirmedPriceValue > 0
                                                    ? { confirmedProviderPrice: confirmedPriceValue }
                                                    : {}),
                                                }
                                              : {
                                                  reservationId: r.id,
                                                  action: 'provider_partial_accept',
                                                  acceptedUnits: partialDraft,
                                                  ...(confirmedPriceValue > 0
                                                    ? { confirmedProviderPrice: confirmedPriceValue }
                                                    : {}),
                                                }
                                          )
                                        }
                                        className="px-2 py-1 rounded bg-teal-700 text-white font-semibold"
                                      >
                                        Confirmer {partialDraft}/{requestedUnits}
                                      </button>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onDispatchReservationAction(
                                        isCircuitA
                                          ? {
                                              reservationId: r.id,
                                              action: 'admin_record_coordination_result',
                                              outcomeKind: 'unavailable',
                                            }
                                          : {
                                              reservationId: r.id,
                                              action: 'provider_reject',
                                            }
                                      )
                                    }
                                    className="min-h-[44px] px-2.5 py-1 font-semibold text-red-700 bg-red-100 rounded-lg"
                                  >
                                    Indisponible (alternatives)
                                  </button>
                                </>
                                );
                              })()}
                              {r.paymentStatus !== 'succeeded' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onDispatchReservationAction({
                                      reservationId: r.id,
                                      action: 'admin_confirm_payment',
                                    })
                                  }
                                  className="min-h-[44px] px-2.5 py-1 font-semibold text-white bg-emerald-700 rounded-lg"
                                >
                                  Valider paiement reçu
                                </button>
                              )}
                              {r.status !== 'refunded' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onDispatchReservationAction({
                                      reservationId: r.id,
                                      action: 'admin_refund',
                                    })
                                  }
                                  className="min-h-[44px] px-2.5 py-1 font-semibold text-red-700 bg-red-100 rounded-lg"
                                >
                                  Marquer remboursé
                                </button>
                              )}
                              {r.noShow ? (
                                <span className="min-h-[44px] inline-flex items-center px-2.5 py-1 text-xs font-bold text-red-700 bg-red-100 dark:bg-red-950/60 dark:text-red-300 rounded-lg">
                                  No-Show consigné (caution conservée)
                                </span>
                              ) : (
                                !['cancelled', 'rejected', 'refunded'].includes(r.status) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleReportNoShow(r.id)}
                                    className="min-h-[44px] px-2.5 py-1 font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200 rounded-lg"
                                  >
                                    Signaler No-Show
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setIdentityModalContext({ reservation: r, role: 'admin' })
                                }
                                className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-slate-800 dark:text-slate-200 bg-slate-200/80 dark:bg-slate-800 rounded-lg"
                              >
                                <Lock className="w-3 h-3" />
                                <span>
                                  Identité (
                                  {
                                    IDENTITY_STATUS_META[
                                      adminIdentityByRes[r.id]?.status || 'not_requested'
                                    ].label
                                  }
                                  )
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      });
                      })()}
                    </div>
                  )}
                </div>
                )}

                {/* Reviews Moderation (6.3), Private Thank-Yous (9.4), Cultural Stories & Audit */}
                {(adminPole === 'comms' || adminPole === 'all') && (
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
                  <h3 className="font-display text-lg font-bold">
                    Avis Fin de Séjour ({allReviews.length}), Remerciements ({allThankYous.length}) &amp; Récits ({allStories.length})
                  </h3>

                  {allReviews.length > 0 && onAdminModerateReview && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-500">
                        6.3 Avis voyageurs vérifiés (réservations réellement effectuées)
                      </p>
                      {allReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1 text-xs"
                        >
                          <div className="flex justify-between">
                            <strong>
                              {rev.serviceTitle} · {rev.rating}/5 ({rev.authorDisplayName})
                            </strong>
                            <span className="font-mono text-xs uppercase">
                              {rev.moderationStatus}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400">{rev.comment}</p>
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => void onAdminModerateReview(rev.id, 'approved')}
                              className="min-h-[44px] px-2.5 py-0.5 font-semibold text-white bg-emerald-700 rounded"
                            >
                              Publier l’avis
                            </button>
                            <button
                              type="button"
                              onClick={() => void onAdminModerateReview(rev.id, 'rejected')}
                              className="min-h-[44px] px-2.5 py-0.5 font-semibold text-red-700 bg-red-100 rounded"
                            >
                              Refuser
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {allThankYous.length > 0 && onAdminUpdateThankYou && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-500">
                        9.4 Messages privés de remerciement aux prestataires
                      </p>
                      {allThankYous.map((ty) => (
                        <div
                          key={ty.id}
                          className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <strong className="inline-flex items-center gap-1">
                              <HeartHandshake className="w-3.5 h-3.5 text-teal-600" />
                              <span>
                                Pour {ty.serviceTitle} (de {ty.clientDisplayName})
                              </span>
                            </strong>
                            <span className="font-mono text-xs">{ty.status}</span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400">{ty.message}</p>
                          {ty.status === 'pending_admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                void onAdminUpdateThankYou(ty.id, 'transmitted_to_provider')
                              }
                              className="min-h-[44px] px-2.5 py-0.5 font-semibold bg-teal-700 text-white rounded"
                            >
                              Marquer transmis au prestataire
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {allCommunityPosts.length > 0 && onAdminModerateCommunityPost && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-500">
                        Carnets publics partagés par les voyageurs ({allCommunityPosts.length})
                      </p>
                      {allCommunityPosts.map((cp) => (
                        <div
                          key={cp.id}
                          className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5 text-xs"
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <strong>
                              {cp.title} — {cp.authorName} ({cp.cityId})
                            </strong>
                            <span className="uppercase font-mono text-xs">
                              {cp.revoked ? 'RÉVOQUÉ PAR AUTEUR' : cp.moderationStatus}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400">{cp.content}</p>
                          {!cp.revoked && (
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void onAdminModerateCommunityPost(cp.id, 'approved')}
                                className="min-h-[44px] px-2.5 py-1 font-semibold text-white bg-emerald-700 rounded"
                              >
                                Approuver
                              </button>
                              <button
                                type="button"
                                onClick={() => void onAdminModerateCommunityPost(cp.id, 'rejected')}
                                className="min-h-[44px] px-2.5 py-1 font-semibold text-red-700 bg-red-100 rounded"
                              >
                                Refuser
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {allStories.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5 text-xs"
                    >
                      <div className="flex justify-between">
                        <strong>{s.title}</strong>
                        <span className="uppercase font-mono text-xs">
                          {s.moderationStatus}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">{s.story}</p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void onAdminModerateStory(s.id, 'approved')}
                          className="min-h-[44px] px-2.5 py-1 font-semibold text-white bg-emerald-700 rounded"
                        >
                          Approuver
                        </button>
                        <button
                          type="button"
                          onClick={() => void onAdminModerateStory(s.id, 'rejected')}
                          className="min-h-[44px] px-2.5 py-1 font-semibold text-red-700 bg-red-100 rounded"
                        >
                          Rejeter
                        </button>
                      </div>
                    </div>
                  ))}

                  {auditLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="text-xs font-mono text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2"
                    >
                      [AUDIT] {log.action} · {log.summary}
                    </div>
                  ))}
                </div>
                )}
              </div>
              )}

              {/* BLOC 8, 6.1, 6.2, 9.5, 10.5: Editable Legal, Convention & Institutional Pages */}
              {(adminPole === 'governance' || adminPole === 'all') && onAdminSavePlatformContent && (
                <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold">
                         Textes Juridiques, Convention Prestataire &amp; Confidentialité (Bloc 8)
                      </h3>
                      <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                        Rappel administrateur : textes complets en français simple — à faire valider par un juriste avant ouverture commerciale étendue. Cet avis reste strictement réservé à votre tableau de bord.
                      </p>
                    </div>
                    <select
                      value={selectedContentSlug}
                      onChange={(e) => setSelectedContentSlug(e.target.value)}
                      className="min-h-[44px] px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    >
                      {contentSlugs.map((slug) => (
                        <option key={slug} value={slug}>
                          {DEFAULT_PLATFORM_CONTENT[slug]?.title || slug}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedContentSlug === 'convention_prestataire' && (
                    <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl space-y-1.5 text-xs">
                      <p className="font-bold text-amber-950 dark:text-amber-200 inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Aide-mémoire des 8 clauses attendues (8.3 — à rédiger ou valider par vos soins) :</span>
                      </p>
                      <ul className="list-disc list-inside text-amber-900 dark:text-amber-300 space-y-0.5">
                        {CONVENTION_EXPECTED_CLAUSES_REMINDER.map((cl) => (
                          <li key={cl}>{cl}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingContent(true);
                      try {
                        await onAdminSavePlatformContent({
                          id: selectedContentSlug,
                          slug: selectedContentSlug,
                          title: contentTitle.trim(),
                          version: contentVersion.trim() || '1.0',
                          body: contentBody,
                          isProvisional: !contentOwnerValidated,
                          ownerValidated: contentOwnerValidated,
                        });
                      } finally {
                        setSavingContent(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        value={contentTitle}
                        onChange={(e) => setContentTitle(e.target.value)}
                        required
                        className="sm:col-span-3 min-h-[44px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                      <input
                        type="text"
                        value={contentVersion}
                        onChange={(e) => setContentVersion(e.target.value)}
                        placeholder="Version (ex: 1.1)"
                        className="min-h-[44px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <textarea
                      rows={7}
                      value={contentBody}
                      onChange={(e) => setContentBody(e.target.value)}
                      className="w-full p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={contentOwnerValidated}
                          onChange={(e) => setContentOwnerValidated(e.target.checked)}
                        />
                        <span>
                          Document relu et approuvé par un juriste et par le propriétaire (validation notée au tableau de bord)
                        </span>
                      </label>
                      <div className="flex gap-2">
                        {onOpenLegalDoc && (
                          <button
                            type="button"
                            onClick={() => onOpenLegalDoc(selectedContentSlug)}
                            className="min-h-[44px] px-4 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 rounded-xl"
                          >
                            Prévisualiser
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={savingContent}
                          className="min-h-[44px] px-5 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
                        >
                          {savingContent
                            ? 'Publication...'
                            : activeContentStored
                            ? 'Mettre à jour cette page'
                            : 'Enregistrer cette page'}
                        </button>
                      </div>
                    </div>
                  </form>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 5: VALIDATION MATRIX & LEGAL NOTICES
         ===================================================================== */}
      {subTab === 'matrix' && (
        <div className="space-y-8">
          {isAdmin && (
            <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4 overflow-x-auto">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Transparence Technique Administrateur &amp; État Réel des Modules</span>
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Matrice Officielle de Validation AMARO.VOYAGE
                </h2>
              </div>

              <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Module</th>
                    <th className="py-2.5 pr-3 font-semibold">Fonction</th>
                    <th className="py-2.5 pr-3 font-semibold">Base &amp; Sécurité</th>
                    <th className="py-2.5 pr-3 font-semibold">Statut réel</th>
                    <th className="py-2.5 font-semibold">Points restants / Connexions externes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {VALIDATION_MATRIX.map((row) => (
                    <tr key={row.module}>
                      <td className="py-3 pr-3 font-bold text-slate-900 dark:text-slate-100">
                        {row.module}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                        {row.feature}
                      </td>
                      <td className="py-3 pr-3 text-slate-500">
                        {row.database} · {row.security}
                      </td>
                      <td className="py-3 pr-3 font-semibold">
                        <span
                          className={
                            row.status === 'Validé'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500">{row.remainingIssues}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Transparence des Badges : « Partenaire AMARO » vs « Recensé, non vérifié »
              </h3>
              <p>
                AMARO.VOYAGE distingue systématiquement les partenaires ayant accepté la convention et été validés (« Partenaire AMARO ») des établissements du répertoire public (« Recensé, non vérifié »).
              </p>
              {onOpenLegalDoc && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('methode_verification')}
                    className="text-teal-700 dark:text-teal-400 font-semibold underline"
                  >
                    Méthode de vérification →
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('garanties_limites')}
                    className="text-teal-700 dark:text-teal-400 font-semibold underline"
                  >
                    Garanties &amp; limites →
                  </button>
                </div>
              )}
            </div>

            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Justificatifs d’Identité &amp; Coffre Chiffré
              </h3>
              <p>
                Aucun document d’identité n’est demandé à l’inscription. Lorsqu’une réservation l’exige, le justificatif est chiffré côté serveur (AES-256-GCM), isolé par réservation et bloqué en mode test tant que la clé dédiée de production n’est pas confirmée par le propriétaire.
              </p>
              {onOpenLegalDoc && (
                <button
                  type="button"
                  onClick={() => onOpenLegalDoc('mentions_legales')}
                  className="text-teal-700 dark:text-teal-400 font-semibold underline pt-1"
                >
                  Mentions légales &amp; confidentialité →
                </button>
              )}
            </div>

            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                CGV, Politique d’Annulation &amp; Charte du Voyage Respectueux
              </h3>
              <p>
                L’exploration des destinations ouvertes, l’assistant itinéraire et l’espace urgence sont gratuits. L’envoi des demandes de réservation est encadré par des frais de dossier déductibles de 20 000 FCFA après acceptation explicite des CGV.
              </p>
              {onOpenLegalDoc && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('cgv')}
                    className="text-teal-700 dark:text-teal-400 font-semibold underline"
                  >
                    Lire les CGV →
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('charte_voyage_respectueux')}
                    className="text-teal-700 dark:text-teal-400 font-semibold underline"
                  >
                    Charte du voyage respectueux →
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 6: FLUX DE L'ARGENT (C3)
         ===================================================================== */}
      {subTab === 'money_flow' && (
        <div className="space-y-6">
          {/* Mode encaissement manuel vérifié (C3) */}
          <div className="p-4 sm:p-5 bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 rounded-2xl flex items-start gap-3 text-teal-950 dark:text-teal-100">
            <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-bold text-teal-900 dark:text-teal-200">
                Encaissement manuel vérifié par Mobile Money (Wave, Orange Money, MTN)
              </p>
              <p className="leading-relaxed text-teal-900/90 dark:text-teal-200/90">
                Le voyageur règle sur le numéro AMARO configuré dans votre tableau de bord, saisit sa référence de transaction et voit « Paiement en attente de validation ». Vous vérifiez la réception puis validez en un clic dans l’onglet Administration.
              </p>
            </div>
          </div>

          {/* Grille 3 Piliers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Pilier 1: Verrouillage Pré-Paiement */}
            <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Règle Fondamentale (Test 38)</span>
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                1. Paiement uniquement après acceptation
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Le client ne peut en aucun cas payer une prestation tant que le prestataire
                (Circuit B) ou la coordination Amaro (Circuit A) n'a pas formellement accepté la
                demande de réservation. Toute tentative antérieure est rejetée par le serveur
                avec une erreur <strong>HTTP 409</strong>.
              </p>
            </div>

            {/* Pilier 2: Qui encaisse ? */}
            <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                <Building2 className="w-4 h-4" />
                <span>Encaissement</span>
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                2. Qui encaisse les fonds ?
              </h3>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 list-disc list-inside leading-relaxed">
                <li>
                  <strong>Frais de dossier (20 000 FCFA) :</strong> Encaissés par AMARO dès
                  l'envoi du dossier (déductibles de la facture finale).
                </li>
                <li>
                  <strong>Circuit A (Non conventionné) :</strong> Encaissé par AMARO (prix
                  prestataire + Frais de service Amaro), conservé sous séquestre jusqu'à exécution.
                </li>
                <li>
                  <strong>Circuit B (Partenaire conventionné) :</strong> Encaissé directement par
                  le prestataire ou via coordination sans surcoût client.
                </li>
              </ul>
            </div>

            {/* Pilier 3: Rémunération Amaro */}
            <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Rémunération Amaro</span>
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                3. Comment Amaro est rémunéré ?
              </h3>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 list-disc list-inside leading-relaxed">
                <li>
                  <strong>Circuit A :</strong> Frais de service Amaro (6% + 500 FCFA, plafonné à
                  4 000 FCFA, arrondi aux 100 FCFA supérieurs).
                </li>
                <li>
                  <strong>Circuit B :</strong> Commission de 10% reversée par le partenaire après le
                  séjour. Transparent pour le client.
                </li>
              </ul>
            </div>
          </div>

          {/* Règles d'Annulation & Acomptes par Catégorie */}
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Conditions de Règlement &amp; Politiques d'Annulation par Catégorie
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                  Hôtels &amp; Hébergements
                </span>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Paiement :</strong> 100 % à la réservation après confirmation.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Annulation :</strong> Sans frais jusqu'à 48h avant l'arrivée. Après 48h,
                  les frais Amaro sont conservés et les conditions de l'hôtel s'appliquent.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                  Transports &amp; Chauffeurs
                </span>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Paiement :</strong> 100 % à la réservation après confirmation.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Annulation :</strong> Sans frais jusqu'à 24h avant la prise en charge.
                  Après 24h, les frais Amaro sont conservés.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                  Guides &amp; Sites Touristiques
                </span>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Paiement :</strong> Acompte de 30 % à la réservation pour bloquer le
                  créneau.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Solde :</strong> 70 % remis en mains propres sur place au guide ou à la
                  billetterie du site.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                <span className="font-bold text-slate-900 dark:text-slate-100 block text-sm">
                  Restaurants &amp; Maquis
                </span>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Caution :</strong> 5 000 FCFA par table pour sécuriser la réservation.
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Restitution :</strong> Déduite de l'addition du restaurant ou restituée sur
                  présentation de la note.
                </p>
              </div>
            </div>
          </section>

          {/* Matrice Automatique vs Manuel */}
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Répartition des Traitements : Automatique vs Manuel
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-300 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Traitements Automatiques (Système)</span>
                </div>
                <ul className="space-y-1.5 list-disc list-inside text-slate-700 dark:text-slate-300">
                  <li>Calcul instantané des frais de service Amaro (formule, plafond 4 000f, arrondi 100f).</li>
                  <li>Blocage strict 409 sur toute tentative de paiement prématurée.</li>
                  <li>Transitions d'état d'agenda et verrouillage de capacité.</li>
                  <li>Génération du journal d'audit cryptographique et horodatage ISO.</li>
                  <li>Génération des devis et ventilation transparente au centime près.</li>
                </ul>
              </div>

              <div className="p-4 bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900/50 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-bold text-sky-900 dark:text-sky-300 text-sm">
                  <Clock className="w-4 h-4 text-sky-600" />
                  <span>Traitements Manuels (Équipe Amaro)</span>
                </div>
                <ul className="space-y-1.5 list-disc list-inside text-slate-700 dark:text-slate-300">
                  <li>Rapprochement des paiements Mobile Money (Wave, Orange Money, MTN, Moov) et virements bancaires.</li>
                  <li>Validation humaine des preuves de transaction avant confirmation ferme.</li>
                  <li>Ordres de virement ou décaissement Mobile Money vers les prestataires locaux.</li>
                  <li>Régularisation et remboursement manuel des cautions restaurant et trop-perçus.</li>
                  <li>Assistance téléphonique et gestion des litiges sur le terrain.</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 7: PAYS & PHOTOS (C1 & C5)
         ===================================================================== */}
      {subTab === 'countries_photos' && (
        <div className="space-y-8">
          {/* SECTION 1: INTERRUPTEUR 193 ÉTATS MEMBRES DE L'ONU (C5) */}
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
                  <Globe className="w-4 h-4" />
                  <span>Interrupteur par Pays · 193 États Membres de l'ONU (C5)</span>
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Déploiement International &amp; Contrôle d'Accès
                </h2>
              </div>
              <button
                type="button"
                disabled={savingCountriesPhotos}
                onClick={async () => {
                  setSavingCountriesPhotos(true);
                  try {
                    await onAdminSaveExtendedSettings({
                      countryOperationalStates: countryStates,
                      photoRegistryOverrides: photoOverrides,
                    });
                    onNotify('Paramètres des pays et des photos enregistrés avec succès.');
                  } finally {
                    setSavingCountriesPhotos(false);
                  }
                }}
                className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl"
              >
                {savingCountriesPhotos ? 'Enregistrement...' : 'Enregistrer les états des pays & photos'}
              </button>
            </div>

            {/* Compteurs des 4 états calculés dynamiquement */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl">
                <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">Ouverts (Public)</span>
                <p className="font-display text-lg font-bold text-emerald-900 dark:text-emerald-200">
                  {UN_COUNTRIES_REGISTRY.filter((c: UNCountryMeta) => getEffectiveCountryState(c.code, countryStates) === 'ouvert').length}
                </p>
              </div>
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl">
                <span className="text-xs text-indigo-800 dark:text-indigo-300 font-medium">Ouvert Admin Seulement</span>
                <p className="font-display text-lg font-bold text-indigo-900 dark:text-indigo-200">
                  {UN_COUNTRIES_REGISTRY.filter((c: UNCountryMeta) => getEffectiveCountryState(c.code, countryStates) === 'ouvert_admin_seulement').length}
                </p>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl">
                <span className="text-xs text-amber-800 dark:text-amber-300 font-medium">En préparation</span>
                <p className="font-display text-lg font-bold text-amber-900 dark:text-amber-200">
                  {UN_COUNTRIES_REGISTRY.filter((c: UNCountryMeta) => getEffectiveCountryState(c.code, countryStates) === 'bientot').length}
                </p>
              </div>
              <div className="p-3 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">Cachés</span>
                <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {UN_COUNTRIES_REGISTRY.filter((c: UNCountryMeta) => getEffectiveCountryState(c.code, countryStates) === 'cache').length}
                </p>
              </div>
            </div>

            {/* Recherche & Filtre */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher un pays par nom ou code ISO (ex: Côte d'Ivoire, CI, BJ)..."
                  value={countrySearchQuery}
                  onChange={(e) => setCountrySearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <Filter className="w-4 h-4 text-slate-400" />
                <select
                  value={countryStatusFilter}
                  onChange={(e) => setCountryStatusFilter(e.target.value as any)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="ouvert">Ouvert</option>
                  <option value="ouvert_admin_seulement">Ouvert admin seulement</option>
                  <option value="bientot">En préparation</option>
                  <option value="cache">Caché</option>
                </select>
              </div>
            </div>

            {/* Liste filtrée des pays avec interrupteur immédiat 1-clic */}
            <div className="max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {UN_COUNTRIES_REGISTRY.filter((country: UNCountryMeta) => {
                const currentState = getEffectiveCountryState(country.code, countryStates);
                if (countryStatusFilter !== 'all' && currentState !== countryStatusFilter) {
                  return false;
                }
                if (countrySearchQuery.trim()) {
                  const q = countrySearchQuery.toLowerCase();
                  return (
                    country.nameFr.toLowerCase().includes(q) ||
                    country.code.toLowerCase().includes(q) ||
                    country.alpha3.toLowerCase().includes(q)
                  );
                }
                return true;
              }).map((country: UNCountryMeta) => {
                const currentState = getEffectiveCountryState(country.code, countryStates);
                const isOpen = currentState === 'ouvert';
                const isSelected = selectedCountryCode === country.code;
                const isBusy = togglingCountryCode === country.code;

                const applyCountryStateUpdate = async (nextState: UNCountryState) => {
                  const prevStates = countryStates;
                  const nextMap = { ...countryStates, [country.code]: nextState };
                  setCountryStates(nextMap);
                  setTogglingCountryCode(country.code);
                  try {
                    const resp = await authorizedFetch('/api/amaro/admin/country-state', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        countryCode: country.code,
                        state: nextState,
                      }),
                    });
                    const bodyJson = await resp.json().catch(() => null);
                    if (!resp.ok) {
                      setCountryStates(prevStates);
                      onNotify(
                        bodyJson?.error ||
                          `Mise à jour refusée (${resp.status}) pour ${country.nameFr}.`
                      );
                      return;
                    }
                    if (bodyJson?.countryOperationalStates) {
                      setCountryStates(bodyJson.countryOperationalStates);
                      onCountryStatesUpdated?.(bodyJson.countryOperationalStates);
                    }
                    onNotify(
                      `${country.nameFr} (${country.code}) basculé sur « ${
                        nextState === 'ouvert'
                          ? 'Ouvert'
                          : nextState === 'bientot'
                          ? 'En préparation'
                          : nextState === 'ouvert_admin_seulement'
                          ? 'Ouvert admin seulement'
                          : 'Caché'
                      } ».`
                    );
                  } catch {
                    setCountryStates(prevStates);
                    onNotify(`Erreur réseau lors du basculement de ${country.nameFr}.`);
                  } finally {
                    setTogglingCountryCode(null);
                  }
                };

                return (
                  <div
                    key={country.code}
                    className={`p-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-amber-50/70 dark:bg-amber-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div
                      className="flex-1 min-w-[180px] cursor-pointer"
                      onClick={() => setSelectedCountryCode(country.code)}
                    >
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-teal-700 dark:text-teal-400 font-bold">
                          {country.code}
                        </span>
                        <span>{country.nameFr}</span>
                        <span className="text-xs text-slate-400">({country.region})</span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Statut public :{' '}
                        <strong className={isOpen ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {isOpen ? 'Ouvert au public' : currentState === 'bientot' ? 'En préparation' : currentState === 'ouvert_admin_seulement' ? 'Admin uniquement' : 'Caché'}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Interrupteur 1-clic Ouvert / En préparation */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOpen}
                        aria-label={`Basculer l'ouverture de ${country.nameFr}`}
                        disabled={isBusy}
                        onClick={() => void applyCountryStateUpdate(isOpen ? 'bientot' : 'ouvert')}
                        className={`min-h-[44px] inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                          isOpen
                            ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                            : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-amber-50 hover:border-amber-400 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isOpen ? 'bg-white' : 'bg-amber-500'
                          }`}
                        />
                        <span>{isBusy ? 'Mise à jour...' : isOpen ? 'Ouvert' : 'En préparation'}</span>
                      </button>

                      <select
                        value={currentState}
                        disabled={isBusy}
                        aria-label={`Statut avancé pour ${country.nameFr}`}
                        onChange={(e) => {
                          const nextState = e.target.value as UNCountryState;
                          void applyCountryStateUpdate(nextState);
                        }}
                        className={`px-2 py-1 text-xs font-semibold rounded-lg border ${
                          currentState === 'ouvert'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : currentState === 'ouvert_admin_seulement'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-200'
                            : currentState === 'bientot'
                            ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <option value="ouvert">Ouvert</option>
                        <option value="ouvert_admin_seulement">Ouvert admin seulement</option>
                        <option value="bientot">En préparation</option>
                        <option value="cache">Caché</option>
                      </select>

                      {onAdminPreviewCountry && (
                        <button
                          type="button"
                          onClick={() => onAdminPreviewCountry(country.code)}
                          className="min-h-[44px] px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-lg"
                        >
                          Aperçu Admin
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedCountryCode(country.code)}
                        className="min-h-[44px] px-2 py-1 text-xs font-semibold text-teal-700 dark:text-teal-400 underline"
                      >
                        Fiche
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Fiche de paramétrage du pays sélectionné (C5.4 & C5.5) */}
            {selectedCountryCode && (
              <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm px-2 py-0.5 bg-slate-200 dark:bg-slate-800 rounded font-bold">
                      {selectedCountryCode}
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Fiche Pays :{' '}
                      {UN_COUNTRIES_REGISTRY.find((c: UNCountryMeta) => c.code === selectedCountryCode)?.nameFr ||
                        selectedCountryCode}
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    Statut actuel :{' '}
                    <strong>
                      {countryStates[selectedCountryCode] ||
                        UN_COUNTRIES_REGISTRY.find((c: UNCountryMeta) => c.code === selectedCountryCode)?.initialState ||
                        'cache'}
                    </strong>
                  </span>
                </div>

                {/* Paramètres pays dans le tableau de bord */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-xs mb-1 font-medium text-slate-500">
                      Monnaie officielle
                    </label>
                    <input
                      type="text"
                      disabled
                      placeholder="Selon devise locale"
                      className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1 font-medium text-slate-500">
                      Frais de dossier
                    </label>
                    <input
                      type="text"
                      disabled
                      placeholder="Paramétrable avant ouverture"
                      className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1 font-medium text-slate-500">
                      Plafond visites / jour
                    </label>
                    <input
                      type="text"
                      disabled
                      placeholder="1 changement ville / 2 même ville"
                      className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1 font-medium text-slate-500">
                      Taux TVA applicable
                    </label>
                    <input
                      type="text"
                      disabled
                      placeholder="Selon régime fiscal local"
                      className="w-full min-h-[44px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-500"
                    />
                  </div>
                </div>

                {/* Garantie de non-contamination (C5.5) */}
                <div className="p-3.5 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 rounded-xl flex items-start gap-2.5 text-xs text-teal-950 dark:text-teal-200">
                  <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      Garantie d'étanchéité stricte (Test de non-contamination validé)
                    </p>
                    <p className="text-teal-900/90 dark:text-teal-300/90 leading-relaxed">
                      L'activation d'un nouveau pays (ex: Côte d'Ivoire) ne contamine jamais l'espace
                      avec les données du Bénin : aucune fiche béninoise, aucun contact d'urgence béninois,
                      ni aucun texte juridique béninois n'est affiché. Tout pays non ouvert renvoie une
                      interdiction HTTP 403 « Pas encore disponible ».
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 2: GESTION DES 11 PHOTOGRAPHIES (C1) */}
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Photographies du Catalogue · 11 Visuels Déployés (C1)</span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Statuts, Étiquettes &amp; Traçabilité des Visuels
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indicateurs modifiables par l'administrateur : « propre à l'établissement » (sans étiquette),
                « d'illustration » ou « à vérifier » (affiche l'étiquette discrète "Photo d'illustration").
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.entries(EDITORIAL_IMAGES).map(([imgKey, meta]) => {
                const currentOverride = photoOverrides[imgKey];
                const currentIndicator: PhotoIndicatorType =
                  currentOverride?.indicator || meta.indicator || 'illustration';
                const currentSourceLicense =
                  currentOverride?.sourceAndLicense !== undefined
                    ? currentOverride.sourceAndLicense
                    : meta.license || 'Inconnu';
                const showBadge = currentIndicator === 'illustration' || currentIndicator === 'a_verifier';

                return (
                  <div
                    key={imgKey}
                    className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      {/* Image Preview */}
                      <div className="relative w-24 h-20 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0">
                        <img
                          src={meta.src}
                          alt={meta.alt}
                          className="w-full h-full object-cover"
                        />
                        {showBadge && (
                          <span className="absolute bottom-1 right-1 text-xs font-medium px-1.5 py-0.5 rounded bg-slate-950/75 text-white backdrop-blur-xs">
                            Illustration
                          </span>
                        )}
                      </div>

                      {/* Meta Info */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <code className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400 truncate">
                            {imgKey}
                          </code>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                              currentIndicator === 'propre_etablissement'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : currentIndicator === 'illustration'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {currentIndicator === 'propre_etablissement'
                              ? 'Propre établissement'
                              : currentIndicator === 'illustration'
                              ? "D'illustration"
                              : 'À vérifier'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {meta.alt}
                        </p>
                      </div>
                    </div>

                    {/* Edit Form for this photo */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <label className="block text-xs font-medium mb-1 text-slate-500">
                          Indicateur d'origine
                        </label>
                        <select
                          value={currentIndicator}
                          onChange={(e) => {
                            const nextIndicator = e.target.value as PhotoIndicatorType;
                            setPhotoOverrides((prev) => ({
                              ...prev,
                              [imgKey]: {
                                indicator: nextIndicator,
                                sourceAndLicense: currentSourceLicense,
                              },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                        >
                          <option value="illustration">D'illustration (affiche étiquette)</option>
                          <option value="a_verifier">À vérifier (affiche étiquette)</option>
                          <option value="propre_etablissement">Propre à l'établissement (sans étiquette)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1 text-slate-500">
                          Source et licence
                        </label>
                        <input
                          type="text"
                          value={currentSourceLicense}
                          onChange={(e) => {
                            const nextSrcLic = e.target.value;
                            setPhotoOverrides((prev) => ({
                              ...prev,
                              [imgKey]: {
                                indicator: currentIndicator,
                                sourceAndLicense: nextSrcLic,
                              },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono"
                          placeholder="inconnu"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                      <span>Auteur : Inconnu (Génération IA)</span>
                      <span>
                        Affichage : {showBadge ? 'Étiquette active' : 'Aucune étiquette (photo propre)'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {identityModalContext && (
        <IdentityVerificationModal
          reservation={identityModalContext.reservation}
          viewerRole="admin"
          initialMetadata={adminIdentityByRes[identityModalContext.reservation.id] || null}
          vaultKeyConfirmedByOwner={Boolean(countrySetting?.vaultKeyConfirmedByOwner)}
          onClose={() => setIdentityModalContext(null)}
          onNotify={onNotify}
        />
      )}

      {isAdmin && (
        <AdminCatalogueModal
          isOpen={tableModalState.isOpen}
          mode={tableModalState.mode}
          item={tableModalState.item}
          defaultCountryCode={tableCountryCode}
          defaultCityId={
            tableModalState.cityId ||
            (tableCityFilter !== 'all' ? tableCityFilter : tableCountryDef.cities[0]?.id)
          }
          onClose={() => setTableModalState((prev) => ({ ...prev, isOpen: false }))}
          onSave={onAdminUpsertCatalogueService}
          onDelete={onAdminDeleteCatalogueService}
        />
      )}

      {isAdmin && tableDeleteConfirmItem && onAdminDeleteCatalogueService && (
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
              <strong>{tableDeleteConfirmItem.title}</strong> » ?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setTableDeleteConfirmItem(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = tableDeleteConfirmItem;
                  setTableDeleteConfirmItem(null);
                  await onAdminDeleteCatalogueService(target.id);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-rose-700 hover:bg-rose-800 text-white"
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        </div>
      )}
      {isAdmin && noShowConfirmReservationId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Signaler une non-présentation (No-Show)
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirmer le signalement de non-présentation (No-Show) pour cette réservation ? La caution sera conservée. Si le client atteint 2 no-shows, son compte sera automatiquement bloqué.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={submittingNoShow}
                onClick={() => setNoShowConfirmReservationId(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={submittingNoShow}
                onClick={() => void confirmReportNoShow()}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-rose-700 hover:bg-rose-800 text-white disabled:opacity-50"
              >
                {submittingNoShow ? 'Enregistrement...' : 'Confirmer le No-Show'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

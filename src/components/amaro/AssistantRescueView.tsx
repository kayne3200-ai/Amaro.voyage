import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  FolderKanban,
  MapPin,
  MessageCircle,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  PENDING_ASSISTANT_DRAFT_KEY,
  type AssistantBudgetPack,
  type AssistantBudgetPacksResponse,
  type AssistantChatHistoryItem,
  type AssistantDraftItinerary,
  type AssistantQuickAction,
  type AssistantSuggestionItem,
  type CurrencyCode,
  type EmergencyNumberEntry,
  type JourneyFolderDoc,
  type JourneyItemDoc,
  type LocaleCode,
  type ServiceCategory,
} from '../../types/amaro';
export { PENDING_ASSISTANT_DRAFT_KEY };
export const PENDING_ASSISTANT_PACK_KEY = 'amaro_pending_assistant_pack_v1';
export function getScopedPendingAssistantDraftKey(uid?: string | null): string {
  return uid
    ? `${PENDING_ASSISTANT_DRAFT_KEY}_${uid}`
    : `${PENDING_ASSISTANT_DRAFT_KEY}_guest`;
}
export function getScopedPendingAssistantPackKey(uid?: string | null): string {
  return uid
    ? `${PENDING_ASSISTANT_PACK_KEY}_${uid}`
    : `${PENDING_ASSISTANT_PACK_KEY}_guest`;
}
import { useCountriesRegistry } from '../../data/lightCountriesRegistry';
import {
  cleanClientSettingValue,
  DEFAULT_EMERGENCY_NUMBERS_BJ,
  OWNER_PLACEHOLDER,
} from '../../data/amaroGovernanceDefaults';
import { authorizedFetch } from '../../lib/apiClient';
import {
  addDaysIso,
  computeAutoDailyBudget,
  DEFAULT_CI_VALIDATION_POLICY,
  getDefaultStayDates,
  getTodayIso,
  sanitizePlainText,
  validateBudgetCoherence,
  validateStayDates,
  validateTravelersBreakdown,
} from '../../lib/formValidation';
import { NumericField } from './NumericField';

interface AssistantRescueViewProps {
  mode: 'assistant' | 'rescue';
  locale: LocaleCode;
  authUserUid?: string | null;
  activeFolder: JourneyFolderDoc | null;
  folderItems: JourneyItemDoc[];
  sessionDraft?: AssistantDraftItinerary | null;
  onUpdateSessionDraft?: (draft: AssistantDraftItinerary | null) => void;
  isSignedIn?: boolean;
  clientDisplayName?: string;
  emergencyNumbers?: EmergencyNumberEntry[];
  supportWhatsappNumber?: string;
  onOpenExplorer?: (cityId?: string, category?: ServiceCategory, itemId?: string) => void;
  onOpenJourney?: () => void;
  onRequireSignIn?: () => void;
  onApplyAssistantDraft?: (draft: AssistantDraftItinerary) => Promise<void>;
  selectedCountryCode?: string;
  minBookingAdvanceDays?: number;
  maxStayNights?: number;
  maxTravelersPerFolder?: number;
  ciBudgetMinPerTravelerDayXof?: number;
  ciBudgetMaxPerTravelerDayXof?: number;
  onPackBooked?: (result: {
    folderId: string;
    reservationsCount: number;
    packTitle: string;
  }) => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedItems?: AssistantSuggestionItem[];
  suggestedActions?: AssistantQuickAction[];
  draftItinerary?: AssistantDraftItinerary;
  canOfferFolderGeneration?: boolean;
}

const SESSION_CHAT_KEY_PREFIX = 'amaro_assistant_chat_v3';

function makeInitialWelcome(
  locale: LocaleCode,
  countryName = 'Côte d’Ivoire',
  city1 = 'Abidjan',
  city2 = 'Grand-Bassam'
): ChatTurn {
  return {
    id: 'welcome',
    role: 'assistant',
    content:
      locale === 'en'
        ? `Hello and welcome to AMARO! Tell me your destination, duration, travelers count, or budget—for example "5 days in ${city1} and ${city2} for 2 people", "A calm boutique hotel" or "I am new to ${countryName}".`
        : `Bonjour et bienvenue sur AMARO ! Écrivez-moi librement, comme à un conseiller humain : par exemple « 5 jours à ${city1} et ${city2} pour 2 personnes », « Un hôtel calme » ou « Je ne connais pas encore ${countryName} ».`,
    timestamp: new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function AssistantRescueView({
  mode,
  locale,
  authUserUid = null,
  activeFolder,
  folderItems,
  sessionDraft,
  onUpdateSessionDraft,
  isSignedIn,
  clientDisplayName,
  emergencyNumbers = DEFAULT_EMERGENCY_NUMBERS_BJ,
  supportWhatsappNumber,
  onOpenExplorer,
  onOpenJourney,
  onRequireSignIn,
  onApplyAssistantDraft,
  selectedCountryCode = 'CI',
  minBookingAdvanceDays = DEFAULT_CI_VALIDATION_POLICY.minAdvanceDays,
  maxStayNights = DEFAULT_CI_VALIDATION_POLICY.maxStayNights,
  maxTravelersPerFolder = DEFAULT_CI_VALIDATION_POLICY.maxTravelers,
  ciBudgetMinPerTravelerDayXof = DEFAULT_CI_VALIDATION_POLICY.minPerTravelerDayXof,
  ciBudgetMaxPerTravelerDayXof = DEFAULT_CI_VALIDATION_POLICY.maxPerTravelerDayXof,
  onPackBooked,
}: AssistantRescueViewProps) {
  const countriesRegistry = useCountriesRegistry(selectedCountryCode);
  const activeCountry = React.useMemo(() => {
    return (
      countriesRegistry.find((c) => c.code === selectedCountryCode) ||
      countriesRegistry.find((c) => c.code === 'CI') ||
      countriesRegistry[0]
    );
  }, [countriesRegistry, selectedCountryCode]);

  const chatStorageKey = `${SESSION_CHAT_KEY_PREFIX}_${authUserUid || 'guest'}_${activeCountry.code}`;
  const scopedDraftKey = getScopedPendingAssistantDraftKey(authUserUid);
  const scopedPackKey = getScopedPendingAssistantPackKey(authUserUid);
  const minAllowedArrivalIso = addDaysIso(
    getTodayIso(),
    Math.max(0, minBookingAdvanceDays)
  );

  const [shareFolderWithAi, setShareFolderWithAi] = useState<boolean>(true);
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [chatInputError, setChatInputError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isApplyingDraft, setIsApplyingDraft] = useState<boolean>(false);
  const [activeDraftState, setActiveDraftState] = useState<AssistantDraftItinerary | null>(
    sessionDraft || null
  );

  // 3-Pack Budget Generator (Arrivée -> Départ)
  const [packBudgetInput, setPackBudgetInput] = useState<string>('450000');
  const [packCurrency, setPackCurrency] = useState<CurrencyCode>(() =>
    activeCountry.currency === 'EUR' || activeCountry.currency === 'USD'
      ? activeCountry.currency
      : 'XOF'
  );
  const [packDaysCount, setPackDaysCount] = useState<number>(4);
  const [packTravelersCount, setPackTravelersCount] = useState<number>(2);
  const [packStartDate, setPackStartDate] = useState<string>(
    () => getDefaultStayDates(minBookingAdvanceDays, 4).arrivalDate
  );
  const [packArrivalCityId, setPackArrivalCityId] = useState<string>(
    () => activeCountry.cities[0]?.id || 'abidjan'
  );
  const [packsLoading, setPacksLoading] = useState<boolean>(false);
  const [packsError, setPacksError] = useState<string | null>(null);
  const [packFieldErrors, setPackFieldErrors] = useState<{
    budget?: string;
    daysCount?: string;
    travelersCount?: string;
    startDate?: string;
  }>({});
  const [packsResult, setPacksResult] = useState<AssistantBudgetPacksResponse | null>(null);
  const [bookingPackTier, setBookingPackTier] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatTurn[]>(() => {
    try {
      const saved = sessionStorage.getItem(chatStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatTurn[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage issues
    }
    const c1 = activeCountry.cities[0]?.name || 'la capitale';
    const c2 = activeCountry.cities[1]?.name || activeCountry.cities[0]?.name || 'les côtes';
    return [makeInitialWelcome(locale, activeCountry.nameFr, c1, c2)];
  });

  // Dynamic Rescue incident form state
  const [incidentType, setIncidentType] = useState<string>('retard_vol_transport');
  const [incidentStepId, setIncidentStepId] = useState<string>('');
  const [incidentCity, setIncidentCity] = useState<string>(
    () => activeFolder?.primaryCityId || activeCountry.cities[0]?.id || 'capitale'
  );
  const [incidentCategory, setIncidentCategory] = useState<ServiceCategory>('accommodation');
  const [incidentNotes, setIncidentNotes] = useState<string>('');
  const [incidentNotesError, setIncidentNotesError] = useState<string | null>(null);
  const [incidentLoading, setIncidentLoading] = useState<boolean>(false);
  const [incidentResult, setIncidentResult] = useState<{
    guidance: string;
    alternatives: Array<{
      id: string;
      title: string;
      cityId: string;
      category: ServiceCategory;
      priceAmount: number;
      currency?: string;
      priceKnown: boolean;
      isPartnerVerified: boolean;
    }>;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [mode]);

  useEffect(() => {
    if (sessionDraft) {
      setActiveDraftState(sessionDraft);
    }
  }, [sessionDraft]);

  useEffect(() => {
    const validCityIds = new Set(activeCountry.cities.map((c) => c.id));
    if (!validCityIds.has(incidentCity) && activeCountry.cities.length > 0) {
      setIncidentCity(activeCountry.cities[0].id);
    }
    if (!validCityIds.has(packArrivalCityId) && activeCountry.cities.length > 0) {
      setPackArrivalCityId(activeCountry.cities[0].id);
    }
    setIncidentResult(null);
    setPacksResult(null);
  }, [activeCountry.code, activeCountry.cities, incidentCity, packArrivalCityId]);

  useEffect(() => {
    setPacksResult(null);
    setPacksError(null);
    setPackFieldErrors({});
    if (!sessionDraft) {
      setActiveDraftState(null);
    }
  }, [authUserUid, sessionDraft]);

  const handleGenerateThreePacks = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(packBudgetInput);
    const nextFieldErrors: {
      budget?: string;
      daysCount?: string;
      travelersCount?: string;
      startDate?: string;
    } = {};

    const cleanDays = Math.trunc(Number(packDaysCount));
    if (!Number.isInteger(Number(packDaysCount)) || cleanDays < 2 || cleanDays > Math.min(30, maxStayNights + 1)) {
      nextFieldErrors.daysCount = `Indiquez entre 2 et ${Math.min(30, maxStayNights + 1)} jours (ex. : 5).`;
    }

    const travCheck = validateTravelersBreakdown({
      travelersCount: packTravelersCount,
      adultsCount: packTravelersCount,
      childrenCount: 0,
      maxTravelers: maxTravelersPerFolder,
    });
    if (!travCheck.valid) {
      nextFieldErrors.travelersCount =
        travCheck.errors.travelersCount || 'Nombre de voyageurs invalide (ex. : 2).';
    }

    const endIsoForPack = addDaysIso(
      packStartDate,
      Math.max(1, (Number.isInteger(cleanDays) && cleanDays >= 2 ? cleanDays : 4) - 1)
    );
    const dateCheck = validateStayDates({
      arrivalDate: packStartDate,
      departureDate: endIsoForPack,
      minAdvanceDays: minBookingAdvanceDays,
      maxStayNights: Math.min(30, maxStayNights),
    });
    if (!dateCheck.valid) {
      nextFieldErrors.startDate =
        dateCheck.errors.arrivalDate ||
        dateCheck.errors.departureDate ||
        `Choisissez une arrivée à partir du ${minAllowedArrivalIso}.`;
    }

    const budgetCheck = validateBudgetCoherence({
      totalBudget: numericBudget,
      daysCount: Number.isInteger(cleanDays) && cleanDays >= 2 ? cleanDays : 4,
      travelersCount: Math.max(1, Math.trunc(Number(packTravelersCount) || 1)),
      currency: packCurrency,
      minPerTravelerDayXof: ciBudgetMinPerTravelerDayXof,
      maxPerTravelerDayXof: ciBudgetMaxPerTravelerDayXof,
    });
    if (!budgetCheck.valid) {
      nextFieldErrors.budget =
        budgetCheck.errors.totalBudget ||
        'Budget incohérent pour la durée et le nombre de voyageurs (ex. : 450 000 FCFA).';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setPackFieldErrors(nextFieldErrors);
      setPacksError('Merci de corriger les champs signalés avant de calculer les propositions.');
      return;
    }

    setPackFieldErrors({});
    setPacksError(null);
    setPacksLoading(true);
    try {
      const res = await authorizedFetch('/api/amaro/assistant/generate-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: activeCountry.code,
          budgetInput: Math.round(numericBudget),
          currency: packCurrency,
          daysCount: cleanDays,
          travelersCount: Math.trunc(Number(packTravelersCount)),
          startDateIso: packStartDate,
          arrivalCityId: packArrivalCityId,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setPacksError(body.error || 'Impossible de générer vos 3 packs pour le moment.');
        return;
      }
      setPacksResult(body as AssistantBudgetPacksResponse);
    } catch {
      setPacksError('Erreur réseau lors de la génération des 3 packs.');
    } finally {
      setPacksLoading(false);
    }
  };

  const handleBookChosenPack = async (pack: AssistantBudgetPack) => {
    const payload = {
      countryCode: activeCountry.code,
      tier: pack.tier,
      budgetInput: Math.round(Number(packBudgetInput)),
      currency: packCurrency,
      daysCount: Math.trunc(Number(packDaysCount)),
      travelersCount: Math.trunc(Number(packTravelersCount)),
      startDateIso: packStartDate,
      arrivalCityId: packArrivalCityId,
      confirmCreateReservations: true,
    };

    if (!isSignedIn) {
      try {
        sessionStorage.setItem(scopedPackKey, JSON.stringify(payload));
      } catch {
        // ignore storage error
      }
      onRequireSignIn?.();
      return;
    }

    setPacksError(null);
    setBookingPackTier(pack.tier);
    try {
      const res = await authorizedFetch('/api/amaro/assistant/book-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setPacksError(body.error || 'Impossible de créer les réservations pour ce pack.');
        return;
      }
      try {
        sessionStorage.removeItem(scopedPackKey);
      } catch {
        // ignore
      }
      onPackBooked?.({
        folderId: String(body.folderId),
        reservationsCount: Number(body.reservationsCount || 0),
        packTitle: pack.tierLabel,
      });
    } catch {
      setPacksError('Erreur réseau lors de la création des réservations du pack.');
    } finally {
      setBookingPackTier(null);
    }
  };

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(chatStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatTurn[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    const c1 = activeCountry.cities[0]?.name || 'la capitale';
    const c2 = activeCountry.cities[1]?.name || activeCountry.cities[0]?.name || 'les côtes';
    setMessages([makeInitialWelcome(locale, activeCountry.nameFr, c1, c2)]);
  }, [chatStorageKey, activeCountry.nameFr, activeCountry.cities, locale]);

  useEffect(() => {
    try {
      sessionStorage.setItem(chatStorageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // ignore storage issues
    }
    if (messages.length > 1) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, chatStorageKey]);

  const rescueCountry = activeCountry;

  const displayedEmergencyNumbers: EmergencyNumberEntry[] = React.useMemo(() => {
    if (rescueCountry.code === 'BJ') {
      return emergencyNumbers;
    }
    return rescueCountry.emergencyNumbers.map((em, idx) => ({
      id: `${rescueCountry.code}-em-${idx}`,
      labelFr: em.serviceFr,
      zoneFr: rescueCountry.nameFr,
      serviceFr: em.serviceFr,
      serviceEn: em.serviceEn,
      number: em.number,
      source: em.sourceNote,
      verifiedDate: '2026',
      verifiedByOwner: true,
    }));
  }, [rescueCountry, emergencyNumbers]);

  const cleanWhatsappDigits = (supportWhatsappNumber || '')
    .replace(/[^0-9]/g, '')
    .trim();
  const hasRealWhatsapp =
    cleanWhatsappDigits.length >= 8 &&
    supportWhatsappNumber !== OWNER_PLACEHOLDER;

  const whatsappPrefilledHref = hasRealWhatsapp
    ? `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(
        `Bonjour AMARO.VOYAGE, je suis ${clientDisplayName || 'voyageur'} · Dossier : ${
          activeFolder?.id || 'en préparation'
        } · Ville : ${activeFolder?.primaryCityId || incidentCity} · Besoin d'accompagnement.`
      )}`
    : '';

  const handleResetConversation = () => {
    const c1 = activeCountry.cities[0]?.name || 'la capitale';
    const c2 = activeCountry.cities[1]?.name || activeCountry.cities[0]?.name || 'les côtes';
    const fresh = [makeInitialWelcome(locale, activeCountry.nameFr, c1, c2)];
    setMessages(fresh);
    setActiveDraftState(null);
    onUpdateSessionDraft?.(null);
    try {
      sessionStorage.removeItem(chatStorageKey);
      sessionStorage.removeItem(scopedDraftKey);
      sessionStorage.removeItem(scopedPackKey);
    } catch {
      // ignore
    }
  };

  const handleGenerateOrApplyDraft = async (existingDraft?: AssistantDraftItinerary) => {
    setIsApplyingDraft(true);
    try {
      let draft = existingDraft || activeDraftState;
      if (!draft) {
        const defaultCities = activeCountry.cities.slice(0, 2).map((c) => c.id);
        const res = await authorizedFetch('/api/amaro/assistant/generate-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            countryCode: activeCountry.code,
            preferredCities: activeFolder?.primaryCityId ? [activeFolder.primaryCityId] : defaultCities,
            daysCount: 3,
            travelersCount: activeFolder?.travelersCount || 2,
          }),
        });
        if (res.ok) {
          const body = await res.json();
          draft = (body.draftItinerary || body.draft) as AssistantDraftItinerary;
        }
      }
      if (!draft) return;

      setActiveDraftState(draft);
      onUpdateSessionDraft?.(draft);
      try {
        sessionStorage.setItem(scopedDraftKey, JSON.stringify(draft));
      } catch {
        // ignore
      }

      if (!isSignedIn) {
        // Allow unauthenticated preview directly in Journey Hub without hard blocking
        onOpenJourney?.();
        return;
      }

      if (onApplyAssistantDraft) {
        await onApplyAssistantDraft(draft);
      } else {
        onOpenJourney?.();
      }
    } finally {
      setIsApplyingDraft(false);
    }
  };

  const handleTriggerQuickAction = (action: AssistantQuickAction, turnDraft?: AssistantDraftItinerary) => {
    if (action.kind === 'generate_draft' || action.kind === 'generate_draft_folder') {
      void handleGenerateOrApplyDraft(turnDraft || activeDraftState || undefined);
    } else if (action.kind === 'explore_benin') {
      onOpenExplorer?.();
    } else if (action.kind === 'filter_city') {
      onOpenExplorer?.(action.cityId, action.category);
    } else if (action.kind === 'open_journey') {
      onOpenJourney?.();
    } else if (action.kind === 'sign_in') {
      onRequireSignIn?.();
    }
  };

  const handleSendQuestion = async (questionText: string) => {
    if (isSending) return;
    const textCheck = sanitizePlainText(questionText, {
      fieldLabel: 'Votre demande',
      required: true,
      maxLength: 1000,
    });
    if (!textCheck.valid) {
      setChatInputError(textCheck.error || 'Saisissez un message valide (ex. : 4 jours à Abidjan).');
      return;
    }
    const trimmed = textCheck.value || '';
    setChatInputError(null);

    const nowTime = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const priorHistory: AssistantChatHistoryItem[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-14)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const userMsg: ChatTurn = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      timestamp: nowTime,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');
    setIsSending(true);

    try {
      const journeyContext =
        shareFolderWithAi && activeFolder
          ? {
              title: activeFolder.title,
              countryCode: activeFolder.countryCode,
              primaryCityId: activeFolder.primaryCityId,
              dates: `${activeFolder.startDate} -> ${activeFolder.endDate}`,
              travelersCount: activeFolder.travelersCount,
              budget: `${activeFolder.totalBudget} ${activeFolder.currency}`,
              scheduledSteps: folderItems.map((it) => ({
                title: it.serviceTitle,
                city: it.cityId,
                date: it.date,
                time: it.startTime,
                stage: it.stage,
              })),
            }
          : null;

      const assistantMsgId = `${Date.now()}-a`;
      const res = await authorizedFetch('/api/amaro/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: activeCountry.code,
          message: trimmed,
          history: priorHistory,
          locale,
          journeyContext,
          activeDraft: activeDraftState || sessionDraft || null,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedContent = '';

        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: '',
            timestamp: new Date().toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const block of parts) {
            const lines = block.split('\n');
            let event = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event: ')) {
                event = line.slice(7).trim();
              } else if (line.startsWith('data: ')) {
                dataStr = line.slice(6).trim();
              }
            }
            if (!dataStr) continue;
            try {
              const parsed = JSON.parse(dataStr);
              if (event === 'token' && parsed.text) {
                streamedContent += parsed.text;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: streamedContent } : m
                  )
                );
              } else if (event === 'result') {
                if (parsed.draftItinerary) {
                  setActiveDraftState(parsed.draftItinerary);
                  onUpdateSessionDraft?.(parsed.draftItinerary);
                  try {
                    sessionStorage.setItem(
                      scopedDraftKey,
                      JSON.stringify(parsed.draftItinerary)
                    );
                  } catch {
                    // ignore
                  }
                }
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: parsed.reply || streamedContent,
                          suggestedItems: Array.isArray(parsed.suggestedItems)
                            ? parsed.suggestedItems
                            : undefined,
                          suggestedActions: Array.isArray(parsed.suggestedActions)
                            ? parsed.suggestedActions
                            : undefined,
                          draftItinerary: parsed.draftItinerary || undefined,
                          canOfferFolderGeneration: Boolean(
                            parsed.canOfferFolderGeneration
                          ),
                        }
                      : m
                  )
                );
              }
            } catch {
              // ignore parse errors on partial frames
            }
          }
        }
        return;
      }

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok || !data?.reply) {
        const politeFallback =
          res.status === 403
            ? data?.error ||
              'Cette destination est actuellement en préparation sur AMARO et n’accepte pas encore de requêtes.'
            : res.status === 429
            ? 'Je reçois beaucoup de questions en ce moment. Laissez-moi quelques instants puis réécrivez-moi votre souhait, je vous répondrai avec plaisir.'
            : 'Je veux être sûr de bien vous comprendre. Vous souhaitez des informations sur une destination, un hébergement ou l’organisation de votre voyage ?';

        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: politeFallback,
            timestamp: new Date().toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);
        return;
      }

      if (data.draftItinerary) {
        setActiveDraftState(data.draftItinerary);
        onUpdateSessionDraft?.(data.draftItinerary);
        try {
          sessionStorage.setItem(
            scopedDraftKey,
            JSON.stringify(data.draftItinerary)
          );
        } catch {
          // ignore
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: String(data.reply),
          timestamp: new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          suggestedItems: Array.isArray(data.suggestedItems)
            ? data.suggestedItems
            : undefined,
          suggestedActions: Array.isArray(data.suggestedActions)
            ? data.suggestedActions
            : undefined,
          draftItinerary: data.draftItinerary || undefined,
          canOfferFolderGeneration: Boolean(data.canOfferFolderGeneration),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content:
            'Je veux être sûr de bien vous comprendre. Vous souhaitez des informations sur une destination, un hébergement ou l’organisation de votre voyage ?',
          timestamp: new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    const notesCheck = sanitizePlainText(incidentNotes, {
      fieldLabel: 'Précisions sur l’imprévu',
      required: false,
      maxLength: 600,
    });
    if (!notesCheck.valid) {
      setIncidentNotesError(notesCheck.error || 'Précisions invalides.');
      return;
    }
    setIncidentNotesError(null);
    setIncidentLoading(true);
    try {
      const res = await authorizedFetch('/api/amaro/rescue/incident', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: rescueCountry.code,
          incidentType,
          cityId: incidentCity,
          category: incidentCategory,
          folderId: activeFolder?.id,
          description: notesCheck.value,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setIncidentResult({
          guidance: String(data.guidance || ''),
          alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
        });
      } else if (res.status === 403) {
        setIncidentResult({
          guidance: 'Cette destination est actuellement en préparation sur AMARO.',
          alternatives: [],
        });
      }
    } finally {
      setIncidentLoading(false);
    }
  };

  if (mode === 'rescue') {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-8 pb-24 md:pb-12 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
            <ShieldAlert className="w-4 h-4" />
            <span>Amaro Rescue · Assistance Dynamique &amp; Numéros Officiels Unifiés</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Signaler un imprévu et accéder aux numéros d’urgence
          </h1>
          <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-3.5">
            Avertissement légal obligatoire : Amaro Rescue facilite la replanification et l’orientation rapide mais <strong>ne remplace jamais les services d’urgence officiels de l’État</strong>, les forces de sécurité ou un avis médical d’urgence.
          </p>
        </div>

        {/* Unified Single Emergency Numbers List (5.5) */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayedEmergencyNumbers.map((num) => {
            const isPlaceholder = num.number === OWNER_PLACEHOLDER;
            return (
              <div
                key={num.id}
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs text-slate-500">{num.zoneFr}</span>
                    {!num.verifiedByOwner && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                        numéro à confirmer
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {num.labelFr}
                  </h2>
                </div>

                {isPlaceholder ? (
                  <div className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-center">
                    Numéro local en cours de vérification
                  </div>
                ) : (
                  <a
                    href={`tel:${num.number}`}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-mono font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors tabular-nums"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Appeler le {num.number}</span>
                  </a>
                )}
              </div>
            );
          })}
        </section>

        {/* Dynamic Incident Replanning Tool + Human WhatsApp Handoff (6.5) */}
        <section className="p-6 bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-800 rounded-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Signaler un imprévu sur mon voyage (recherche immédiate de solutions)
              </h2>
              <p className="text-xs text-slate-500">
                Sélectionnez votre situation pour obtenir la marche à suivre et jusqu’à 3 alternatives réelles dans la même ville (Partenaires AMARO en priorité).
              </p>
            </div>

            {hasRealWhatsapp ? (
              <a
                href={whatsappPrefilledHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Contacter AMARO sur WhatsApp</span>
              </a>
            ) : (
              <span className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium border border-slate-200 dark:border-slate-700">
                <MessageCircle className="w-4 h-4 text-teal-600" />
                Assistance directe disponible ci-dessous via votre dossier
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleReportIncident(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {folderItems.length > 0 && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Étape concernée de votre voyage (optionnel) :
                </label>
                <select
                  value={incidentStepId}
                  onChange={(e) => {
                    const stepId = e.target.value;
                    setIncidentStepId(stepId);
                    const found = folderItems.find((it) => it.id === stepId);
                    if (found) {
                      if (found.cityId) setIncidentCity(found.cityId);
                      if (found.category) setIncidentCategory(found.category);
                    }
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                >
                  <option value="">Sélectionner une étape de l’agenda (ou saisir librement ci-dessous)</option>
                  {folderItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.date ? `${it.date} · ` : ''}{it.serviceTitle} ({it.cityId})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <select
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            >
              <option value="retard_vol_transport">Retard de vol ou de transport</option>
              <option value="prestataire_injoignable">Prestataire injoignable / refus sur place</option>
              <option value="meteo_acces">Intempéries ou route coupée</option>
              <option value="perte_documents">Perte de passeport ou documents</option>
              <option value="autre">Autre imprévu logistique</option>
            </select>

            <select
              value={incidentCity}
              onChange={(e) => setIncidentCity(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            >
              {rescueCountry.cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={incidentCategory}
              onChange={(e) => setIncidentCategory(e.target.value as ServiceCategory)}
              className="min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            >
              <option value="accommodation">Chercher un hébergement alternatif</option>
              <option value="transport">Chercher un transport alternatif</option>
              <option value="site">Chercher une visite alternative</option>
              <option value="restaurant">Chercher un restaurant alternatif</option>
              <option value="translation">Chercher un interprète / accompagnateur</option>
            </select>

            <div className="sm:col-span-2">
              <input
                type="text"
                maxLength={600}
                value={incidentNotes}
                onChange={(e) => {
                  setIncidentNotes(e.target.value);
                  if (incidentNotesError) setIncidentNotesError(null);
                }}
                placeholder="Précisez l'heure ou le contexte (optionnel)..."
                className={`w-full min-h-[44px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                  incidentNotesError
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {incidentNotesError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                  {incidentNotesError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={incidentLoading}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800"
            >
              {incidentLoading ? 'Recherche en cours...' : 'Trouver des solutions réelles'}
            </button>
          </form>

          {incidentResult && (
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-slate-950 border border-amber-200 dark:border-slate-800 space-y-3 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {incidentResult.guidance}
              </p>
              {incidentResult.alternatives.length === 0 ? (
                <p className="text-slate-600 dark:text-slate-400">
                  Aucune alternative exacte recensée dans cette ville pour cette catégorie. Vous pouvez élargir la recherche dans le catalogue ou contacter l’équipe humaine AMARO.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {incidentResult.alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => onOpenExplorer?.(alt.cityId, alt.category, alt.id)}
                      className="text-left p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 space-y-1"
                    >
                      <span className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                        {alt.isPartnerVerified ? 'Partenaire AMARO' : 'Recensé, non vérifié'}
                      </span>
                      <strong className="block text-xs text-slate-900 dark:text-white">
                        {alt.title}
                      </strong>
                      <span className="text-xs font-mono text-slate-500">
                        {alt.priceKnown
                          ? `${alt.priceAmount.toLocaleString('fr-FR')} ${alt.currency || rescueCountry.currency}`
                          : 'Tarif sur demande'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Practical Guidance */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2.5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Procédure en cas de perte de passeport ou documents ({rescueCountry.nameFr})
            </h3>
            <ol className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside">
              <li>
                Rendez-vous au commissariat de <strong>police locale</strong> le plus proche pour établir une déclaration officielle de perte.
              </li>
              <li>
                Présentez cette déclaration auprès de votre <strong>ambassade ou consulat</strong> en {rescueCountry.nameFr} pour obtenir un laissez-passer.
              </li>
              <li>
                Retrouvez vos références de séjour dans votre <strong>Dossier de Voyage AMARO</strong>.
              </li>
            </ol>
          </section>

          <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2.5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Règles locales vérifiées ({rescueCountry.nameFr})
            </h3>
            <ul className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 space-y-2">
              {rescueCountry.localRulesFr.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 pb-24 md:pb-10 flex flex-col min-h-[calc(100vh-4rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Aide AMARO gratuite · Conseils &amp; préparation guidée de dossier</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Aide &amp; préparation de mon séjour
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gratuit pour explorer et poser vos questions · Préparation directe de votre dossier « Mon séjour »
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 rounded-xl min-h-[44px]">
            <input
              type="checkbox"
              checked={shareFolderWithAi}
              onChange={(e) => setShareFolderWithAi(e.target.checked)}
            />
            <span>
              Relier mon dossier ({activeFolder ? activeFolder.title : 'nouveau dossier'})
            </span>
          </label>

          <button
            type="button"
            onClick={handleResetConversation}
            title="Recommencer une nouvelle conversation"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nouveau dialogue</span>
          </button>

          {hasRealWhatsapp && (
            <a
              href={whatsappPrefilledHref}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Contacter AMARO (WhatsApp)</span>
            </a>
          )}
        </div>
      </div>

      {/* =====================================================================
          GÉNÉRATEUR AUTOMATIQUE 3 PACKS BUDGET (ARRIVÉE → DÉPART)
         ===================================================================== */}
      <section className="my-4 p-5 bg-white dark:bg-slate-900 border-2 border-teal-700/30 dark:border-teal-700/50 rounded-2xl space-y-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Planification automatique de l’arrivée au départ
          </span>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Obtenez 3 packs complets selon votre budget, vos jours et vos voyageurs
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            AMARO vous propose 3 packs complets (accueil aéroport, hébergement, visites, repas, transport retour) à partir des établissements publiés. <strong>Ce sont uniquement des propositions gratuites</strong> : aucune réservation ni aucun paiement n’est créé tant que vous n’avez pas validé votre choix.
          </p>
        </div>

        <form noValidate onSubmit={(e) => void handleGenerateThreePacks(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-start">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Budget total souhaité
            </label>
            <div className="flex items-center gap-1.5">
              <NumericField
                min={1}
                required
                value={Number(packBudgetInput) || 0}
                onValueChange={(v) => {
                  setPackBudgetInput(String(v));
                  if (packFieldErrors.budget) setPackFieldErrors((p) => ({ ...p, budget: undefined }));
                }}
                className={`flex-1 min-h-[42px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                  packFieldErrors.budget
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              <select
                value={packCurrency}
                onChange={(e) => setPackCurrency(e.target.value as CurrencyCode)}
                className="min-h-[42px] px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              >
                <option value="XOF">FCFA</option>
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Repère calculé : ~
              {computeAutoDailyBudget(
                Math.max(0, Math.round(Number(packBudgetInput) || 0)),
                Math.max(1, Math.trunc(Number(packDaysCount) || 1))
              ).toLocaleString('fr-FR')}{' '}
              {packCurrency === 'XOF' ? 'FCFA' : packCurrency} / jour
            </p>
            {packFieldErrors.budget && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                {packFieldErrors.budget}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Jours</label>
            <NumericField
              min={2}
              max={Math.min(30, maxStayNights + 1)}
              required
              value={packDaysCount}
              onValueChange={(v) => {
                setPackDaysCount(v);
                if (packFieldErrors.daysCount) setPackFieldErrors((p) => ({ ...p, daysCount: undefined }));
              }}
              className={`w-full min-h-[42px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                packFieldErrors.daysCount
                  ? 'border-rose-500 dark:border-rose-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            {packFieldErrors.daysCount && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                {packFieldErrors.daysCount}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Voyageurs</label>
            <NumericField
              min={1}
              max={maxTravelersPerFolder}
              required
              value={packTravelersCount}
              onValueChange={(v) => {
                setPackTravelersCount(v);
                if (packFieldErrors.travelersCount) {
                  setPackFieldErrors((p) => ({ ...p, travelersCount: undefined }));
                }
              }}
              className={`w-full min-h-[42px] px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                packFieldErrors.travelersCount
                  ? 'border-rose-500 dark:border-rose-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            {packFieldErrors.travelersCount && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                {packFieldErrors.travelersCount}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Arrivée</label>
            <input
              type="date"
              required
              min={minAllowedArrivalIso}
              value={packStartDate}
              onChange={(e) => {
                setPackStartDate(e.target.value);
                if (packFieldErrors.startDate) {
                  setPackFieldErrors((p) => ({ ...p, startDate: undefined }));
                }
              }}
              className={`w-full min-h-[42px] px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border rounded-xl ${
                packFieldErrors.startDate
                  ? 'border-rose-500 dark:border-rose-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            {packFieldErrors.startDate && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                {packFieldErrors.startDate}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Ville d’arrivée</label>
            <select
              value={packArrivalCityId}
              onChange={(e) => setPackArrivalCityId(e.target.value)}
              className="w-full min-h-[42px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            >
              {activeCountry.cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={packsLoading}
              className="min-h-[44px] px-5 py-2 text-xs font-bold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl hover:opacity-90 disabled:opacity-50"
            >
              {packsLoading ? 'Calcul des 3 packs...' : 'Voir 3 propositions (sans engagement)'}
            </button>
          </div>
        </form>

        {packsError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
            {packsError}
          </div>
        )}

        {packsResult && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
            {packsResult.packs.map((pack) => (
              <article
                key={pack.tier}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                  pack.recommended
                    ? 'bg-amber-50/60 dark:bg-slate-950 border-amber-400 dark:border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {pack.recommended && (
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-0.5">
                          Recommandé AMARO
                        </span>
                      )}
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {pack.tierLabel}
                      </h3>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                        pack.withinBudget
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {pack.withinBudget
                        ? 'Dans le budget'
                        : `+${pack.budgetDeltaXof.toLocaleString('fr-FR')} FCFA`}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400">{pack.tagline}</p>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total estimé</span>
                      <strong className="font-mono">
                        {pack.totalEstimatedXof.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </div>
                    <div className="flex justify-between text-teal-800 dark:text-teal-300">
                      <span>À payer maintenant</span>
                      <strong className="font-mono">
                        {pack.totalPayNowXof.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>À payer sur place</span>
                      <span className="font-mono">
                        {pack.totalPayOnSiteXof.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {pack.steps.map((st, idx) => (
                      <div
                        key={`${pack.tier}-step-${idx}`}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-slate-500 font-mono">
                          <span>
                            J{st.dayIndex} · {st.startTime} · {st.phaseLabel}
                          </span>
                          <span>
                            {st.isFreeTimeBlock
                              ? 'Libre'
                              : st.priceKnown
                              ? `${st.totalStepXof.toLocaleString('fr-FR')} FCFA`
                              : 'Sur demande'}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                          {st.serviceTitle}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={bookingPackTier !== null || pack.bookableStepsCount === 0}
                  onClick={() => void handleBookChosenPack(pack)}
                  className="w-full min-h-[44px] px-4 py-2 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-600 text-white disabled:opacity-45 transition-colors"
                >
                  {bookingPackTier === pack.tier
                    ? 'Création du dossier...'
                    : isSignedIn
                    ? `Valider cette proposition (${pack.bookableStepsCount} étapes)`
                    : 'Se connecter pour valider ce pack'}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Natural Quick Starters */}
      <div className="flex items-center gap-2 overflow-x-auto py-3">
        {[
          `Séjour 4 jours à ${activeCountry.cities[0]?.name || 'la capitale'} et ${activeCountry.cities[1]?.name || 'les côtes'} pour 2 personnes`,
          `Je ne connais pas encore ${activeCountry.nameFr}`,
          `Un hôtel calme à ${activeCountry.cities[0]?.name || activeCountry.nameFr}`,
          'Transport avec chauffeur vérifié',
          `Quelles sont les formalités et visites clés à ${activeCountry.cities[0]?.name || activeCountry.nameFr} ?`,
        ].map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void handleSendQuestion(q)}
            className="min-h-[44px] px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-teal-500 whitespace-nowrap shrink-0 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      <div className="flex-1 space-y-4 py-3 overflow-y-auto">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`space-y-2.5 max-w-2xl ${
              m.role === 'user' ? 'ml-auto' : 'mr-auto'
            }`}
          >
            <div
              className={`p-4 rounded-2xl text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#0B192C] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
              }`}
            >
              <p className="whitespace-pre-wrap">{m.content}</p>
              <span className="block text-xs opacity-60 mt-1.5 tabular-nums">
                {m.timestamp}
              </span>
            </div>

            {/* Draft Itinerary Card (Bloc 4 — 1-click real folder & agenda generation) */}
            {m.role === 'assistant' && m.draftItinerary && (
              <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                      Brouillon d’itinéraire réel prêt à enregistrer
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {m.draftItinerary.title} ({m.draftItinerary.daysCount}j ·{' '}
                      {m.draftItinerary.travelersCount} voyageur(s))
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-900 dark:text-amber-300">
                    Budget connu estimé :{' '}
                    {m.draftItinerary.knownBudgetXof.toLocaleString('fr-FR')} {activeCountry.currency || 'XOF'}
                  </span>
                </div>

                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {m.draftItinerary.steps.slice(0, 6).map((st, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-2">
                      <span>
                        J{st.dayIndex} ({st.date} {st.startTime}) ·{' '}
                        <strong>{st.serviceTitle}</strong>
                      </span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {st.dataOrigin === 'verified_partner'
                          ? 'Partenaire AMARO'
                          : st.isFreeTimeBlock
                          ? 'Temps libre'
                          : 'Recensé'}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Exploration et création du dossier gratuites. L’envoi réel des demandes aux prestataires requiert ensuite les frais de dossier déductibles de{' '}
                  {(m.draftItinerary.dossierFeeNextStepXof || 20000).toLocaleString('fr-FR')} {activeCountry.currency || 'XOF'}.
                </p>

                <button
                  type="button"
                  disabled={isApplyingDraft}
                  onClick={() => void handleGenerateOrApplyDraft(m.draftItinerary)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white text-xs font-bold"
                >
                  <FolderKanban className="w-4 h-4 text-amber-400" />
                  <span>
                    {isApplyingDraft
                      ? 'Création de votre dossier et agenda...'
                      : isSignedIn
                      ? 'Générer mon dossier de voyage et mon agenda maintenant'
                      : 'Se connecter et générer mon dossier sans perdre cet itinéraire'}
                  </span>
                </button>
              </div>
            )}

            {/* Grounded Real Catalogue Cards */}
            {m.role === 'assistant' &&
              m.suggestedItems &&
              m.suggestedItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {m.suggestedItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenExplorer?.(item.cityId, item.category, item.id)}
                      className="text-left p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 rounded-xl space-y-1 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                        <MapPin className="w-3 h-3" />
                        {item.cityId} · {item.isPartnerVerified ? 'Partenaire AMARO' : 'Recensé'}
                      </span>
                      <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                        {item.title}
                      </strong>
                      <span className="block text-xs font-mono text-slate-500 dark:text-slate-400">
                        {!item.priceKnown
                          ? 'Tarif sur demande'
                          : item.priceAmount === 0
                          ? 'Accès libre'
                          : `${item.priceAmount.toLocaleString('fr-FR')} ${item.currency}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}

            {/* Progressive Journey Guidance Actions */}
            {m.role === 'assistant' &&
              m.suggestedActions &&
              m.suggestedActions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {m.suggestedActions.map((act, idx) => (
                    <button
                      key={`${m.id}-act-${idx}`}
                      type="button"
                      onClick={() => handleTriggerQuickAction(act, m.draftItinerary)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800 rounded-xl hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors"
                    >
                      {act.kind === 'open_journey' || act.kind === 'generate_draft_folder' ? (
                        <FolderKanban className="w-3.5 h-3.5" />
                      ) : (
                        <Compass className="w-3.5 h-3.5" />
                      )}
                      <span>{act.label}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
          </div>
        ))}

        {isSending && (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 max-w-xs">
            AMARO prépare votre réponse...
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSendQuestion(inputPrompt);
        }}
        className="pt-3 space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={1000}
            value={inputPrompt}
            onChange={(e) => {
              setInputPrompt(e.target.value);
              if (chatInputError) setChatInputError(null);
            }}
            placeholder={`Ex. : 5 jours à ${activeCountry.cities[0]?.name || activeCountry.nameFr} pour 2 adultes...`}
            className={`flex-1 min-h-[48px] px-4 py-2.5 text-sm bg-white dark:bg-slate-900 border rounded-xl outline-none focus:border-[#0B192C] ${
              chatInputError
                ? 'border-rose-500 dark:border-rose-500'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          />
          <button
            type="submit"
            disabled={isSending || !inputPrompt.trim()}
            className="min-h-[48px] min-w-[48px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-amber-400 dark:text-slate-950 rounded-xl disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Envoyer</span>
          </button>
        </div>
        {chatInputError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 px-1">
            {chatInputError}
          </p>
        )}
      </form>
    </div>
  );
}

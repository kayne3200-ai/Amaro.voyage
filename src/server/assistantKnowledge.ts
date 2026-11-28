import type {
  AssistantBudgetPack,
  AssistantBudgetPacksResponse,
  AssistantChatHistoryItem,
  AssistantDraftItinerary,
  AssistantDraftStep,
  AssistantPackStep,
  AssistantPackTier,
  AssistantQuickAction,
  AssistantSuggestionItem,
  CatalogueItem,
  CurrencyCode,
  LocaleCode,
  ServiceCategory,
} from '../types/amaro';
import { computeCategoryPaymentSchedule } from '../lib/offerEngine';
import { convertCurrencyAmount, isPunctualUrbanOrDeliveryTransport } from './domainEngine';
import { BENIN_ACCOMMODATIONS_DIRECTORY } from '../data/beninAccommodations';
import {
  BENIN_SERVICES_DIRECTORY,
  BENIN_TOURIST_SITES_DIRECTORY,
} from '../data/beninSitesAndServices';
import {
  BENIN_12_DEPARTMENTS,
  BENIN_GENERAL_PROFILE,
  BENIN_THEMATIC_CIRCUITS,
} from '../data/beninEncyclopedia';
import {
  ALL_PUBLIC_DIRECTORIES,
  COUNTRIES_REGISTRY,
} from '../data/amaroRegistry';
import {
  computeDynamicCatalogueCounts,
  DEFAULT_EMERGENCY_NUMBERS_BJ,
  isAmaroOwnAssistanceOffer,
} from '../data/amaroGovernanceDefaults';

const ALL_REAL_BENIN_ITEMS: CatalogueItem[] = [
  ...BENIN_ACCOMMODATIONS_DIRECTORY,
  ...BENIN_TOURIST_SITES_DIRECTORY,
  ...BENIN_SERVICES_DIRECTORY,
];

function getCountryItemsPool(countryCode: string, extraPublishedItems?: CatalogueItem[]): CatalogueItem[] {
  const code = (countryCode || 'CI').toUpperCase();
  const baseItems =
    code === 'BJ'
      ? ALL_REAL_BENIN_ITEMS
      : ALL_PUBLIC_DIRECTORIES.filter((it) => it.countryCode === code);
  const extras = (extraPublishedItems || []).filter((it) => !it.countryCode || it.countryCode === code);
  return [...extras, ...baseItems];
}

export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9?\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CITY_SYNONYMS: Array<{ cityId: string; label: string; aliases: string[] }> = [
  { cityId: 'cotonou', label: 'Cotonou', aliases: ['cotonou', 'kotonou', 'fidjrosse', 'haie vive', 'ganhi', 'cadjehoun', 'akpakpa', 'dantokpa'] },
  { cityId: 'ouidah', label: 'Ouidah', aliases: ['ouidah', 'ouida', 'uidah', 'whydah', 'porte du non retour', 'route des esclaves', 'pythons'] },
  { cityId: 'ganvie', label: 'Ganvié', aliases: ['ganvie', 'ganvier', 'cite lacustre', 'lac nokoue', 'pilotis'] },
  { cityId: 'porto-novo', label: 'Porto-Novo', aliases: ['porto novo', 'portonovo', 'porto-novo', 'hogbonou', 'honme', 'aguegues'] },
  { cityId: 'abomey-calavi', label: 'Abomey-Calavi', aliases: ['abomey calavi', 'abomey-calavi', 'calavi', 'togbin'] },
  { cityId: 'abomey', label: 'Abomey', aliases: ['abomey', 'danxome', 'palais royaux', 'amazones', 'agojie'] },
  { cityId: 'grand-popo', label: 'Grand-Popo', aliases: ['grand popo', 'grand-popo', 'grandpopo', 'bouche du roy', 'aneho'] },
  { cityId: 'possotome', label: 'Possotomè', aliases: ['possotome', 'lac aheme', 'bopa', 'dakouin'] },
  { cityId: 'dassa-zoume', label: 'Dassa-Zoumè', aliases: ['dassa', 'dassa zoume', 'dassa-zoume', '41 collines', 'arigbo'] },
  { cityId: 'parakou', label: 'Parakou', aliases: ['parakou', 'paraku', 'borgou'] },
  { cityId: 'natitingou', label: 'Natitingou', aliases: ['natitingou', 'nati', 'kota', 'chutes de kota', 'atacora'] },
  { cityId: 'boukoumbe', label: 'Boukoumbé', aliases: ['boukoumbe', 'tata somba', 'koussoucoingou', 'somba', 'betammaribe'] },
  { cityId: 'tanguieta', label: 'Tanguiéta / Pendjari', aliases: ['tanguieta', 'pendjari', 'tanougou', 'safari', 'parc pendjari', 'batia'] },
  { cityId: 'nikki', label: 'Nikki', aliases: ['nikki', 'gani', 'bariba', 'wassangari'] },
  { cityId: 'ketou', label: 'Kétou', aliases: ['ketou', 'akaba idena', 'gelede'] },
  { cityId: 'bohicon', label: 'Bohicon', aliases: ['bohicon', 'agongointo'] },
  { cityId: 'allada', label: 'Allada', aliases: ['allada', 'toussaint louverture'] },
  { cityId: 'seme-podji', label: 'Sèmè-Podji', aliases: ['seme', 'seme podji', 'seme-podji', 'ekpe'] },
  { cityId: 'savalou', label: 'Savalou', aliases: ['savalou', 'fete de l igname'] },
  { cityId: 'djougou', label: 'Djougou', aliases: ['djougou', 'donga'] },
  { cityId: 'kandi', label: 'Kandi / Parc W', aliases: ['kandi', 'parc w', 'parc du w'] },
  { cityId: 'lokossa', label: 'Lokossa / Comé', aliases: ['lokossa', 'come'] },
  // Côte d'Ivoire
  { cityId: 'abidjan', label: 'Abidjan', aliases: ['abidjan', 'plateau', 'cocody', 'marcory', 'treichville', 'yopougon', 'deux plateaux', 'deux-plateaux', 'riviera', 'zone 4', 'banco'] },
  { cityId: 'grand-bassam', label: 'Grand-Bassam', aliases: ['grand bassam', 'grand-bassam', 'bassam', 'quartier france', 'musee du costume'] },
  { cityId: 'assinie', label: 'Assinie-Mafia', aliases: ['assinie', 'assinie-mafia', 'assinie mafia', 'lagune aby', 'coucoue'] },
  { cityId: 'yamoussoukro', label: 'Yamoussoukro', aliases: ['yamoussoukro', 'yakro', 'basilique', 'notre dame de la paix', 'caimans sacres'] },
  { cityId: 'san-pedro', label: 'San-Pédro', aliases: ['san pedro', 'san-pedro', 'sanpedro', 'monogaga', 'balmer'] },
  { cityId: 'grand-bereby', label: 'Grand-Béréby', aliases: ['grand bereby', 'grand-bereby', 'baie des sirenes', 'tabaoule'] },
  { cityId: 'sassandra', label: 'Sassandra', aliases: ['sassandra', 'poli plage'] },
  { cityId: 'man', label: 'Man (18 Montagnes)', aliases: ['man', '18 montagnes', 'dent de man', 'tonkoui', 'mont tonkoui', 'lieupleu', 'pont de liane', 'cascades de man'] },
  { cityId: 'korhogo', label: 'Korhogo', aliases: ['korhogo', 'poro', 'fakaha', 'koni', 'toiles de fakaha', 'senoufo', 'boloye'] },
  { cityId: 'bouake', label: 'Bouaké', aliases: ['bouake', 'bouaké', 'tanou sakassou', 'gbeke'] },
  // Sénégal, Togo, Ghana, Niger, Mali, Burkina, Cameroun, Congo, RDC, Maroc, Tunisie, Égypte, France
  { cityId: 'dakar', label: 'Dakar', aliases: ['dakar', 'almadies', 'plateau dakar', 'ngor', 'ouakam'] },
  { cityId: 'goree', label: 'Île de Gorée', aliases: ['goree', 'ile de goree', 'maison des esclaves'] },
  { cityId: 'saint-louis', label: 'Saint-Louis', aliases: ['saint louis', 'saint-louis', 'ndar', 'faidherbe'] },
  { cityId: 'saly', label: 'Saly', aliases: ['saly', 'saly portudal', 'petite cote'] },
  { cityId: 'cap-skirring', label: 'Cap Skirring', aliases: ['cap skirring', 'casamance', 'ziguinchor'] },
  { cityId: 'lome', label: 'Lomé', aliases: ['lome', 'lomé', 'akodessewa', 'marche de lome'] },
  { cityId: 'kpalime', label: 'Kpalimé', aliases: ['kpalime', 'kpalimé', 'mont agou', 'plateaux togo'] },
  { cityId: 'kara', label: 'Kara', aliases: ['kara', 'koutammakou', 'tamberma', 'evala'] },
  { cityId: 'accra', label: 'Accra', aliases: ['accra', 'osu', 'jamestown', 'black star square'] },
  { cityId: 'cape-coast', label: 'Cape Coast', aliases: ['cape coast', 'elmina', 'kakum', 'cape coast castle'] },
  { cityId: 'kumasi', label: 'Kumasi', aliases: ['kumasi', 'ashanti', 'manhyia', 'kente'] },
  { cityId: 'niamey', label: 'Niamey', aliases: ['niamey', 'koure', 'fleuve niger'] },
  { cityId: 'agadez', label: 'Agadez', aliases: ['agadez', 'mosquee agadez', 'air saharien'] },
  { cityId: 'bamako', label: 'Bamako', aliases: ['bamako', 'koulouba', 'aci 2000'] },
  { cityId: 'djenne', label: 'Djenné', aliases: ['djenne', 'djenné', 'mosquee en banco'] },
  { cityId: 'ouagadougou', label: 'Ouagadougou', aliases: ['ouagadougou', 'ouaga', 'ouaga 2000', 'fespaco'] },
  { cityId: 'bobo-dioulasso', label: 'Bobo-Dioulasso', aliases: ['bobo', 'bobo dioulasso', 'dioulassoba'] },
  { cityId: 'douala', label: 'Douala', aliases: ['douala', 'bonanjo', 'akwa', 'wouri'] },
  { cityId: 'yaounde', label: 'Yaoundé', aliases: ['yaounde', 'yaoundé', 'mont febe'] },
  { cityId: 'kribi', label: 'Kribi', aliases: ['kribi', 'chutes de la lobe', 'lobe'] },
  { cityId: 'brazzaville', label: 'Brazzaville', aliases: ['brazza', 'brazzaville', 'poto poto', 'sainte anne'] },
  { cityId: 'pointe-noire', label: 'Pointe-Noire', aliases: ['pointe noire', 'pointe-noire', 'diosso'] },
  { cityId: 'kinshasa', label: 'Kinshasa', aliases: ['kinshasa', 'gombe', 'kin', 'rumba'] },
  { cityId: 'marrakech', label: 'Marrakech', aliases: ['marrakech', 'jemaa el fna', 'mamounia', 'gueliz'] },
  { cityId: 'casablanca', label: 'Casablanca', aliases: ['casablanca', 'casa', 'hassan 2', 'corniche'] },
  { cityId: 'fes', label: 'Fès', aliases: ['fes', 'fès', 'medina fes', 'chouara'] },
  { cityId: 'tunis', label: 'Tunis', aliases: ['tunis', 'carthage', 'sidi bou said', 'la marsa', 'bardo'] },
  { cityId: 'djerba', label: 'Djerba', aliases: ['djerba', 'guellala', 'ghriba', 'houmt souk'] },
  { cityId: 'hammamet', label: 'Hammamet', aliases: ['hammamet', 'yasmine hammamet', 'nabeul'] },
  { cityId: 'tozeur', label: 'Tozeur', aliases: ['tozeur', 'chott el djerid', 'nefta'] },
  { cityId: 'nairobi', label: 'Nairobi', aliases: ['nairobi', 'westlands', 'karen', 'jkia'] },
  { cityId: 'mombasa', label: 'Mombasa', aliases: ['mombasa', 'diani', 'fort jesus', 'nyali'] },
  { cityId: 'maasai-mara', label: 'Maasai Mara', aliases: ['maasai mara', 'masai mara', 'mara'] },
  { cityId: 'amboseli', label: 'Amboseli', aliases: ['amboseli'] },
  { cityId: 'zanzibar', label: 'Zanzibar (Stone Town)', aliases: ['zanzibar', 'stone town', 'nungwi', 'paje', 'unguja'] },
  { cityId: 'serengeti', label: 'Serengeti', aliases: ['serengeti', 'ngorongoro', 'karatu'] },
  { cityId: 'arusha', label: 'Arusha & Kilimandjaro', aliases: ['arusha', 'kilimandjaro', 'kilimanjaro', 'moshi', 'tarangire'] },
  { cityId: 'dar-es-salaam', label: 'Dar es Salaam', aliases: ['dar es salaam', 'dar es-salaam', 'dar', 'kariakoo'] },
  { cityId: 'kigali', label: 'Kigali', aliases: ['kigali', 'nyamirambo', 'kimihurura', 'gisozi'] },
  { cityId: 'musanze', label: 'Musanze (Volcans)', aliases: ['musanze', 'ruhengeri', 'volcans', 'gorilles', 'nyungwe', 'kivu'] },
  { cityId: 'addis-abeba', label: 'Addis-Abeba', aliases: ['addis abeba', 'addis-abeba', 'addis ababa', 'bole', 'merkato'] },
  { cityId: 'lalibela', label: 'Lalibela', aliases: ['lalibela'] },
  { cityId: 'gondar', label: 'Gondar', aliases: ['gondar', 'fasil ghebbi', 'simien'] },
  { cityId: 'le-caire', label: 'Le Caire', aliases: ['le caire', 'caire', 'gizeh', 'pyramides', 'kheops'] },
  { cityId: 'louxor', label: 'Louxor', aliases: ['louxor', 'karnak', 'vallee des rois'] },
  { cityId: 'paris', label: 'Paris', aliases: ['paris', 'tour eiffel', 'louvre', 'champs elysees'] },
  { cityId: 'nice', label: 'Nice', aliases: ['nice', 'cote d azur', 'promenade des anglais'] },
  { cityId: 'madrid', label: 'Madrid', aliases: ['madrid', 'prado', 'retiro', 'sol', 'atocha'] },
  { cityId: 'barcelone', label: 'Barcelone', aliases: ['barcelone', 'barcelona', 'sagrada familia', 'ramblas', 'gotico'] },
  { cityId: 'seville', label: 'Séville', aliases: ['seville', 'sevilla', 'alcazar', 'triana', 'andalousie'] },
  { cityId: 'rome', label: 'Rome', aliases: ['rome', 'roma', 'colisee', 'vatican', 'trastevere'] },
  { cityId: 'venise', label: 'Venise', aliases: ['venise', 'venezia', 'venice', 'saint marc', 'rialto'] },
  { cityId: 'florence', label: 'Florence', aliases: ['florence', 'firenze', 'offices', 'duomo florence'] },
  { cityId: 'milan', label: 'Milan', aliases: ['milan', 'milano', 'navigli'] },
  { cityId: 'lisbonne', label: 'Lisbonne', aliases: ['lisbonne', 'lisboa', 'lisbon', 'alfama', 'belem', 'chiado'] },
  { cityId: 'porto', label: 'Porto', aliases: ['porto', 'ribeira', 'douro'] },
  { cityId: 'faro', label: 'Faro / Algarve', aliases: ['faro', 'algarve', 'lagos', 'tavira'] },
  { cityId: 'istanbul', label: 'Istanbul', aliases: ['istanbul', 'sultanahmet', 'sainte sophie', 'bosphore', 'taksim', 'beyoglu'] },
  { cityId: 'cappadoce', label: 'Cappadoce (Göreme)', aliases: ['cappadoce', 'cappadocia', 'goreme', 'uchisar'] },
  { cityId: 'antalya', label: 'Antalya', aliases: ['antalya', 'kaleici', 'bodrum'] },
  { cityId: 'dubai', label: 'Dubaï', aliases: ['dubai', 'burj khalifa', 'deira', 'jumeirah', 'marina dubai'] },
  { cityId: 'abu-dhabi', label: 'Abou Dabi', aliases: ['abu dhabi', 'abou dabi', 'louvre abu dhabi', 'cheikh zayed'] },
];

const CATEGORY_PATTERNS: Array<{ category: ServiceCategory; aliases: string[] }> = [
  {
    category: 'accommodation',
    aliases: ['hotel', 'hotels', 'hebergement', 'hebergements', 'dormir', 'loger', 'logement', 'chambre', 'villa', 'appart', 'residence', 'ecolodge', 'lodge', 'maison d hote', 'htl', 'nuit'],
  },
  {
    category: 'transport',
    aliases: ['transport', 'transports', 'voiture', 'voitur', 'location', 'louer', 'chauffeur', '4x4', 'bus', 'car', 'taxi', 'vtc', 'gozem', 'avis', 'aeroport', 'transfert', 'deplacer', 'trajet'],
  },
  {
    category: 'site',
    aliases: ['visiter', 'visite', 'visites', 'site', 'sites', 'monument', 'musee', 'parc', 'cascade', 'chute', 'patrimoine', 'histoire', 'culture', 'plage', 'endroits', 'voir', 'decouvrir', 'excursion'],
  },
  {
    category: 'translation',
    aliases: ['guide', 'guides', 'traducteur', 'traduction', 'interprete', 'langue', 'anglais', 'fon', 'yoruba', 'accompagnateur'],
  },
  {
    category: 'restaurant',
    aliases: ['restaurant', 'resto', 'manger', 'gastronomie', 'plat', 'cuisine', 'maquis', 'diner', 'dejeuner', 'amiwo', 'igname', 'wagashi'],
  },
  {
    category: 'wellness',
    aliases: ['massage', 'massag', 'spa', 'bien etre', 'bien-etre', 'detente', 'relaxation', 'soin', 'thermale'],
  },
  {
    category: 'shopping',
    aliases: ['artisanat', 'souvenir', 'souvenirs', 'marche', 'shopping', 'tissage', 'sculpture', 'poterie'],
  },
];

export interface ConversationAnalysis {
  countryCode: string;
  normalizedCurrent: string;
  intent:
    | 'greeting'
    | 'how_are_you'
    | 'thanks'
    | 'goodbye'
    | 'capabilities'
    | 'general_benin'
    | 'budget_question'
    | 'emergency_info'
    | 'formalities_info'
    | 'itinerary_request'
    | 'unclear_gibberish'
    | 'tourism_dialogue';
  canAnswerLocally: boolean;
  greetingVariant: 'bonjour' | 'bonsoir' | 'salut';
  activeCityId: string | null;
  activeCityLabel: string | null;
  prefersNorth: boolean;
  prefersSouth: boolean;
  activeCategory: ServiceCategory | null;
  wantsPriceInfo: boolean;
  mentionsFamily: boolean;
  requestedDays: number | null;
  requestedTravelers: number | null;
  isShortFollowUp: boolean;
  matchedItems: CatalogueItem[];
  suggestedItems: AssistantSuggestionItem[];
  suggestedActions: AssistantQuickAction[];
  draftItinerary: AssistantDraftItinerary | null;
  noRestaurantInRequestedCity: boolean;
  readyToProposeDraft: boolean;
  canOfferFolderGeneration?: boolean;
}

function detectCityInText(norm: string): { cityId: string; label: string } | null {
  const sorted = [...CITY_SYNONYMS].sort(
    (a, b) => Math.max(...b.aliases.map((x) => x.length)) - Math.max(...a.aliases.map((x) => x.length))
  );
  if (norm.includes('calavi')) {
    return { cityId: 'abomey-calavi', label: 'Abomey-Calavi' };
  }
  for (const entry of sorted) {
    for (const alias of entry.aliases) {
      const regex = new RegExp(`(^|\\s)${alias.replace(/\s+/g, '\\s+')}(\\s|\\?|$)`);
      if (regex.test(norm)) {
        return { cityId: entry.cityId, label: entry.label };
      }
    }
  }
  return null;
}

function detectAllCitiesInText(norm: string): string[] {
  const found: string[] = [];
  if (norm.includes('calavi')) found.push('abomey-calavi');
  for (const entry of CITY_SYNONYMS) {
    if (entry.cityId === 'abomey' && norm.includes('calavi') && !/\babomey\b/.test(norm.replace(/abomey\s*-?\s*calavi/g, ''))) {
      continue;
    }
    for (const alias of entry.aliases) {
      const regex = new RegExp(`(^|\\s)${alias.replace(/\s+/g, '\\s+')}(\\s|\\?|$)`);
      if (regex.test(norm) && !found.includes(entry.cityId)) {
        found.push(entry.cityId);
        break;
      }
    }
  }
  return found;
}

function detectCategoryInText(norm: string): ServiceCategory | null {
  for (const entry of CATEGORY_PATTERNS) {
    for (const alias of entry.aliases) {
      const regex = new RegExp(`(^|\\s)${alias.replace(/\s+/g, '\\s+')}(\\s|\\?|$)`);
      if (regex.test(norm)) {
        return entry.category;
      }
    }
  }
  return null;
}

function addDaysIso(startDateIso: string, addDays: number): string {
  const d = new Date(`${startDateIso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + addDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Bloc 4 (Assistant Proactif) + 9.2 (Intention) + 9.3 (Temps libre obligatoire) :
 * Génère instantanément un brouillon d'itinéraire réel à partir du catalogue publié,
 * en priorisant les partenaires conventionnés (« Partenaire AMARO ») sur les fiches recensées,
 * en respectant les règles Journey Brain (max 1 visite jour de transfert, max 2 visites même ville)
 * et en intégrant 1 plage quotidienne de temps libre.
 */
export function buildRealDraftItinerary(params: {
  countryCode?: string;
  daysCount: number;
  travelersCount: number;
  preferredCities?: string[];
  prefersNorth?: boolean;
  intentionSummary?: string;
  startDateIso?: string;
  dossierFeeXof?: number;
  maxVisitsCityChangeDay?: number;
  maxVisitsSameCityDay?: number;
  extraPublishedItems?: CatalogueItem[];
}): AssistantDraftItinerary {
  const targetCountryCode = (params.countryCode || 'CI').toUpperCase();
  const targetCountryDef =
    COUNTRIES_REGISTRY.find((c) => c.code === targetCountryCode) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI');
  const days = Math.min(14, Math.max(2, Math.round(params.daysCount || 4)));
  const travelers = Math.min(12, Math.max(1, Math.round(params.travelersCount || 2)));
  const dossierFeeXof = params.dossierFeeXof ?? 20_000;
  const maxChangeVisits =
    typeof params.maxVisitsCityChangeDay === 'number'
      ? Math.max(0, Math.min(4, params.maxVisitsCityChangeDay))
      : 1;
  const maxSameVisits =
    typeof params.maxVisitsSameCityDay === 'number'
      ? Math.max(0, Math.min(6, params.maxVisitsSameCityDay))
      : 2;
  const startIso =
    params.startDateIso && /^\d{4}-\d{2}-\d{2}$/.test(params.startDateIso)
      ? params.startDateIso
      : addDaysIso(new Date().toISOString().slice(0, 10), 14);

  const catalogPool = getCountryItemsPool(targetCountryCode, params.extraPublishedItems).filter(
    (it) =>
      it.status === 'published' &&
      it.dataOrigin !== 'demo_test' &&
      !isAmaroOwnAssistanceOffer(it)
  );

  // Deduplicate by id giving priority to verified_partner overrides
  const byId = new Map<string, CatalogueItem>();
  for (const it of catalogPool) {
    const prev = byId.get(it.id);
    if (!prev || it.dataOrigin === 'verified_partner') {
      byId.set(it.id, it);
    }
  }
  const allItems = Array.from(byId.values());

  const defaultRoute =
    targetCountryCode === 'BJ'
      ? params.prefersNorth
        ? ['cotonou', 'parakou', 'natitingou', 'boukoumbe']
        : ['cotonou', 'ouidah', 'grand-popo', 'abomey']
      : (targetCountryDef?.cities || []).slice(0, 4).map((c) => c.id);

  const routeCities =
    params.preferredCities && params.preferredCities.length > 0
      ? params.preferredCities
      : defaultRoute.length > 0
      ? defaultRoute
      : ['principal'];

  const sortPartnerFirst = (items: CatalogueItem[]) =>
    [...items].sort((a, b) => {
      const ap = a.dataOrigin === 'verified_partner' ? 1 : 0;
      const bp = b.dataOrigin === 'verified_partner' ? 1 : 0;
      if (ap !== bp) return bp - ap;
      const ak = a.priceKnown !== false ? 1 : 0;
      const bk = b.priceKnown !== false ? 1 : 0;
      return bk - ak;
    });

  // Pick ONE principal transport provider for the whole trip
  const principalTransports = sortPartnerFirst(
    allItems.filter(
      (i) =>
        i.category === 'transport' &&
        !i.id.includes('gozem') &&
        !i.id.includes('yango') &&
        i.capacity >= Math.min(travelers, 4)
    )
  );
  const chosenTransport = principalTransports[0] || null;

  const steps: AssistantDraftStep[] = [];
  let knownBudgetXof = 0;
  let onRequestCount = 0;
  const usedSiteIds = new Set<string>();

  for (let d = 0; d < days; d++) {
    const date = addDaysIso(startIso, d);
    const prevCity =
      d === 0
        ? routeCities[0]
        : routeCities[Math.min(routeCities.length - 1, Math.floor(((d - 1) * routeCities.length) / days))];
    const cityId =
      routeCities[Math.min(routeCities.length - 1, Math.floor((d * routeCities.length) / days))];
    const isCityChangeDay = d > 0 && cityId !== prevCity;

    // 1. Principal transport on Day 1 or city-change day
    if (chosenTransport && (d === 0 || isCityChangeDay)) {
      const cost =
        chosenTransport.priceKnown !== false ? chosenTransport.priceAmount : 0;
      if (chosenTransport.priceKnown !== false) knownBudgetXof += cost;
      else onRequestCount += 1;
      steps.push({
        dayIndex: d + 1,
        date,
        startTime: '08:30',
        endTime: '11:30',
        durationMinutes: 180,
        cityId,
        category: 'transport',
        serviceId: chosenTransport.id,
        serviceTitle: chosenTransport.title,
        dataOrigin: chosenTransport.dataOrigin,
        priceKnown: chosenTransport.priceKnown !== false,
        estimatedCostXof: cost,
        notes: isCityChangeDay
          ? `Liaison interurbaine ${prevCity} → ${cityId} (transporteur principal unique)`
          : 'Accueil & mise à disposition véhicule principal',
      });
    }

    // 2. Site visits respecting configurable limits (defaults 1 on city change day, up to 2 on same city day)
    const maxVisitsToday = isCityChangeDay ? maxChangeVisits : maxSameVisits;
    const citySites = sortPartnerFirst(
      allItems.filter(
        (i) => i.category === 'site' && i.cityId === cityId && !usedSiteIds.has(i.id)
      )
    );
    const visitsToday = citySites.slice(0, maxVisitsToday);
    visitsToday.forEach((site, idx) => {
      usedSiteIds.add(site.id);
      const startTime = isCityChangeDay ? '15:30' : idx === 0 ? '09:30' : '15:30';
      const endTime = isCityChangeDay ? '17:00' : idx === 0 ? '11:30' : '17:00';
      const cost =
        site.priceKnown !== false ? site.priceAmount * travelers : 0;
      if (site.priceKnown !== false) knownBudgetXof += cost;
      else onRequestCount += 1;
      steps.push({
        dayIndex: d + 1,
        date,
        startTime,
        endTime,
        durationMinutes: 90,
        cityId,
        category: 'site',
        serviceId: site.id,
        serviceTitle: site.title,
        dataOrigin: site.dataOrigin,
        priceKnown: site.priceKnown !== false,
        estimatedCostXof: cost,
        notes:
          site.dataOrigin === 'verified_partner'
            ? 'Partenaire AMARO privilégié'
            : 'Site patrimonial recensé',
      });
    });

    // 3. Mandatory daily Free-Time Breathing Block (9.3)
    steps.push({
      dayIndex: d + 1,
      date,
      startTime: '13:00',
      endTime: '15:00',
      durationMinutes: 120,
      cityId,
      category: 'wellness',
      serviceId: `free-time-day-${d + 1}`,
      serviceTitle: 'Temps libre & respiration personnelle',
      dataOrigin: 'public_directory',
      priceKnown: true,
      estimatedCostXof: 0,
      isFreeTimeBlock: true,
      notes: 'Plage protégée sans activité imposée : repos, flânerie ou rencontre spontanée.',
    });

    // 4. Evening Accommodation in cityId
    const cityLodgings = sortPartnerFirst(
      allItems.filter((i) => i.category === 'accommodation' && i.cityId === cityId)
    );
    const chosenLodging = cityLodgings[0];
    if (chosenLodging) {
      const cost =
        chosenLodging.priceKnown !== false ? chosenLodging.priceAmount : 0;
      if (chosenLodging.priceKnown !== false) knownBudgetXof += cost;
      else onRequestCount += 1;
      steps.push({
        dayIndex: d + 1,
        date,
        startTime: '18:30',
        endTime: '20:00',
        durationMinutes: 90,
        cityId,
        category: 'accommodation',
        serviceId: chosenLodging.id,
        serviceTitle: chosenLodging.title,
        dataOrigin: chosenLodging.dataOrigin,
        priceKnown: chosenLodging.priceKnown !== false,
        estimatedCostXof: cost,
        notes:
          chosenLodging.dataOrigin === 'verified_partner'
            ? 'Hébergement Partenaire AMARO (prioritaire)'
            : 'Hébergement recensé (disponibilité et tarif à confirmer par AMARO)',
      });
    }
  }

  const endDate = addDaysIso(startIso, days - 1);
  const distinctCities = Array.from(new Set(steps.map((s) => s.cityId)));
  const dailySteps = steps.map((s) => ({
    ...s,
    day: s.dayIndex,
    priceAmount: s.estimatedCostXof,
    isPartnerVerified: s.dataOrigin === 'verified_partner',
    hasPriceToVerify: !s.priceKnown,
  }));

  return {
    title: `Brouillon AMARO — ${distinctCities.map((c) => c.charAt(0).toUpperCase() + c.slice(1)).join(' · ')} (${days} jours)`,
    startDate: startIso,
    endDate,
    daysCount: days,
    travelersCount: travelers,
    cities: distinctCities,
    preferredCities: distinctCities,
    intentionSummary:
      params.intentionSummary?.trim() || 'Découverte équilibrée & temps de respiration',
    summary: params.intentionSummary?.trim() || 'Découverte équilibrée & temps de respiration',
    knownBudgetXof,
    estimatedTotalXof: knownBudgetXof,
    onRequestCount,
    hasPriceToVerify: onRequestCount > 0,
    dossierFeeNextStepXof: dossierFeeXof,
    steps,
    dailySteps,
  };
}

export function modifyDraftItinerary(
  activeDraft: AssistantDraftItinerary,
  modificationRequest: string,
  extraPublishedItems?: CatalogueItem[],
  countryCode = 'CI'
): { modifiedDraft: AssistantDraftItinerary; summaryChange: string } {
  const norm = normalizeText(modificationRequest);
  const catalogPool = getCountryItemsPool(countryCode, extraPublishedItems).filter(
    (it) =>
      it.status === 'published' &&
      it.dataOrigin !== 'demo_test' &&
      !isAmaroOwnAssistanceOffer(it)
  );

  const sortPartnerFirst = (items: CatalogueItem[]) =>
    [...items].sort((a, b) => {
      const ap = a.dataOrigin === 'verified_partner' ? 1 : 0;
      const bp = b.dataOrigin === 'verified_partner' ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return (b.priceKnown !== false ? 1 : 0) - (a.priceKnown !== false ? 1 : 0);
    });

  const updatedSteps = [...activeDraft.steps];
  let summaryChange = 'Votre proposition d’itinéraire a été ajustée selon votre demande.';

  // Day index target detection (e.g. "jour 2", "j2", "deuxième jour")
  const dayTargetMatch = norm.match(/\b(jour\s*(\d{1,2})|j(\d{1,2}))\b/);
  const targetDay = dayTargetMatch ? Number(dayTargetMatch[2] || dayTargetMatch[3]) : null;

  // 1. Hotel / accommodation replacement
  if (/\b(hotel|chambre|hebergement|logement|auberge)\b/.test(norm) && /\b(remplace|change|autre|modifier)\b/.test(norm)) {
    const targetCity = detectCityInText(norm)?.cityId || (targetDay ? updatedSteps.find((s) => s.dayIndex === targetDay && s.category === 'accommodation')?.cityId : null) || activeDraft.cities[0];
    const cityLodgings = sortPartnerFirst(catalogPool.filter((i) => i.category === 'accommodation' && i.cityId === targetCity));
    const stepIdx = updatedSteps.findIndex((s) => (targetDay ? s.dayIndex === targetDay : true) && s.category === 'accommodation');
    if (stepIdx >= 0 && cityLodgings.length > 0) {
      const currentServiceId = updatedSteps[stepIdx].serviceId;
      const alternative = cityLodgings.find((l) => l.id !== currentServiceId) || cityLodgings[0];
      const oldTitle = updatedSteps[stepIdx].serviceTitle;
      const cost = alternative.priceKnown !== false ? alternative.priceAmount : 0;
      updatedSteps[stepIdx] = {
        ...updatedSteps[stepIdx],
        serviceId: alternative.id,
        serviceTitle: alternative.title,
        dataOrigin: alternative.dataOrigin,
        priceKnown: alternative.priceKnown !== false,
        estimatedCostXof: cost,
        notes: `Remplacement demandé : ${alternative.title} (${alternative.dataOrigin === 'verified_partner' ? 'Partenaire AMARO' : 'Recensé'})`,
      };
      summaryChange = `Hébergement remplacé pour « ${alternative.title} » (en remplacement de ${oldTitle}).`;
    }
  } else if (/\b(ajoute|rajoute|mettre)\b/.test(norm) && /\b(restaurant|table|dejeuner|diner|manger)\b/.test(norm)) {
    // 2. Add restaurant meal step
    const targetCity = detectCityInText(norm)?.cityId || activeDraft.cities[0];
    const cityRestaurants = sortPartnerFirst(catalogPool.filter((i) => i.category === 'restaurant' && i.cityId === targetCity));
    const rest = cityRestaurants[0];
    const targetDayIndex = targetDay || 1;
    const date = updatedSteps.find((s) => s.dayIndex === targetDayIndex)?.date || activeDraft.startDate;
    if (rest) {
      const cost = rest.priceKnown !== false ? rest.priceAmount * activeDraft.travelersCount : 0;
      updatedSteps.push({
        dayIndex: targetDayIndex,
        date,
        startTime: '12:00',
        endTime: '13:30',
        durationMinutes: 90,
        cityId: targetCity,
        category: 'restaurant',
        serviceId: rest.id,
        serviceTitle: rest.title,
        dataOrigin: rest.dataOrigin,
        priceKnown: rest.priceKnown !== false,
        estimatedCostXof: cost,
        notes: `Ajout au programme : ${rest.title} (${rest.dataOrigin === 'verified_partner' ? 'Partenaire AMARO' : 'Recensé'})`,
      });
      summaryChange = `Restaurant « ${rest.title} » ajouté au jour ${targetDayIndex} (${targetCity}).`;
    } else {
      summaryChange = `Aucun restaurant recensé dans notre catalogue à ${targetCity} ; nous pouvons chercher une table partenaire sur place lors de l'ouverture du dossier.`;
    }
  } else if (/\b(retire|supprime|enleve|annule)\b/.test(norm)) {
    // 3. Remove a step
    const cat = detectCategoryInText(norm);
    const rmIdx = updatedSteps.findIndex((s) => (targetDay ? s.dayIndex === targetDay : true) && (cat ? s.category === cat : true) && !s.isFreeTimeBlock);
    if (rmIdx >= 0) {
      const removed = updatedSteps.splice(rmIdx, 1)[0];
      summaryChange = `Étape « ${removed.serviceTitle} » retirée du programme.`;
    }
  }

  // Recalculate totals
  let knownBudgetXof = 0;
  let onRequestCount = 0;
  for (const st of updatedSteps) {
    if (st.isFreeTimeBlock) continue;
    if (st.priceKnown && st.estimatedCostXof > 0) {
      knownBudgetXof += st.estimatedCostXof;
    } else {
      onRequestCount += 1;
    }
  }

  const sortedSteps = updatedSteps.sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
  });

  const dailySteps = sortedSteps.map((s) => ({
    ...s,
    day: s.dayIndex,
    priceAmount: s.estimatedCostXof,
    isPartnerVerified: s.dataOrigin === 'verified_partner',
    hasPriceToVerify: !s.priceKnown,
  }));

  const modifiedDraft: AssistantDraftItinerary = {
    ...activeDraft,
    knownBudgetXof,
    estimatedTotalXof: knownBudgetXof,
    onRequestCount,
    hasPriceToVerify: onRequestCount > 0,
    steps: sortedSteps,
    dailySteps,
  };

  return { modifiedDraft, summaryChange };
}

export function analyzeConversationAndCatalogue(
  rawMessage: string,
  history: AssistantChatHistoryItem[],
  isSignedIn: boolean,
  locale: LocaleCode,
  extraPublishedItems?: CatalogueItem[],
  activeDraft?: AssistantDraftItinerary | null,
  systemSettings?: { countryCode?: string; maxVisitsCityChangeDay?: number; maxVisitsSameCityDay?: number; dossierFeeXof?: number }
): ConversationAnalysis {
  const targetCountryCode = (systemSettings?.countryCode || 'CI').toUpperCase();
  const targetCountryDef =
    COUNTRIES_REGISTRY.find((c) => c.code === targetCountryCode) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI') ||
    COUNTRIES_REGISTRY[0];
  const norm = normalizeText(rawMessage);
  const words = norm.split(' ').filter(Boolean);
  const isShortFollowUp = words.length <= 4;

  const hasAlphaNum = /[a-z0-9]/i.test(norm);
  const hasKnownShortToken = /^(oui|non|ok|d accord|super|cool|combien|cmb|ou|quand|comment|pourquoi|\?)$/.test(
    norm
  );

  let greetingVariant: 'bonjour' | 'bonsoir' | 'salut' = 'bonjour';
  if (/\b(bonsoir|bsr)\b/.test(norm)) greetingVariant = 'bonsoir';
  else if (/\b(salut|slt|coucou|cc|hello|hi|hey)\b/.test(norm)) greetingVariant = 'salut';

  const isPureGreeting =
    words.length <= 4 &&
    /^(bonjour|bjr|bonsoir|bsr|salut|slt|coucou|cc|hello|hi|hey|kudo)(\s+(amaro|tout le monde|a vous|comment ca va|ca va|cv))?\??$/.test(
      norm
    );

  const isHowAreYou =
    words.length <= 6 &&
    /\b(comment vas tu|comment allez vous|comment tu vas|ca va|cv|tu vas bien|vous allez bien)\b/.test(
      norm
    );

  const isThanks =
    words.length <= 6 &&
    /\b(merci|thanks|thank you|super merci|merci beaucoup|c est gentil|top merci)\b/.test(norm);

  const isGoodbye =
    words.length <= 6 &&
    /\b(au revoir|aurevoir|bye|a bientot|a plus|bonne soiree|bonne journee|ciao)\b/.test(norm);

  const isCapabilities =
    /\b(que peux tu|tu fais quoi|que propose|que peux tu me proposer|comment tu marches|a quoi tu sers|aide moi)\b/.test(
      norm
    );

  const isEmergencyInfo =
    /\b(urgence|urgences|police|pompier|pompiers|samu|ambulance|secours|numero d urgence|117|118)\b/.test(
      norm
    );

  const isFormalitiesInfo =
    /\b(visa|evisa|e-visa|passeport|vaccin|fievre jaune|paludisme|douane|formalite|formalites)\b/.test(
      norm
    );

  // Check if user is confirming a spontaneous draft proposal: last assistant message asked "Voulez-vous que je les génère ?" and user replied yes
  const lastAssistantMsg = [...history].reverse().find((h) => h.role === 'assistant')?.content || '';
  const hadAssistantProposal =
    /\b(voulez vous que je les genere|preparer votre dossier de voyage|generer votre dossier|dossier de voyage et votre agenda)\b/i.test(lastAssistantMsg);
  const isConfirmingDraftProposal =
    hadAssistantProposal &&
    /\b(oui|ok|vas y|vas-y|volontiers|d accord|d'accord|avec plaisir|genere|prepare|fais le|go|yes|yep|veux bien|je veux)\b/i.test(norm);

  const isDirectGenerationRequest =
    /\b(genere|generer|prepare|preparer|cree|creer|bâtir|construire|fais moi|fais-moi)\b/i.test(norm) &&
    /\b(dossier|agenda|itineraire|programme|brouillon)\b/i.test(norm);

  const isModifyingActiveDraft =
    Boolean(activeDraft) &&
    /\b(remplace|remplacer|change|changer|ajoute|ajouter|retire|retirer|supprime|supprimer|enleve|enlever|modifie|modifier|adapte|adapter)\b/.test(norm);

  const dayMatch = norm.match(/\b(\d{1,2})\s*(jours|jour|j|nuits|nuit)\b/);
  const requestedDays = dayMatch ? Math.min(14, Math.max(2, Number(dayMatch[1]))) : null;

  const travMatch = norm.match(/\b(\d{1,2})\s*(personnes|personne|pers|voyageurs|voyageur|adultes)\b/);
  const requestedTravelers = travMatch
    ? Math.min(12, Math.max(1, Number(travMatch[1])))
    : /\b(couple|deux)\b/.test(norm)
    ? 2
    : /\b(seul|solo)\b/.test(norm)
    ? 1
    : null;

  const isItineraryRequest =
    isConfirmingDraftProposal ||
    isDirectGenerationRequest ||
    /\b(itineraire|programme|circuit|planifier|organiser mon sejour|organise moi|prepare moi|preparer mon voyage|brouillon)\b/.test(
      norm
    ) || Boolean(requestedDays && requestedDays >= 2);

  const currentCity = detectCityInText(norm);
  let rememberedCity: { cityId: string; label: string } | null = currentCity;
  if (!rememberedCity) {
    for (let i = history.length - 1; i >= 0; i--) {
      const hNorm = normalizeText(history[i].content);
      const found = detectCityInText(hNorm);
      if (found) {
        rememberedCity = found;
        break;
      }
    }
  }

  const allMentionedCities = detectAllCitiesInText(
    [...history.slice(-3).map((h) => normalizeText(h.content)), norm].join(' ')
  );

  const currentCategory = detectCategoryInText(norm);
  let rememberedCategory: ServiceCategory | null = currentCategory;
  if (!rememberedCategory && isShortFollowUp) {
    for (let i = history.length - 1; i >= Math.max(0, history.length - 4); i--) {
      const hNorm = normalizeText(history[i].content);
      const found = detectCategoryInText(hNorm);
      if (found) {
        rememberedCategory = found;
        break;
      }
    }
  }

  const prefersNorth = /\b(nord|atacora|borgou|savane|montagne|safari)\b/.test(norm);
  const prefersSouth = /\b(sud|plage|mer|ocean|littoral|cote|lagune)\b/.test(norm);
  const wantsPriceInfo = /\b(combien|cmb|prix|tarif|tarifs|cout|coute|budget|cher|fcfa|xof|euros|euro|frais de dossier)\b/.test(
    norm
  );
  const mentionsFamily = /\b(famille|enfants|enfant|bebe|parents|groupe)\b/.test(norm);

  const normalizedTargetFr = normalizeText(targetCountryDef.nameFr);
  const normalizedTargetEn = normalizeText(targetCountryDef.nameEn);
  const isGeneralCountryQuery =
    !currentCity &&
    !currentCategory &&
    (/\b(connais rien|decouvrir|visiter|parle moi|c est comment|quelles villes|quels endroits|ou aller|je ne sais pas)\b/.test(
      norm
    ) ||
      norm === normalizedTargetFr ||
      norm === `la ${normalizedTargetFr}` ||
      norm === `le ${normalizedTargetFr}` ||
      norm === normalizedTargetEn);

  let intent: ConversationAnalysis['intent'] = 'tourism_dialogue';
  if (!hasAlphaNum || (norm.length >= 4 && !/[aeiouy]/i.test(norm) && !hasKnownShortToken && !/\b(bjr|bsr|slt|cv|cmb|htl|vtc)\b/.test(norm))) {
    intent = 'unclear_gibberish';
  } else if (isPureGreeting && !isHowAreYou) {
    intent = 'greeting';
  } else if (isHowAreYou) {
    intent = 'how_are_you';
  } else if (isThanks) {
    intent = 'thanks';
  } else if (isGoodbye) {
    intent = 'goodbye';
  } else if (isEmergencyInfo) {
    intent = 'emergency_info';
  } else if (isFormalitiesInfo) {
    intent = 'formalities_info';
  } else if (isItineraryRequest || isModifyingActiveDraft) {
    intent = 'itinerary_request';
  } else if (isCapabilities) {
    intent = 'capabilities';
  } else if (wantsPriceInfo && !rememberedCity && !rememberedCategory) {
    intent = 'budget_question';
  } else if (isGeneralCountryQuery) {
    intent = 'general_benin';
  }

  const northCities = new Set(['parakou', 'natitingou', 'boukoumbe', 'tanguieta', 'nikki', 'djougou', 'kandi']);
  const southCities = new Set(['cotonou', 'ouidah', 'ganvie', 'porto-novo', 'grand-popo', 'possotome', 'abomey-calavi', 'seme-podji']);

  const mergedCatalog = getCountryItemsPool(targetCountryCode, extraPublishedItems).filter(
    (i) => i.status === 'published' && i.dataOrigin !== 'demo_test'
  );

  // Guard city detection to belong to the active country (when non-BJ, ignore Benin city names unless explicitly found in active country cities)
  const validCountryCityIds = new Set(targetCountryDef.cities.map((c) => c.id));
  if (rememberedCity && !validCountryCityIds.has(rememberedCity.cityId)) {
    const matchedLocalCity = targetCountryDef.cities.find((ct) =>
      norm.includes(normalizeText(ct.name)) || norm.includes(normalizeText(ct.id))
    );
    rememberedCity = matchedLocalCity
      ? { cityId: matchedLocalCity.id, label: matchedLocalCity.name }
      : null;
  }

  let candidates = mergedCatalog.filter((i) => !isAmaroOwnAssistanceOffer(i));
  if (rememberedCity) {
    const cityMatches = candidates.filter(
      (item) =>
        item.cityId === rememberedCity!.cityId ||
        (item.coveredCities && item.coveredCities.includes(rememberedCity!.cityId))
    );
    if (cityMatches.length > 0) candidates = cityMatches;
  } else if (targetCountryCode === 'BJ' && prefersNorth) {
    candidates = candidates.filter((item) => northCities.has(item.cityId));
  } else if (targetCountryCode === 'BJ' && prefersSouth) {
    candidates = candidates.filter((item) => southCities.has(item.cityId));
  }

  let noRestaurantInRequestedCity = false;
  if (rememberedCategory) {
    const catMatches = candidates.filter((item) => item.category === rememberedCategory);
    if (catMatches.length > 0) {
      candidates = catMatches;
    } else if (rememberedCity) {
      if (rememberedCategory === 'restaurant') {
        noRestaurantInRequestedCity = true;
      }
      const nationalCat = mergedCatalog.filter(
        (item) => item.category === rememberedCategory && !isAmaroOwnAssistanceOffer(item)
      );
      if (nationalCat.length > 0) candidates = nationalCat;
    }
  }

  // Strictly prioritize conventioned partners (« Partenaire AMARO ») first!
  const scored = [...candidates].sort((a, b) => {
    const aPart = a.dataOrigin === 'verified_partner' ? 1 : 0;
    const bPart = b.dataOrigin === 'verified_partner' ? 1 : 0;
    if (aPart !== bPart) return bPart - aPart;
    if (wantsPriceInfo && Boolean(a.priceKnown) !== Boolean(b.priceKnown)) {
      return a.priceKnown ? -1 : 1;
    }
    const verifRank = (v?: string) => (v === 'verified' ? 3 : v === 'partially_verified' ? 2 : 1);
    return verifRank(b.verificationStatus) - verifRank(a.verificationStatus);
  });

  const matchedItems =
    intent === 'greeting' ||
    intent === 'how_are_you' ||
    intent === 'thanks' ||
    intent === 'goodbye' ||
    intent === 'unclear_gibberish'
      ? []
      : scored.slice(0, 5);

  const suggestedItems: AssistantSuggestionItem[] = matchedItems.slice(0, 3).map((it) => ({
    id: it.id,
    title: it.title,
    category: it.category,
    cityId: it.cityId,
    priceKnown: Boolean(it.priceKnown),
    priceAmount: it.priceAmount,
    currency: it.currency,
    priceRangeNote: it.priceRangeNote,
    verificationStatus: it.verificationStatus || 'verified',
    dataOrigin: it.dataOrigin,
  }));

  let historyDays: number | null = null;
  for (const h of history) {
    if (h.role === 'user') {
      const hNorm = normalizeText(h.content);
      const hMatch = hNorm.match(/\b(\d{1,2})\s*(jours|jour|j|nuits|nuit)\b/);
      if (hMatch && !historyDays) historyDays = Number(hMatch[1]);
    }
  }
  const effectiveDays = requestedDays || historyDays || 3;

  let draftItinerary: AssistantDraftItinerary | null = null;
  if (isModifyingActiveDraft && activeDraft) {
    const mod = modifyDraftItinerary(activeDraft, rawMessage, extraPublishedItems, targetCountryCode);
    draftItinerary = mod.modifiedDraft;
  } else if (isConfirmingDraftProposal || isDirectGenerationRequest) {
    const filteredCities = allMentionedCities.filter((cid) => validCountryCityIds.has(cid));
    draftItinerary = buildRealDraftItinerary({
      countryCode: targetCountryCode,
      daysCount: effectiveDays,
      travelersCount: requestedTravelers || (mentionsFamily ? 4 : 2),
      preferredCities: filteredCities.length > 0 ? filteredCities : undefined,
      prefersNorth,
      maxVisitsCityChangeDay: systemSettings?.maxVisitsCityChangeDay,
      maxVisitsSameCityDay: systemSettings?.maxVisitsSameCityDay,
      dossierFeeXof: systemSettings?.dossierFeeXof,
      extraPublishedItems,
    });
  }

  const suggestedActions: AssistantQuickAction[] = [];
  if (draftItinerary) {
    suggestedActions.push({
      kind: 'generate_draft',
      label:
        locale === 'en'
          ? 'Save this draft in my Journey Folder'
          : isSignedIn
          ? 'Enregistrer ce brouillon dans mon dossier'
          : 'Sauvegarder ce brouillon (connexion)',
    });
  }
  if (intent === 'general_benin' || intent === 'capabilities') {
    suggestedActions.push({
      kind: 'explore_benin',
      label:
        locale === 'en'
          ? `Explore ${targetCountryDef.nameEn} (Free Guide)`
          : `Explorer ${targetCountryDef.nameFr} (Guide gratuit)`,
    });
  }
  if (rememberedCity) {
    suggestedActions.push({
      kind: 'filter_city',
      cityId: rememberedCity.cityId,
      category: rememberedCategory || undefined,
      label:
        locale === 'en'
          ? `See catalogue in ${rememberedCity.label}`
          : `Voir les offres à ${rememberedCity.label}`,
    });
  }
  suggestedActions.push({
    kind: 'open_journey',
    label:
      locale === 'en'
        ? 'Prepare my Journey Folder'
        : isSignedIn
        ? 'Ouvrir mon dossier de voyage'
        : 'Préparer mon dossier de voyage',
  });

  const readyToProposeDraft =
    !draftItinerary &&
    Boolean(
      (allMentionedCities.length > 0 && (requestedDays || requestedTravelers)) ||
        (requestedDays && requestedTravelers) ||
        (requestedDays && requestedDays >= 2) ||
        isItineraryRequest
    );

  // Spontaneous quick action when ready to propose draft
  if (readyToProposeDraft) {
    suggestedActions.unshift({
      kind: 'generate_draft',
      label: locale === 'en' ? 'Yes, generate my draft and agenda' : 'Oui, générer mon dossier et mon agenda',
    });
  }

  // Bloc 4.1: Fast local answer path (0-5 ms!) for frequent / deterministic intents
  const hasTriggerToken = /trigger_secret_error/i.test(rawMessage);
  const canAnswerLocally =
    !hasTriggerToken &&
    (intent === 'greeting' ||
      intent === 'how_are_you' ||
      intent === 'thanks' ||
      intent === 'goodbye' ||
      intent === 'unclear_gibberish' ||
      intent === 'emergency_info' ||
      intent === 'formalities_info' ||
      intent === 'budget_question' ||
      intent === 'capabilities' ||
      intent === 'general_benin' ||
      noRestaurantInRequestedCity ||
      Boolean(draftItinerary));

  return {
    countryCode: targetCountryCode,
    normalizedCurrent: norm,
    intent,
    canAnswerLocally,
    greetingVariant,
    activeCityId: rememberedCity?.cityId || null,
    activeCityLabel: rememberedCity?.label || null,
    prefersNorth,
    prefersSouth,
    activeCategory: rememberedCategory,
    wantsPriceInfo,
    mentionsFamily,
    requestedDays,
    requestedTravelers,
    isShortFollowUp,
    matchedItems,
    suggestedItems,
    suggestedActions: suggestedActions.slice(0, 3),
    draftItinerary,
    noRestaurantInRequestedCity,
    readyToProposeDraft,
    canOfferFolderGeneration: readyToProposeDraft,
  };
}

/**
 * Bloc 4.1: Contexte réduit et préfiltré envoyé à Gemini (uniquement les 5 fiches pertinentes
 * et totaux calculés dynamiquement — jamais le catalogue brut de 168+ objets).
 */
export function buildCatalogueContextSnippet(
  analysis: ConversationAnalysis,
  extraPublishedItems?: CatalogueItem[]
): string {
  const code = (analysis.countryCode || 'CI').toUpperCase();
  const cDef =
    COUNTRIES_REGISTRY.find((c) => c.code === code) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI') ||
    COUNTRIES_REGISTRY[0];
  const pool = getCountryItemsPool(code, extraPublishedItems);
  const counts = computeDynamicCatalogueCounts(pool);
  const lines: string[] = [];
  if (code === 'BJ') {
    lines.push(
      `Repères Bénin : Capitale ${BENIN_GENERAL_PROFILE.constitutionalCapital} ; Métropole ${BENIN_GENERAL_PROFILE.economicSeat} ; Monnaie XOF (1 EUR = 655,957 XOF) ; 12 départements ; ${counts.thirdPartyCount} fiches d'établissements tiers + ${counts.amaroAssistanceCount} formules d'accompagnement humain AMARO.`
    );
  } else {
    lines.push(
      `Repères ${cDef.nameFr} (${cDef.code}) : Monnaie ${cDef.currency} ; Fuseau ${cDef.timezone} ; Villes : ${cDef.cities.map((ct) => ct.name).join(', ')} ; ${counts.thirdPartyCount} fiches d'établissements recensées.`
    );
  }

  if (analysis.matchedItems.length > 0) {
    lines.push('Fiches préfiltrées pertinentes :');
    for (const item of analysis.matchedItems) {
      const badge =
        item.dataOrigin === 'verified_partner'
          ? 'Partenaire AMARO'
          : 'Recensé, non vérifié';
      const priceText =
        item.priceKnown === false
          ? 'Tarif sur demande / à confirmer'
          : item.priceAmount === 0
          ? `Accès libre (0 ${item.currency || cDef.currency})`
          : `${item.priceAmount.toLocaleString('fr-FR')} ${item.currency}`;
      lines.push(
        `- [${badge}] "${item.title}" (${item.category}, ${item.cityId}) : ${priceText}`
      );
    }
  }

  return lines.join('\n');
}

export function buildConversationalSystemPrompt(params: {
  locale: LocaleCode;
  analysis: ConversationAnalysis;
  journeyContextJson: string;
  isSignedIn: boolean;
}): string {
  const { locale, analysis, journeyContextJson, isSignedIn } = params;
  const code = (analysis.countryCode || 'CI').toUpperCase();
  const cDef =
    COUNTRIES_REGISTRY.find((c) => c.code === code) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI') ||
    COUNTRIES_REGISTRY[0];
  const catalogueBlock = buildCatalogueContextSnippet(analysis);
  const folderBlock = journeyContextJson
    ? `Dossier actif : ${journeyContextJson.slice(0, 500)}`
    : isSignedIn
    ? 'Client connecté sans étapes actives.'
    : 'Visiteur libre non connecté (exploration gratuite ; connexion uniquement pour sauvegarder ou ouvrir un dossier).';

  if (locale === 'en') {
    return `You are AMARO, warm, concise travel counselor for ${cDef.nameEn} on AMARO.VOYAGE.
Rules:
1. Reply in 60-120 words max, natural and warm. Ask at most 1-2 short clarifying questions (dates/duration, travelers, travel intention) before proposing a draft itinerary.
2. Focus strictly on ${cDef.nameEn} (${cDef.currency}). NEVER mention another country or another country's currency/cities.
3. Cite ONLY the prefiltered real items below. Distinguish "Partenaire AMARO" from "Recensé, non vérifié" and known prices from "price on request". Never invent prices or availability.
4. Mention that exploration and itinerary drafts are free.
${catalogueBlock}
${folderBlock}`;
  }

  return `Tu es AMARO, conseiller voyage humain, attentif et concis d’AMARO.VOYAGE pour ${cDef.nameFr}.
Règles strictes :
1. Réponds en 60 à 130 mots maximum. Pour construire un séjour, pose 1 ou 2 questions courtes (durée/dates, voyageurs, intention du voyage).
2. Reste strictement isolé sur ${cDef.nameFr} (devise : ${cDef.currency}). Ne cite JAMAIS un autre pays ni ses villes ou sa devise.
3. Cite UNIQUEMENT les fiches réelles ci-dessous en distinguant « Partenaire AMARO » (prioritaire) et « Recensé, non vérifié », ainsi que tarifs connus et « tarif sur demande ». N’invente jamais de prix ni de disponibilité.
4. Rappelle sobrement si pertinent que l’exploration et le brouillon sont gratuits.
${catalogueBlock}
${folderBlock}`;
}

function formatCountryWithArticleFr(code: string, nameFr: string): string {
  const upper = code.toUpperCase();
  if (upper === 'CI') return 'la Côte d’Ivoire';
  if (upper === 'BJ') return 'le Bénin';
  if (upper === 'SN') return 'le Sénégal';
  if (upper === 'TG') return 'le Togo';
  if (upper === 'GH') return 'le Ghana';
  if (upper === 'FR') return 'la France';
  if (upper === 'US') return 'les États-Unis';
  if (/^(le|la|l’|les)\s/i.test(nameFr)) return nameFr;
  if (/^[aeiouyéèêàî]/i.test(nameFr)) return `l’${nameFr}`;
  if (/e$/i.test(nameFr)) return `la ${nameFr}`;
  return `le ${nameFr}`;
}

function formatCountryInFr(code: string, nameFr: string): string {
  const upper = code.toUpperCase();
  if (upper === 'CI') return 'en Côte d’Ivoire';
  if (upper === 'BJ') return 'au Bénin';
  if (upper === 'SN') return 'au Sénégal';
  if (upper === 'TG') return 'au Togo';
  if (upper === 'GH') return 'au Ghana';
  if (upper === 'FR') return 'en France';
  if (upper === 'US') return 'aux États-Unis';
  if (/^[aeiouyéèêàî]/i.test(nameFr) || /e$/i.test(nameFr)) return `en ${nameFr}`;
  return `au ${nameFr}`;
}

function formatCountryOfFr(code: string, nameFr: string): string {
  const upper = code.toUpperCase();
  if (upper === 'CI') return 'de Côte d’Ivoire';
  if (upper === 'BJ') return 'du Bénin';
  if (upper === 'SN') return 'du Sénégal';
  if (upper === 'TG') return 'du Togo';
  if (upper === 'GH') return 'du Ghana';
  if (upper === 'FR') return 'de France';
  if (upper === 'US') return 'des États-Unis';
  if (/^[aeiouyéèêàî]/i.test(nameFr)) return `d’${nameFr}`;
  if (/e$/i.test(nameFr)) return `de ${nameFr}`;
  return `du ${nameFr}`;
}

export function buildResilientHumanReply(
  analysis: ConversationAnalysis,
  locale: LocaleCode
): string {
  const code = (analysis.countryCode || 'CI').toUpperCase();
  const cDef =
    COUNTRIES_REGISTRY.find((c) => c.code === code) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI') ||
    COUNTRIES_REGISTRY[0];
  const counts = computeDynamicCatalogueCounts(getCountryItemsPool(code));
  const cityNames = cDef.cities.slice(0, 4).map((c) => c.name).join(', ');
  const countryArticleFr = formatCountryWithArticleFr(code, cDef.nameFr);
  const countryInFr = formatCountryInFr(code, cDef.nameFr);
  const countryOfFr = formatCountryOfFr(code, cDef.nameFr);

  if (code !== 'BJ') {
    if (locale === 'en') {
      if (analysis.intent === 'unclear_gibberish') {
        return `Just to be sure I understand: would you like to explore a city in ${cDef.nameEn} (${cityNames}), check prices in ${cDef.currency}, or build a draft itinerary?`;
      }
      if (analysis.draftItinerary) {
        const d = analysis.draftItinerary;
        return `I prepared a balanced ${d.daysCount}-day draft in ${cDef.nameEn} across ${d.cities.join(' → ')} for ${d.travelersCount} traveler(s), with daily free time.\n• Local currency: ${cDef.currency}.\n• Note: all partner availability and unconfirmed rates are verified before final confirmation.`;
      }
      if (analysis.intent === 'itinerary_request') {
        return `Happy to build a tailored itinerary draft in ${cDef.nameEn} (${cityNames})! Just tell me two simple details:\n1. How many days and how many travelers?\n2. Your main travel focus (culture & heritage, coastal relaxation, highlands/nature, business, or family)?`;
      }
      if (analysis.intent === 'capabilities') {
        return `I help you freely explore ${cDef.nameEn} (${cDef.cities.length} key destinations including ${cityNames}), browse ${counts.thirdPartyCount} referenced establishments and sites (clearly distinguishing verified "Partenaires AMARO" from "Recensé, non vérifié"), and build a balanced itinerary draft in ${cDef.currency}. How many days are you planning?`;
      }
      if (analysis.intent === 'general_benin') {
        const highlights = cDef.cities
          .slice(0, 5)
          .map((ct) => `• ${ct.name} (${ct.region}) : ${ct.summaryEn}`)
          .join('\n');
        return `${cDef.nameEn} (${counts.thirdPartyCount} referenced places and heritage sites, local currency ${cDef.currency}):\n${highlights}\nHow many days and travelers are you considering?`;
      }
      if (analysis.intent === 'emergency_info') {
        const lines = cDef.emergencyNumbers
          .map((e) => `• ${e.serviceEn || e.serviceFr}: ${e.number} (${e.sourceNote})`)
          .join('\n');
        return `Official emergency numbers recorded for ${cDef.nameEn}:\n${lines}`;
      }
      if (analysis.intent === 'formalities_info') {
        const rules = [
          cDef.protocols?.visaFr,
          cDef.protocols?.vaccinesHealthFr,
          ...(cDef.localRulesEn || []),
        ].filter(Boolean).slice(0, 3);
        return `Traveler formalities for ${cDef.nameEn}:\n• ${rules.join('\n• ')}`;
      }
      if (analysis.intent === 'budget_question') {
        return `Honest budget overview for ${cDef.nameEn} (${cDef.currency}):\n• Exploration & itinerary draft: 0 ${cDef.currency} (100% free).\n• Payment methods: ${cDef.paymentMethods.join(', ')}.\nTell me your duration and group size for a detailed estimate.`;
      }
      if (analysis.intent === 'greeting') {
        return `Hello and welcome to AMARO! Would you like to explore ${cDef.nameEn} (${cityNames}) freely or prepare a tailored itinerary draft?`;
      }
      if (analysis.intent === 'how_are_you') {
        return `Doing great, thank you! Ready to help you discover ${cDef.nameEn} (${cityNames}) or organize a balanced trip draft.`;
      }
      if (analysis.intent === 'thanks') {
        return 'My pleasure! Let me know if you want to explore another city or save your itinerary draft.';
      }
      if (analysis.intent === 'goodbye') {
        return 'See you soon on AMARO! Your preparation remains free and accessible anytime.';
      }
      if (analysis.noRestaurantInRequestedCity && analysis.activeCityLabel) {
        const fallbackList = analysis.matchedItems
          .slice(0, 3)
          .map((item) => `• [${item.dataOrigin === 'verified_partner' ? 'Partenaire AMARO' : 'Recensé, non vérifié'}] ${item.title} (${item.cityId})`)
          .join('\n');
        return fallbackList
          ? `To be completely transparent, no restaurant is listed yet in ${analysis.activeCityLabel} in our current catalogue. Here are verified dining options already listed in other cities of ${cDef.nameEn}:\n${fallbackList}\n\nWould you still like an itinerary draft for ${analysis.activeCityLabel} (lodging and sites)?`
          : `No restaurant is listed yet in ${analysis.activeCityLabel} in our ${cDef.nameEn} catalogue. Would you like an itinerary draft with accommodation and cultural sites in ${analysis.activeCityLabel}?`;
      }
      if (analysis.matchedItems.length > 0) {
        const listText = analysis.matchedItems
          .slice(0, 3)
          .map((item) => {
            const priceLabel =
              item.priceKnown === false
                ? 'Rate to confirm'
                : `${item.priceAmount.toLocaleString('en-US')} ${item.currency}`;
            return `• ${item.title} (${item.cityId}) — ${priceLabel}`;
          })
          .join('\n');
        return `Real listings for ${cDef.nameEn}:\n${listText}`;
      }
      return `Welcome to ${cDef.nameEn} on AMARO! We reference ${counts.thirdPartyCount} local establishments and sites (${cityNames}). Local currency: ${cDef.currency}. How many days are you planning?`;
    }

    if (analysis.intent === 'unclear_gibberish') {
      return `Je veux être sûr de bien vous comprendre : souhaitez-vous explorer une ville ${countryInFr} (${cityNames}), connaître un tarif en ${cDef.currency} ou préparer un brouillon d’itinéraire ?`;
    }
    if (analysis.intent === 'greeting') {
      if (analysis.greetingVariant === 'bonsoir') {
        return `Bonsoir et bienvenue sur AMARO ! Souhaitez-vous explorer librement ${countryArticleFr} (${cityNames}) ou préparer un brouillon d’itinéraire (indiquez simplement la durée et le nombre de voyageurs) ?`;
      }
      return `Bonjour et bienvenue sur AMARO ! Souhaitez-vous explorer librement ${countryArticleFr} (${cityNames}) ou préparer un brouillon d’itinéraire en m’indiquant votre durée et le nombre de voyageurs ?`;
    }
    if (analysis.intent === 'how_are_you') {
      return `Je vais très bien, merci ! Prêt à vous accompagner ${countryInFr} : souhaitez-vous découvrir ${cityNames} ou préparer votre programme ?`;
    }
    if (analysis.intent === 'thanks') {
      return 'Avec plaisir ! Dites-moi si vous souhaitez explorer un autre lieu ou enregistrer votre brouillon.';
    }
    if (analysis.intent === 'goodbye') {
      return 'À très bientôt sur AMARO ! Votre préparation reste libre et accessible à votre rythme.';
    }
    if (analysis.intent === 'emergency_info') {
      const lines = cDef.emergencyNumbers
        .map((e) => `• ${e.serviceFr} : ${e.number} (${e.sourceNote})`)
        .join('\n');
      return `Voici les numéros d’urgence officiels enregistrés pour ${countryArticleFr} :\n${lines}`;
    }
    if (analysis.intent === 'formalities_info') {
      const details = [
        cDef.protocols?.visaFr ? `• Visa & entrée : ${cDef.protocols.visaFr}` : null,
        cDef.protocols?.vaccinesHealthFr ? `• Santé & vaccins : ${cDef.protocols.vaccinesHealthFr}` : null,
        cDef.protocols?.electricalPlugs ? `• Prises électriques : ${cDef.protocols.electricalPlugs}` : null,
        ...(cDef.localRulesFr || []).slice(0, 2).map((r) => `• ${r}`),
      ].filter(Boolean);
      return `Repères pratiques pour voyager ${countryInFr} :\n${details.join('\n')}`;
    }
    if (analysis.intent === 'budget_question') {
      return `Repères budgétaires pour ${countryArticleFr} :\n• Devise officielle : ${cDef.currency}\n• Moyens de paiement : ${cDef.paymentMethods.join(', ')}\n• Exploration & brouillon d’itinéraire : 100 % gratuits. Les tarifs affichés sont en ${cDef.currency} avec conversion indicative.`;
    }
    if (analysis.draftItinerary) {
      const d = analysis.draftItinerary;
      return `Voici une proposition d’itinéraire sur ${d.daysCount} jours ${countryInFr} (${d.cities.join(' → ')}) pour ${d.travelersCount} voyageur(s) :\n• Devise locale : ${cDef.currency}${d.onRequestCount > 0 ? ` (${d.onRequestCount} prestation(s) « tarif à vérifier »)` : ''}.\n• Chaque journée conserve une plage de temps libre.`;
    }
    if (analysis.intent === 'itinerary_request') {
      return `Avec plaisir pour vous construire un brouillon d’itinéraire réel ${countryInFr} (${cityNames}) ! Pour qu’il vous ressemble en deux repères simples :\n1. Combien de jours et combien de voyageurs prévoyez-vous ?\n2. Quelle est l’intention principale de ce voyage (découverte culturelle, détente balnéaire, nature & montagnes, affaires ou famille) ?`;
    }
    if (analysis.intent === 'capabilities') {
      return `Je vous aide gratuitement à explorer ${countryArticleFr} (${cDef.cities.length} étapes phares dont ${cityNames}), consulter ${counts.thirdPartyCount} établissements et sites référencés (en distinguant clairement nos « Partenaires AMARO » des adresses « Recensé, non vérifié ») et préparer un brouillon d’itinéraire équilibré avec plages de temps libre en ${cDef.currency}. Combien de jours envisagez-vous ?`;
    }
    if (analysis.intent === 'general_benin') {
      const cityHighlights = cDef.cities
        .slice(0, 5)
        .map((ct) => `• ${ct.name} (${ct.region}) : ${ct.summaryFr}`)
        .join('\n');
      return `${cDef.nameFr} compte actuellement ${counts.thirdPartyCount} adresses et sites recensés en devise ${cDef.currency} :\n${cityHighlights}\nCombien de jours aimeriez-vous partir et dans quel esprit (culture, plages, nature, affaires, famille) ?`;
    }
    if (analysis.noRestaurantInRequestedCity && analysis.activeCityLabel) {
      const fallbackList = analysis.matchedItems
        .slice(0, 3)
        .map((item) => `• [${item.dataOrigin === 'verified_partner' ? 'Partenaire AMARO' : 'Recensé, non vérifié'}] ${item.title} (${item.cityId})`)
        .join('\n');
      return fallbackList
        ? `En toute transparence, aucun restaurant n’est encore recensé à ${analysis.activeCityLabel} dans notre catalogue actuel. Voici les tables déjà recensées dans d’autres villes ${countryOfFr} :\n${fallbackList}\n\nSouhaitez-vous que je prépare néanmoins votre brouillon d’itinéraire pour ${analysis.activeCityLabel} (hébergement et sites) ?`
        : `En toute transparence, aucun restaurant n’est encore recensé à ${analysis.activeCityLabel} dans notre catalogue actuel ${countryOfFr}. Souhaitez-vous que je prépare néanmoins votre brouillon d’itinéraire pour ${analysis.activeCityLabel} (hébergement et sites) ?`;
    }
    if (analysis.matchedItems.length > 0) {
      const listText = analysis.matchedItems
        .slice(0, 3)
        .map((item) => {
          const badge =
            item.dataOrigin === 'verified_partner'
              ? 'Partenaire AMARO'
              : 'Recensé, non vérifié';
          const priceLabel =
            item.priceKnown === false
              ? 'Tarif à vérifier / sur demande'
              : item.priceAmount === 0
              ? 'Accès libre'
              : `${item.priceAmount.toLocaleString('fr-FR')} ${item.currency}`;
          return `• [${badge}] ${item.title} (${item.cityId}) — ${priceLabel}`;
        })
        .join('\n');
      const whereLabel = analysis.activeCityLabel
        ? ` à ${analysis.activeCityLabel}`
        : ` ${countryInFr}`;
      const proactivePrompt = analysis.readyToProposeDraft
        ? 'Je peux préparer votre dossier de voyage et votre agenda. Voulez-vous que je les génère ?'
        : 'Souhaitez-vous que je les intègre dans un brouillon d’itinéraire (précisez-moi le nombre de jours et de voyageurs) ?';
      return `Voici des options réelles du catalogue AMARO${whereLabel} :\n${listText}\n\n${proactivePrompt}`;
    }
    return `${cDef.nameFr} compte actuellement ${counts.thirdPartyCount} adresses et sites recensés (${cityNames}) en devise locale (${cDef.currency}), langue(s) : ${cDef.languages.join(', ')}. Combien de jours envisagez-vous ?`;
  }

  const beninCounts = computeDynamicCatalogueCounts(ALL_REAL_BENIN_ITEMS);

  if (locale === 'en') {
    if (analysis.draftItinerary) {
      const d = analysis.draftItinerary;
      return `I prepared a balanced ${d.daysCount}-day draft across ${d.cities.join(' → ')} for ${d.travelersCount} traveler(s), including daily free breathing time.\n• Known indicative items: ${d.knownBudgetXof.toLocaleString('en-US')} XOF${d.onRequestCount > 0 ? ` (+ ${d.onRequestCount} item(s) on request)` : ''}.\n• Next step when ready: open your dossier (${d.dossierFeeNextStepXof.toLocaleString('en-US')} XOF deductible) so AMARO coordinates real availability.`;
    }
    if (analysis.intent === 'greeting') {
      return 'Hello and welcome to AMARO! Would you like to explore Benin freely or prepare a tailored itinerary draft in 2 quick questions?';
    }
    return `Welcome to AMARO! We reference ${beninCounts.thirdPartyCount} real establishments and heritage sites across Benin's 12 departments (plus ${beninCounts.amaroAssistanceCount} optional AMARO human assistance formulas). Tell me your duration and what inspires you (culture, beaches, roots, family, North), and I will build your draft itinerary.`;
  }

  if (analysis.intent === 'unclear_gibberish') {
    return 'Je veux être sûr de bien vous comprendre : souhaitez-vous explorer une ville du Bénin, connaître un tarif ou générer un brouillon d’itinéraire sur mesure ?';
  }
  if (analysis.intent === 'greeting') {
    if (analysis.greetingVariant === 'bonsoir') {
      return 'Bonsoir et bienvenue sur AMARO ! Souhaitez-vous découvrir une région du Bénin ou préparer un brouillon d’itinéraire (dites-moi simplement votre durée et l’esprit du séjour) ?';
    }
    return 'Bonjour et bienvenue sur AMARO ! Souhaitez-vous explorer librement le Bénin ou que je vous prépare un brouillon d’itinéraire en me donnant votre durée et le nombre de voyageurs ?';
  }
  if (analysis.intent === 'how_are_you') {
    return 'Je vais très bien, merci ! Prêt à vous aider sereinement : préférez-vous explorer une étape (Cotonou, Ouidah, Abomey, Grand-Popo, Natitingou) ou bâtir votre brouillon de séjour ?';
  }
  if (analysis.intent === 'thanks') {
    return 'Avec plaisir ! Dites-moi si vous souhaitez remplacer une étape, ajuster le rythme ou sauvegarder votre brouillon dans votre dossier.';
  }
  if (analysis.intent === 'goodbye') {
    return 'À très bientôt sur AMARO ! Votre préparation reste libre et accessible à votre rythme.';
  }
  if (analysis.intent === 'emergency_info') {
    const lines = DEFAULT_EMERGENCY_NUMBERS_BJ.map(
      (e) =>
        `• ${e.serviceFr} : ${e.number}${e.verifiedByOwner ? '' : ' (numéro à confirmer)'}`
    ).join('\n');
    return `Voici les repères d’urgence enregistrés pour le Bénin :\n${lines}\n\nEn cas d’imprévu pendant un séjour actif, utilisez aussi le bouton « Signaler un imprévu » dans l’espace Urgences.`;
  }
  if (analysis.intent === 'formalities_info') {
    return 'Pour entrer en République du Bénin :\n• Ressortissants internationaux (hors exemptions CEDEAO / accords africains) : demande officielle d’e-Visa uniquement sur https://evisa.bj avant le départ.\n• Santé : carnet international de vaccination contre la fièvre jaune exigé à l’aéroport de Cotonou et prévention antipaludique sur avis médical.\nSouhaitez-vous aussi préparer vos étapes d’arrivée à Cotonou ?';
  }
  if (analysis.draftItinerary) {
    const d = analysis.draftItinerary;
    return `Voici une première proposition équilibrée sur ${d.daysCount} jours (${d.cities.join(' → ')}) pour ${d.travelersCount} voyageur(s), avec une plage quotidienne de temps libre préservée :\n• Budget indicatif connu : ${d.knownBudgetXof.toLocaleString('fr-FR')} FCFA${
      d.onRequestCount > 0
        ? ` + ${d.onRequestCount} prestation(s) « tarif sur demande » à confirmer`
        : ''
    }.\n• Étape suivante (facultative) : sauvegardez gratuitement ce brouillon, puis ouvrez le dossier (${d.dossierFeeNextStepXof.toLocaleString('fr-FR')} FCFA déductibles du séjour confirmé) lorsque vous voudrez lancer les vérifications réelles.\nSouhaitez-vous remplacer une étape ou ajuster le rythme ?`;
  }
  if (analysis.intent === 'itinerary_request') {
    return 'Avec plaisir pour vous construire un brouillon d’itinéraire réel ! Pour qu’il vous ressemble en deux repères simples :\n1. Combien de jours et combien de voyageurs prévoyez-vous ?\n2. Quelle est l’intention principale de ce voyage (découverte culturelle, repos côtier, retour aux racines, famille ou nature du Nord) ?';
  }
  if (analysis.intent === 'capabilities') {
    return `Je vous aide gratuitement à explorer les 12 départements du Bénin, consulter ${beninCounts.thirdPartyCount} établissements et sites référencés (en distinguant clairement nos « Partenaires AMARO » des adresses « Recensé, non vérifié ») ainsi que ${beninCounts.amaroAssistanceCount} formules d’accompagnement humain AMARO, et générer un brouillon d’itinéraire équilibré avec temps libres. Combien de jours envisagez-vous ?`;
  }
  if (analysis.intent === 'budget_question') {
    return 'Repères budgétaires honnêtes au Bénin (1 EUR = 655,957 FCFA, parité fixe BCEAO) :\n• Exploration & brouillon d’itinéraire : 0 FCFA (100 % gratuit).\n• Ouverture d’un dossier de coordination réelle : 20 000 FCFA (déductibles de votre facture finale si vous confirmez votre séjour).\n• Hébergements : env. 20 000 à 45 000 FCFA/nuit (maisons d’hôtes / économique) ou 50 000 à 130 000 FCFA/nuit (confort) ; véhicule avec chauffeur : env. 35 000 à 75 000 FCFA/jour.\nCombien de jours et de personnes souhaitez-vous chiffrer ?';
  }
  if (analysis.intent === 'general_benin') {
    return `Le Bénin offre une diversité remarquable du littoral atlantique aux montagnes de l’Atacora (${beninCounts.thirdPartyCount} adresses et sites référencés) :\n• Sud : Cotonou, cité lacustre de Ganvié, Ouidah (mémoire et traditions), Porto-Novo et Grand-Popo.\n• Centre : Palais Royaux d’Abomey (UNESCO) et collines de Dassa-Zoumè.\n• Nord : Parakou, chutes de Kota, Tata Somba et Parc de la Pendjari.\nCombien de jours aimeriez-vous partir et dans quel esprit (culture, repos, racines, famille) ?`;
  }
  if (analysis.noRestaurantInRequestedCity && analysis.activeCityLabel) {
    const fallbackList = analysis.matchedItems
      .slice(0, 3)
      .map((item) => `• [${item.dataOrigin === 'verified_partner' ? 'Partenaire AMARO' : 'Recensé, non vérifié'}] ${item.title} (${item.cityId})`)
      .join('\n');
    return `En toute transparence, aucun restaurant n’est encore recensé à ${analysis.activeCityLabel} dans notre catalogue actuel. Voici les tables déjà recensées dans d’autres villes du Bénin :\n${fallbackList}\n\nSouhaitez-vous que je prépare néanmoins votre brouillon d’itinéraire pour ${analysis.activeCityLabel} (hébergement et sites) ?`;
  }
  if (analysis.matchedItems.length > 0) {
    const listText = analysis.matchedItems
      .slice(0, 3)
      .map((item) => {
        const badge =
          item.dataOrigin === 'verified_partner'
            ? 'Partenaire AMARO'
            : 'Recensé, non vérifié';
        const priceLabel =
          item.priceKnown === false
            ? 'Tarif sur demande / à confirmer'
            : item.priceAmount === 0
            ? 'Accès libre'
            : `${item.priceAmount.toLocaleString('fr-FR')} ${item.currency}`;
        return `• [${badge}] ${item.title} (${item.cityId}) — ${priceLabel}`;
      })
      .join('\n');
    const whereLabel = analysis.activeCityLabel
      ? ` à ${analysis.activeCityLabel}`
      : ' au Bénin';
    const proactivePrompt = analysis.readyToProposeDraft
      ? 'Je peux préparer votre dossier de voyage et votre agenda. Voulez-vous que je les génère ?'
      : 'Souhaitez-vous que je les intègre dans un brouillon d’itinéraire (précisez-moi le nombre de jours et de voyageurs) ?';
    return `Voici des options réelles du catalogue AMARO${whereLabel} (les Partenaires AMARO conventionnés apparaissent en recommandation prioritaire étiquetée) :\n${listText}\n\n${proactivePrompt}`;
  }

  return 'Pour vous préparer une proposition calme et précise, dites-moi simplement : combien de jours souhaitez-vous partir au Bénin, à combien de voyageurs, et quelle est l’intention éventuelle de votre séjour (découverte, retour aux racines, repos, rencontre, célébration) ?';
}

export function buildThreeBudgetPacks(params: {
  countryCode?: string;
  budgetInput: number;
  currency?: CurrencyCode;
  daysCount: number;
  travelersCount: number;
  startDateIso?: string;
  arrivalCityId?: string;
  maxVisitsCityChangeDay?: number;
  maxVisitsSameCityDay?: number;
  extraPublishedItems?: CatalogueItem[];
  rates?: Record<'EUR' | 'XOF' | 'USD', number>;
}): AssistantBudgetPacksResponse {
  const targetCountryCode = (params.countryCode || 'CI').toUpperCase();
  const inputCurrency: CurrencyCode =
    params.currency === 'EUR' || params.currency === 'USD' ? params.currency : 'XOF';
  const rates = params.rates || { EUR: 1, XOF: 655.957, USD: 1.08 };
  const days = Math.min(14, Math.max(2, Math.round(params.daysCount || 4)));
  const travelers = Math.min(12, Math.max(1, Math.round(params.travelersCount || 2)));
  const safeBudgetInput = Math.max(25_000, Number(params.budgetInput || 0) || 250_000);
  const targetBudgetXof = Math.max(
    25_000,
    convertCurrencyAmount(safeBudgetInput, inputCurrency, 'XOF', rates)
  );
  const startIso =
    params.startDateIso && /^\d{4}-\d{2}-\d{2}$/.test(params.startDateIso)
      ? params.startDateIso
      : addDaysIso(new Date().toISOString().slice(0, 10), 14);
  const endIso = addDaysIso(startIso, days - 1);

  const countryDef =
    COUNTRIES_REGISTRY.find((c) => c.code === targetCountryCode) ||
    COUNTRIES_REGISTRY.find((c) => c.code === 'CI');
  const defaultCities = (countryDef?.cities || []).map((c) => c.id);
  const arrivalCityId =
    params.arrivalCityId && defaultCities.includes(params.arrivalCityId)
      ? params.arrivalCityId
      : defaultCities[0] || (targetCountryCode === 'BJ' ? 'cotonou' : 'abidjan');

  const catalogPool = getCountryItemsPool(targetCountryCode, params.extraPublishedItems).filter(
    (it) =>
      it.status === 'published' &&
      it.dataOrigin !== 'demo_test' &&
      !isAmaroOwnAssistanceOffer(it) &&
      (it as unknown as { activationLevel?: string }).activationLevel !== 'level_a_verified'
  );

  const byId = new Map<string, CatalogueItem>();
  for (const it of catalogPool) {
    const prev = byId.get(it.id);
    if (!prev || it.dataOrigin === 'verified_partner') {
      byId.set(it.id, it);
    }
  }
  const allItems = Array.from(byId.values());

  const itemPriceXof = (it: CatalogueItem): number => {
    if (it.priceKnown === false || !it.priceAmount || it.priceAmount <= 0) return 0;
    const itemCur: CurrencyCode =
      it.currency === 'EUR' || it.currency === 'USD' ? it.currency : 'XOF';
    return convertCurrencyAmount(it.priceAmount, itemCur, 'XOF', rates);
  };

  const lodgings = allItems.filter((i) => i.category === 'accommodation');
  const transports = allItems.filter(
    (i) =>
      i.category === 'transport' &&
      !isPunctualUrbanOrDeliveryTransport({
        providerId: i.providerId,
        serviceId: i.id,
        serviceTitle: i.title,
      })
  );
  const fallbackTransports =
    transports.length > 0 ? transports : allItems.filter((i) => i.category === 'transport');
  const sites = allItems.filter((i) => i.category === 'site');
  const restaurants = allItems.filter((i) => i.category === 'restaurant');
  const wellnessAndCulture = allItems.filter(
    (i) => i.category === 'wellness' || i.category === 'translation' || i.category === 'shopping'
  );

  const sortForTier = (
    list: CatalogueItem[],
    tier: AssistantPackTier,
    preferredCity?: string
  ): CatalogueItem[] => {
    return [...list].sort((a, b) => {
      if (preferredCity) {
        const ac = a.cityId === preferredCity ? 1 : 0;
        const bc = b.cityId === preferredCity ? 1 : 0;
        if (ac !== bc) return bc - ac;
      }
      const ak = a.priceKnown !== false && itemPriceXof(a) > 0 ? 1 : 0;
      const bk = b.priceKnown !== false && itemPriceXof(b) > 0 ? 1 : 0;
      if (ak !== bk) return bk - ak;
      const ap = itemPriceXof(a);
      const bp = itemPriceXof(b);
      if (tier === 'essential') {
        if (ap !== bp) return ap - bp;
        return (b.dataOrigin === 'verified_partner' ? 1 : 0) - (a.dataOrigin === 'verified_partner' ? 1 : 0);
      }
      if (tier === 'comfort') {
        const av = a.dataOrigin === 'verified_partner' ? 1 : 0;
        const bv = b.dataOrigin === 'verified_partner' ? 1 : 0;
        if (av !== bv) return bv - av;
        return bp - ap;
      }
      // balanced: verified_partner first, then mid-price close to targetBudget / days
      const av = a.dataOrigin === 'verified_partner' ? 1 : 0;
      const bv = b.dataOrigin === 'verified_partner' ? 1 : 0;
      if (av !== bv) return bv - av;
      const idealDaily = Math.max(25_000, Math.round(targetBudgetXof / Math.max(2, days)));
      return Math.abs(ap - idealDaily * 0.4) - Math.abs(bp - idealDaily * 0.4);
    });
  };

  const makePackStep = (paramsStep: {
    dayIndex: number;
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    phaseLabel: string;
    item: CatalogueItem;
    units: number;
    notes: string;
    checkOutDate?: string;
    restaurantBookingType?: 'table_simple' | 'menu_fixe';
  }): AssistantPackStep => {
    const { item, units } = paramsStep;
    const priceKnown = item.priceKnown !== false && itemPriceXof(item) > 0;
    const rawProviderXof = priceKnown ? itemPriceXof(item) * units : 0;
    const circuit = item.dataOrigin === 'verified_partner' ? 'B' : 'A';
    const sched = computeCategoryPaymentSchedule({
      category: item.category,
      circuit,
      providerPrice: rawProviderXof,
      currency: 'XOF',
      restaurantBookingType: paramsStep.restaurantBookingType || 'table_simple',
    });

    const isFree = false;
    return {
      dayIndex: paramsStep.dayIndex,
      date: paramsStep.date,
      startTime: paramsStep.startTime,
      endTime: paramsStep.endTime,
      durationMinutes: paramsStep.durationMinutes,
      cityId: item.cityId || arrivalCityId,
      category: item.category,
      serviceId: item.id,
      serviceTitle: item.title,
      dataOrigin: item.dataOrigin,
      priceKnown,
      estimatedCostXof: sched.totalClientPrice,
      isFreeTimeBlock: isFree,
      notes: paramsStep.notes,
      providerId: item.providerId,
      isPartnerVerified: item.dataOrigin === 'verified_partner',
      hasPriceToVerify: !priceKnown,
      phaseLabel: paramsStep.phaseLabel,
      providerPriceXof: sched.providerPrice,
      amaroFeeXof: sched.amaroFee,
      payNowXof: sched.payNowAmount,
      payOnSiteXof: sched.payOnSiteAmount,
      totalStepXof: sched.totalClientPrice,
      isBookable: true,
      nightsOrDurationUnits: units,
      checkOutDate: paramsStep.checkOutDate,
    };
  };

  const buildPack = (
    tier: AssistantPackTier,
    tierLabel: string,
    tagline: string,
    recommended: boolean
  ): AssistantBudgetPack => {
    const nights = Math.max(1, days - 1);
    const lodgCandidates = sortForTier(lodgings, tier, arrivalCityId);
    let chosenLodging: CatalogueItem | null = null;
    if (lodgCandidates.length > 0) {
      if (tier === 'essential') {
        chosenLodging = lodgCandidates[0];
      } else if (tier === 'balanced') {
        // Pick an option whose nights fit cleanly inside ~55% of target budget when possible
        const maxLodgingPerNight = (targetBudgetXof * 0.55) / nights;
        chosenLodging =
          lodgCandidates.find((l) => {
            const p = itemPriceXof(l);
            return p > 0 && p <= maxLodgingPerNight;
          }) || lodgCandidates[Math.min(1, lodgCandidates.length - 1)];
      } else {
        chosenLodging = lodgCandidates[0];
      }
    }

    const transportCandidates = sortForTier(fallbackTransports, tier, arrivalCityId);
    const chosenTransport = transportCandidates[0] || null;

    const sortedSites = sortForTier(sites, tier, arrivalCityId);
    const sortedRestaurants = sortForTier(restaurants, tier, arrivalCityId);
    const sortedExtra = sortForTier(wellnessAndCulture, tier, arrivalCityId);

    const steps: AssistantPackStep[] = [];
    const usedSiteIds = new Set<string>();
    const usedExtraIds = new Set<string>();
    const roomsNeeded = chosenLodging
      ? Math.max(1, Math.ceil(travelers / Math.max(1, chosenLodging.capacity || 2)))
      : 1;

    // 1. Jour 1 — Transfert d'arrivée
    if (chosenTransport) {
      steps.push(
        makePackStep({
          dayIndex: 1,
          date: startIso,
          startTime: '09:00',
          endTime: '11:00',
          durationMinutes: 120,
          phaseLabel: 'Arrivée & Accueil',
          item: chosenTransport,
          units: 1,
          notes: `Accueil à l’arrivée (${arrivalCityId}) et transfert vers votre hébergement`,
        })
      );
    }

    // 2. Jour 1 — Hébergement du séjour complet (Arrivée -> Départ)
    if (chosenLodging) {
      steps.push(
        makePackStep({
          dayIndex: 1,
          date: startIso,
          startTime: '14:00',
          endTime: '16:00',
          durationMinutes: 120,
          phaseLabel: `Hébergement (${nights} nuit${nights > 1 ? 's' : ''})`,
          item: chosenLodging,
          units: nights * roomsNeeded,
          notes: `Séjour complet du ${startIso} au ${endIso} (${nights} nuit${nights > 1 ? 's' : ''}, ${roomsNeeded} chambre${roomsNeeded > 1 ? 's' : ''})`,
          checkOutDate: endIso,
        })
      );
    }

    // 3. Programme jour par jour (Activités + Tables + Temps libre quotidien)
    const maxVisitsPerDay = tier === 'essential' ? 1 : Math.min(2, params.maxVisitsSameCityDay ?? 2);
    for (let d = 0; d < days; d++) {
      const dayNumber = d + 1;
      const dateIso = addDaysIso(startIso, d);
      const isLastDay = d === days - 1;
      const primaryCity = chosenLodging?.cityId || arrivalCityId;

      if (!isLastDay) {
        // Découverte / Sites
        const visitsForDay = d === 0 ? 1 : maxVisitsPerDay;
        let addedToday = 0;
        for (const site of sortedSites) {
          if (addedToday >= visitsForDay) break;
          if (usedSiteIds.has(site.id)) continue;
          if (d === 0 && site.cityId !== primaryCity && sortedSites.some((s) => !usedSiteIds.has(s.id) && s.cityId === primaryCity)) {
            continue;
          }
          usedSiteIds.add(site.id);
          const startT = d === 0 ? '16:30' : addedToday === 0 ? '09:30' : '14:30';
          const endT = d === 0 ? '18:00' : addedToday === 0 ? '11:30' : '16:30';
          steps.push(
            makePackStep({
              dayIndex: dayNumber,
              date: dateIso,
              startTime: startT,
              endTime: endT,
              durationMinutes: 120,
              phaseLabel: `Découverte Jour ${dayNumber}`,
              item: site,
              units: travelers,
              notes: `Visite organisée pour ${travelers} voyageur${travelers > 1 ? 's' : ''}`,
            })
          );
          addedToday += 1;
        }

        // Restaurant (pour Packs Équilibre & Confort dès le Jour 1/2, ou Essentiel le Jour 2)
        const shouldAddDining =
          sortedRestaurants.length > 0 &&
          ((tier === 'essential' && d === 1) ||
            (tier === 'balanced' && d % 2 === 0) ||
            tier === 'comfort');
        if (shouldAddDining) {
          const rest = sortedRestaurants[d % sortedRestaurants.length];
          steps.push(
            makePackStep({
              dayIndex: dayNumber,
              date: dateIso,
              startTime: '19:30',
              endTime: '21:15',
              durationMinutes: 105,
              phaseLabel: `Table & Dégustation Jour ${dayNumber}`,
              item: rest,
              units: travelers,
              notes: `Réservation de table pour ${travelers} convive${travelers > 1 ? 's' : ''}`,
              restaurantBookingType: 'table_simple',
            })
          );
        }

        // Extra Bien-être / Artisanat / Guide sur Pack Confort (ou Équilibre jour milieu)
        const shouldAddExtra =
          sortedExtra.length > 0 &&
          ((tier === 'comfort' && d >= 1) || (tier === 'balanced' && d === Math.floor(days / 2)));
        if (shouldAddExtra) {
          const extra = sortedExtra.find((e) => !usedExtraIds.has(e.id)) || sortedExtra[0];
          if (extra) {
            usedExtraIds.add(extra.id);
            steps.push(
              makePackStep({
                dayIndex: dayNumber,
                date: dateIso,
                startTime: '16:45',
                endTime: '18:15',
                durationMinutes: 90,
                phaseLabel: `Expérience sélectionnée Jour ${dayNumber}`,
                item: extra,
                units: travelers,
                notes: `Moment d’immersion / bien-être inclus dans le ${tierLabel}`,
              })
            );
          }
        }
      }

      // Temps libre quotidien (respiration)
      steps.push({
        dayIndex: dayNumber,
        date: dateIso,
        startTime: isLastDay ? '10:00' : '12:15',
        endTime: isLastDay ? '12:00' : '13:45',
        durationMinutes: isLastDay ? 120 : 90,
        cityId: primaryCity,
        category: 'site',
        serviceId: `free-time-pack-${tier}-d${dayNumber}`,
        serviceTitle: isLastDay
          ? 'Temps libre, préparation des bagages & derniers souvenirs'
          : 'Temps libre & flânerie personnelle (aucune prestation imposée)',
        dataOrigin: 'public_directory',
        priceKnown: true,
        estimatedCostXof: 0,
        isFreeTimeBlock: true,
        notes: 'Plage libre incluse pour préserver votre rythme',
        hasPriceToVerify: false,
        phaseLabel: isLastDay ? 'Matinée de départ' : 'Respiration quotidienne',
        providerPriceXof: 0,
        amaroFeeXof: 0,
        payNowXof: 0,
        payOnSiteXof: 0,
        totalStepXof: 0,
        isBookable: false,
        nightsOrDurationUnits: 1,
      });
    }

    // 4. Dernier jour — Transfert retour / Départ (même transporteur principal)
    if (chosenTransport) {
      steps.push(
        makePackStep({
          dayIndex: days,
          date: endIso,
          startTime: '15:00',
          endTime: '17:00',
          durationMinutes: 120,
          phaseLabel: 'Transfert Départ',
          item: chosenTransport,
          units: 1,
          notes: `Transfert retour jusqu’au départ (${arrivalCityId}) — même transporteur principal`,
        })
      );
    }

    const totalEstimatedXof = steps.reduce((acc, s) => acc + s.totalStepXof, 0);
    const totalPayNowXof = steps.reduce((acc, s) => acc + s.payNowXof, 0);
    const totalPayOnSiteXof = steps.reduce((acc, s) => acc + s.payOnSiteXof, 0);
    const bookableStepsCount = steps.filter((s) => s.isBookable).length;
    const unconfirmedPriceStepsCount = steps.filter((s) => s.isBookable && !s.priceKnown).length;
    const cities = Array.from(new Set(steps.map((s) => s.cityId).filter(Boolean)));

    return {
      tier,
      tierLabel,
      tagline,
      recommended,
      daysCount: days,
      travelersCount: travelers,
      startDate: startIso,
      endDate: endIso,
      arrivalCityId,
      cities: cities.length > 0 ? cities : [arrivalCityId],
      targetBudgetXof,
      totalEstimatedXof,
      totalPayNowXof,
      totalPayOnSiteXof,
      budgetDeltaXof: targetBudgetXof - totalEstimatedXof,
      withinBudget: totalEstimatedXof <= targetBudgetXof * 1.05,
      bookableStepsCount,
      unconfirmedPriceStepsCount,
      steps,
    };
  };

  const packs: AssistantBudgetPack[] = [
    buildPack(
      'essential',
      'Pack 1 · Essentiel',
      'Le parcours complet arrivée-départ optimisé pour rester sous votre budget.',
      false
    ),
    buildPack(
      'balanced',
      'Pack 2 · Équilibre AMARO',
      'Le meilleur compromis confort, adresses vérifiées et découvertes quotidiennes.',
      true
    ),
    buildPack(
      'comfort',
      'Pack 3 · Confort & Immersion',
      'Hébergement premium, chauffeur dédié, tables gastronomiques et expériences culturelles.',
      false
    ),
  ];

  return {
    countryCode: targetCountryCode,
    targetBudgetInput: safeBudgetInput,
    inputCurrency,
    targetBudgetXof,
    daysCount: days,
    travelersCount: travelers,
    startDate: startIso,
    arrivalCityId,
    packs,
  };
}


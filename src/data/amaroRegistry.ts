import type {
  CatalogueItem,
  CountryDefinition,
  PhotoIndicatorType,
  ValidationMatrixRow,
} from '../types/amaro';
import { BENIN_ACCOMMODATIONS_DIRECTORY } from './beninAccommodations';
import {
  BENIN_SERVICES_DIRECTORY,
  BENIN_TOURIST_SITES_DIRECTORY,
} from './beninSitesAndServices';
import {
  COTE_DIVOIRE_COUNTRY_DEF,
  COTE_DIVOIRE_PUBLIC_DIRECTORY,
} from './coteDivoireRegistry';
import {
  EXTENDED_COUNTRIES_DEFS,
  EXTENDED_PUBLIC_DIRECTORY,
} from './extendedCountriesRegistry';
import {
  TOP_AFRICA_COUNTRIES_DEFS,
  TOP_AFRICA_PUBLIC_DIRECTORY,
} from './africaTopCountries';
import {
  TOP_EUROPE_COUNTRIES_DEFS,
  TOP_EUROPE_PUBLIC_DIRECTORY,
} from './europeTopCountries';
import {
  TOP_EUROPE_PART2_COUNTRIES_DEFS,
  TOP_EUROPE_PART2_PUBLIC_DIRECTORY,
} from './europeTopCountriesPart2';
import {
  TOP_ASIA_COUNTRIES_DEFS,
  TOP_ASIA_PUBLIC_DIRECTORY,
} from './asiaTopCountries';
import {
  TOP_ASIA_PART2_COUNTRIES_DEFS,
  TOP_ASIA_PART2_PUBLIC_DIRECTORY,
} from './asiaTopCountriesPart2';
import {
  TOP_AMERICAS_COUNTRIES_DEFS,
  TOP_AMERICAS_PUBLIC_DIRECTORY,
} from './americasTopCountries';
import {
  TOP_AMERICAS_PART2_COUNTRIES_DEFS,
  TOP_AMERICAS_PART2_PUBLIC_DIRECTORY,
} from './americasTopCountriesPart2';
import {
  enhanceLot1CountryDef,
  NIGERIA_COUNTRY_DEF,
} from './lot1ProtocolsAndCities';
import { LOT1_CATALOGUE_A } from './lot1CountriesCatalogueA';
import { LOT1_CATALOGUE_B } from './lot1CountriesCatalogueB';
import { enhanceLot2CountryDef } from './lot2ProtocolsAndCities';
import { LOT2_CATALOGUE_A } from './lot2CountriesCatalogueA';
import { LOT2_CATALOGUE_B } from './lot2CountriesCatalogueB';

import {
  EDITORIAL_IMAGES,
  resolveItemEditorialImage,
  shouldShowIllustrationBadge,
  type EditorialImageMeta,
} from './editorialMedia';

export type { EditorialImageMeta, PhotoIndicatorType };
export { EDITORIAL_IMAGES, resolveItemEditorialImage, shouldShowIllustrationBadge };

const RAW_COUNTRIES_REGISTRY: CountryDefinition[] = [
  {
    code: 'BJ',
    nameFr: 'Bénin',
    nameEn: 'Benin',
    currency: 'XOF',
    timezone: 'Africa/Porto-Novo (UTC+1)',
    languages: ['Français', 'Fon', 'Yoruba', 'Goun', 'Mina', 'Bariba', 'Ditammari', 'Dendi'],
    operationalStatus: 'operational',
    paymentMethods: [
      'MTN Mobile Money Bénin (paiement Mobile Money vérifié)',
      'Moov Money Bénin (paiement Mobile Money vérifié)',
      'Celtiis Cash (paiement Mobile Money vérifié)',
      'Virement bancaire / règlement encadré AMARO',
    ],
    localRulesFr: [
      'Devise officielle : Franc CFA (XOF — parité fixe garantie 1 EUR = 655,957 XOF).',
      'Respect impératif des lieux sacrés, couvents Vodun, palais royaux et villages lacustres : demandez toujours l’autorisation avant toute photographie.',
      'E-Visa touristique officiel disponible avant le départ sur le portail gouvernemental e-visa.bj ; carnet de vaccination fièvre jaune requis à l’arrivée.',
      'Règle Transport Amaro : un itinéraire peut mobiliser plusieurs véhicules d’un même prestataire, mais ne mélange pas plusieurs prestataires de transport distincts.',
    ],
    localRulesEn: [
      'Official currency: West African CFA Franc (XOF — fixed parity 1 EUR = 655.957 XOF).',
      'Strict respect for sacred Vodun sites, royal palaces, and stilt villages: always request permission before taking photos.',
      'Official tourist e-Visa available prior to travel via the Benin government portal (e-visa.bj); yellow fever certificate required.',
      'Amaro Transport Rule: an itinerary may use multiple vehicles from the same transport operator, without mixing distinct transport providers.',
    ],
    emergencyNumbers: [
      {
        serviceFr: 'Police Républicaine du Bénin (Secours national)',
        serviceEn: 'Benin Republican Police (National Emergency)',
        number: '117',
        sourceNote: 'Numéro court officiel national — Police Républicaine du Bénin',
      },
      {
        serviceFr: 'Groupement National des Sapeurs-Pompiers',
        serviceEn: 'National Fire & Rescue Brigade',
        number: '118',
        sourceNote: 'Numéro court officiel national — Secours incendie et accidents',
      },
      {
        serviceFr: 'Protection de l’Enfance / Assistance sociale',
        serviceEn: 'Child Protection & Social Emergency Line',
        number: '138',
        sourceNote: 'Numéro vert officiel national au Bénin',
      },
    ],
    cities: [
      {
        id: 'cotonou',
        name: 'Cotonou',
        region: 'Littoral',
        summaryFr:
          'Capitale économique vibrante : Monument Amazone, Boulevard de la Marina, plage de Fidjrossè, Haie Vive, Fondation Zinsou et marché Dantokpa.',
        summaryEn:
          'Vibrant economic capital: Amazon Monument, Marina Boulevard, Fidjrossè beach, Haie Vive dining, and Dantokpa market.',
        imageKey: 'cotonou_coast',
      },
      {
        id: 'ouidah',
        name: 'Ouidah',
        region: 'Atlantique',
        summaryFr:
          'Cité historique et spirituelle majeure : Route des Esclaves, Porte du Non-Retour, Temple des Pythons, Forêt sacrée de Kpassè et Villa Ajavon.',
        summaryEn:
          'Major historical and spiritual city: Slave Route, Door of No Return, Python Temple, Sacred Forest of Kpassè, and Villa Ajavon.',
        imageKey: 'ouidah_memorial',
      },
      {
        id: 'ganvie',
        name: 'Ganvié (Lac Nokoué)',
        region: 'Atlantique (So-Ava)',
        summaryFr:
          'Plus célèbre cité lacustre d’Afrique de l’Ouest bâtie sur pilotis au XVIIIe siècle par les Tofinu au milieu du lac Nokoué.',
        summaryEn:
          'West Africa’s iconic 18th-century stilt village built over Lake Nokoué by the Tofinu people.',
        imageKey: 'ganvie_stilt',
      },
      {
        id: 'porto-novo',
        name: 'Porto-Novo & Vallée de l’Ouémé',
        region: 'Ouémé',
        summaryFr:
          'Capitale des arts et de l’histoire : Grande Mosquée afro-brésilienne, Musée Honmè des rois de Hogbonou et Musée Da Silva.',
        summaryEn:
          'Capital of arts and heritage: Afro-Brazilian Great Mosque, Honmè Palace Museum, and Da Silva Museum.',
        imageKey: 'portonovo_heritage',
      },
      {
        id: 'abomey-calavi',
        name: 'Abomey-Calavi',
        region: 'Atlantique',
        summaryFr:
          'Porte d’accès lagunaire lac Nokoué et embarcadère principal des pirogues vers Ganvié.',
        summaryEn:
          'Lagoon gateway to Lake Nokoué and main boat launch to Ganvié stilt village.',
        imageKey: 'calavi_lagoon',
      },
      {
        id: 'abomey',
        name: 'Abomey',
        region: 'Zou',
        summaryFr:
          'Capitale historique du Royaume du Danxomè classée au patrimoine mondial de l’UNESCO : Palais royaux de Guézo et Glèlè.',
        summaryEn:
          'UNESCO World Heritage royal capital of Danxomè: King Guézo and King Glèlè royal earthen palaces.',
        imageKey: 'abomey_royal',
      },
      {
        id: 'bohicon',
        name: 'Bohicon & Agongointo',
        region: 'Zou',
        summaryFr:
          'Carrefour ferroviaire et routier du Sud-Bénin, réputé pour le Village Souterrain historique d’Agongointo-Zoungoudo.',
        summaryEn:
          'Southern trade hub known for the historic underground archaeological village of Agongointo-Zoungoudo.',
        imageKey: 'abomey_royal',
      },
      {
        id: 'grand-popo',
        name: 'Grand-Popo & Fleuve Mono',
        region: 'Mono',
        summaryFr:
          'Station balnéaire écotouristique paisible : Bouche du Roy où le fleuve Mono rencontre l’océan, mangroves et sanctuaires de tortues.',
        summaryEn:
          'Tranquil coastal haven: River Mono meeting the Atlantic at Bouche du Roy, mangroves, and sea turtle sanctuaries.',
        imageKey: 'grandpopo_coast',
      },
      {
        id: 'possotome',
        name: 'Possotomè & Lac Ahémé',
        region: 'Mono',
        summaryFr:
          'Écotourisme communautaire au bord du lac Ahémé : traditions des pêcheurs Pedah, sources thermales et artisanat.',
        summaryEn:
          'Community-based ecotourism along Lake Ahémé: Pedah fishing heritage, natural hot springs, and artisanal pottery.',
        imageKey: 'grandpopo_coast',
      },
      {
        id: 'dassa-zoume',
        name: 'Dassa-Zoumè',
        region: 'Collines',
        summaryFr:
          'Terre mythique des 41 collines granitiques sacrées et sanctuaire marial d’Arigbo, carrefour central entre le Nord et le Sud.',
        summaryEn:
          'Sacred heartland of the 41 granite inselbergs and Arigbo Marian shrine, connecting North and South.',
        imageKey: 'dassa_hills',
      },
      {
        id: 'savalou',
        name: 'Savalou',
        region: 'Collines',
        summaryFr:
          'Cité royale du pays Mahi, haut lieu de la fête traditionnelle de l’Igname (15 août) et du sanctuaire Vodun.',
        summaryEn:
          'Mahi royal kingdom renowned for the annual New Yam Festival on August 15 and ancient Vodun shrines.',
        imageKey: 'dassa_hills',
      },
      {
        id: 'allada',
        name: 'Allada',
        region: 'Atlantique',
        summaryFr:
          'Berceau historique de la dynastie d’Adjahuto et terre ancestrale du général Toussaint Louverture.',
        summaryEn:
          'Historic cradle of the Adjahuto royal dynasty and ancestral land of General Toussaint Louverture.',
        imageKey: 'abomey_royal',
      },
      {
        id: 'seme-krake',
        name: 'Sèmè-Podji & Cordon Littoral Est',
        region: 'Ouémé',
        summaryFr:
          'Cordon littoral oriental bordé de cocoteraies et d’hôtels balnéaires entre Cotonou et Porto-Novo.',
        summaryEn:
          'Eastern Atlantic beach corridor linking Cotonou and Porto-Novo.',
        imageKey: 'cotonou_coast',
      },
      {
        id: 'parakou',
        name: 'Parakou',
        region: 'Borgou (Nord-Bénin)',
        summaryFr:
          'Métropole culturelle et économique du Nord-Bénin, réputée pour ses maîtres tisserands, son Musée en plein air et son marché Arzéké.',
        summaryEn:
          'Northern Benin’s cultural and commercial metropolis, celebrated for handwoven cotton, open-air museum, and Arzéké market.',
        imageKey: 'parakou_heritage',
      },
      {
        id: 'nikki',
        name: 'Nikki',
        region: 'Borgou',
        summaryFr:
          'Capitale historique Baatonu et Wassangari, célèbre dans toute l’Afrique de l’Ouest pour la grande fête cavalière impériale de la Gani.',
        summaryEn:
          'Historic Baatonu imperial seat renowned across West Africa for the royal equestrian festival of Gani.',
        imageKey: 'parakou_heritage',
      },
      {
        id: 'natitingou',
        name: 'Natitingou & Kota',
        region: 'Atacora',
        summaryFr:
          'Porte des montagnes de l’Atacora, abritant le Musée régional et les rafraîchissantes Chutes de Kota.',
        summaryEn:
          'Mountain gateway of the Atacora range, featuring the Regional Museum and refreshing Kota Waterfalls.',
        imageKey: 'atacora_tata',
      },
      {
        id: 'boukoumbe',
        name: 'Boukoumbé (Pays Tata Somba)',
        region: 'Atacora',
        summaryFr:
          'Cœur de l’architecture vernaculaire Bètammaribè des Tata Somba à tourelles dans la vallée de Koussoucoingou.',
        summaryEn:
          'Heartland of Bètammaribè two-story earthen Tata Somba dwellings in Koussoucoingou valley.',
        imageKey: 'atacora_tata',
      },
      {
        id: 'tanguieta',
        name: 'Tanguiéta, Tanougou & Pendjari',
        region: 'Atacora',
        summaryFr:
          'Carrefour des Chutes de Tanougou et porte d’entrée du Parc National de la Pendjari (accès soumis aux consignes officielles).',
        summaryEn:
          'Crossroads to Tanougou Falls and gateway to UNESCO-listed Pendjari National Park (subject to official advisories).',
        imageKey: 'pendjari_wildlife',
      },
      {
        id: 'djougou',
        name: 'Djougou',
        region: 'Donga',
        summaryFr:
          'Grande cité commerçante Dendi et Yom reliant le Borgou aux montagnes de l’Atacora.',
        summaryEn:
          'Historic Dendi and Yom trading town linking Borgou and the Atacora mountains.',
        imageKey: 'parakou_heritage',
      },
      {
        id: 'kandi',
        name: 'Kandi & Banikoara',
        region: 'Alibori',
        summaryFr:
          'Bassin cotonnier du Grand Nord et porte historique du Parc National du W.',
        summaryEn:
          'Northern cotton heartland and historic gateway to W National Park.',
        imageKey: 'pendjari_wildlife',
      },
      {
        id: 'malanville',
        name: 'Malanville',
        region: 'Alibori (Vallée du Niger)',
        summaryFr:
          'Ville frontalière riveraine du fleuve Niger à l’extrême nord du Bénin.',
        summaryEn:
          'Northernmost riverside town along the Niger River.',
        imageKey: 'pendjari_wildlife',
      },
    ],
  },
  COTE_DIVOIRE_COUNTRY_DEF,
  NIGERIA_COUNTRY_DEF,
  ...EXTENDED_COUNTRIES_DEFS,
  ...TOP_AFRICA_COUNTRIES_DEFS,
  ...TOP_EUROPE_COUNTRIES_DEFS,
  ...TOP_EUROPE_PART2_COUNTRIES_DEFS,
  ...TOP_ASIA_COUNTRIES_DEFS,
  ...TOP_ASIA_PART2_COUNTRIES_DEFS,
  ...TOP_AMERICAS_COUNTRIES_DEFS,
  ...TOP_AMERICAS_PART2_COUNTRIES_DEFS,
];

export const COUNTRIES_REGISTRY: CountryDefinition[] = RAW_COUNTRIES_REGISTRY.map((country) =>
  enhanceLot2CountryDef(enhanceLot1CountryDef(country))
);

// Unified Real Public Directory of Benin (175 real documented entries: 110 Accommodations + 21 Heritage/Natural Sites + 44 Transports/Linguistic/Complementary Services [172 third-party establishments + 3 AMARO human assistance offers])
export const BENIN_PUBLIC_DIRECTORY: CatalogueItem[] = [
  ...BENIN_ACCOMMODATIONS_DIRECTORY,
  ...BENIN_TOURIST_SITES_DIRECTORY,
  ...BENIN_SERVICES_DIRECTORY,
];

export { COTE_DIVOIRE_PUBLIC_DIRECTORY } from './coteDivoireRegistry';
export { CI_CATALOGUE_FUSION_JOURNAL } from './coteDivoireFusionJournal';
export { EXTENDED_PUBLIC_DIRECTORY } from './extendedCountriesRegistry';
export { TOP_AFRICA_PUBLIC_DIRECTORY } from './africaTopCountries';
export { TOP_EUROPE_PUBLIC_DIRECTORY } from './europeTopCountries';
export { TOP_EUROPE_PART2_PUBLIC_DIRECTORY } from './europeTopCountriesPart2';
export { TOP_ASIA_PUBLIC_DIRECTORY } from './asiaTopCountries';
export { TOP_ASIA_PART2_PUBLIC_DIRECTORY } from './asiaTopCountriesPart2';
export { TOP_AMERICAS_PUBLIC_DIRECTORY } from './americasTopCountries';
export { TOP_AMERICAS_PART2_PUBLIC_DIRECTORY } from './americasTopCountriesPart2';
export { LOT1_CATALOGUE_A } from './lot1CountriesCatalogueA';
export { LOT1_CATALOGUE_B } from './lot1CountriesCatalogueB';
export { LOT2_CATALOGUE_A } from './lot2CountriesCatalogueA';
export { LOT2_CATALOGUE_B } from './lot2CountriesCatalogueB';

export const ALL_PUBLIC_DIRECTORIES: CatalogueItem[] = [
  ...BENIN_PUBLIC_DIRECTORY,
  ...COTE_DIVOIRE_PUBLIC_DIRECTORY,
  ...EXTENDED_PUBLIC_DIRECTORY,
  ...TOP_AFRICA_PUBLIC_DIRECTORY,
  ...TOP_EUROPE_PUBLIC_DIRECTORY,
  ...TOP_EUROPE_PART2_PUBLIC_DIRECTORY,
  ...TOP_ASIA_PUBLIC_DIRECTORY,
  ...TOP_ASIA_PART2_PUBLIC_DIRECTORY,
  ...TOP_AMERICAS_PUBLIC_DIRECTORY,
  ...TOP_AMERICAS_PART2_PUBLIC_DIRECTORY,
  ...LOT1_CATALOGUE_A,
  ...LOT1_CATALOGUE_B,
  ...LOT2_CATALOGUE_A,
  ...LOT2_CATALOGUE_B,
];

// Clearly marked Demonstration / Test entries (kept separate and never presented as real partners)
export const DEMO_REFERENCE_CATALOGUE: CatalogueItem[] = [
  {
    id: 'demo-cotonou-lodging-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Résidence Côtière Haie Vive',
    category: 'accommodation',
    countryCode: 'BJ',
    cityId: 'cotonou',
    address: 'Quartier Haie Vive, Cotonou (Fiche de démonstration technique)',
    description:
      'Exemple d’hébergement servant à tester le Dossier de Voyage, les règles anti-doublon d’hébergement et la machine à états des réservations.',
    priceAmount: 45000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 720,
    capacity: 2,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'cotonou_coast',
    imageLicense: EDITORIAL_IMAGES.cotonou_coast.license,
  },
  {
    id: 'demo-calavi-site-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Traversée Culturelle du Lac Nokoué',
    category: 'site',
    countryCode: 'BJ',
    cityId: 'abomey-calavi',
    address: 'Embarcadère d’Abomey-Calavi (Fiche de démonstration technique)',
    description:
      'Visite guidée permettant de tester la règle Journey Brain (maximum 2 visites par jour dans une même ville, 1 visite si changement de ville).',
    priceAmount: 18000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 180,
    capacity: 6,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'calavi_lagoon',
    imageLicense: EDITORIAL_IMAGES.calavi_lagoon.license,
  },
  {
    id: 'demo-cotonou-dining-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Table Gastronomique Saveurs du Golfe',
    category: 'restaurant',
    countryCode: 'BJ',
    cityId: 'cotonou',
    address: 'Zone Fidjrossè, Cotonou (Disponibilité soumise à confirmation prestataire)',
    description:
      'Dîner découverte béninois. Conformément aux règles Amaro, aucune table n’est affichée disponible sans confirmation explicite.',
    priceAmount: 15000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 120,
    capacity: 4,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'benin_dining',
    imageLicense: EDITORIAL_IMAGES.benin_dining.license,
  },
  {
    id: 'demo-parakou-craft-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Atelier Tissage Traditionnel du Borgou',
    category: 'shopping',
    countryCode: 'BJ',
    cityId: 'parakou',
    address: 'Quartier Artisanal, Parakou (Fiche de démonstration technique)',
    description:
      'Découverte des tisserands et achat d’étoles artisanales. Permet de tester la détection de changement de ville Cotonou ↔ Parakou.',
    priceAmount: 12000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 90,
    capacity: 8,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'parakou_heritage',
    imageLicense: EDITORIAL_IMAGES.parakou_heritage.license,
  },
  {
    id: 'demo-cotonou-transport-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Véhicule Climatisé avec Chauffeur Liaison Sud-Nord',
    category: 'transport',
    countryCode: 'BJ',
    cityId: 'cotonou',
    address: 'Départ Cotonou vers Abomey-Calavi ou Parakou',
    description:
      'Service de transfert sur demande permettant de tester l’unicité du prestataire de transport sur un itinéraire organisé.',
    priceAmount: 35000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 240,
    capacity: 4,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'cotonou_coast',
    imageLicense: EDITORIAL_IMAGES.cotonou_coast.license,
  },
  {
    id: 'demo-calavi-translation-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Interprète Culturel Français · Anglais · Fon',
    category: 'translation',
    countryCode: 'BJ',
    cityId: 'abomey-calavi',
    address: 'Intervention Cotonou & Abomey-Calavi sur rendez-vous',
    description:
      'Accompagnement linguistique et médiation culturelle sur demi-journée (donnée de test clairement identifiée).',
    priceAmount: 20000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 180,
    capacity: 5,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'parakou_heritage',
    imageLicense: EDITORIAL_IMAGES.parakou_heritage.license,
  },
  {
    id: 'demo-cotonou-wellness-1',
    providerId: 'demo-provider-bj',
    ownerId: 'manual_concierge',
    title: '[Démo Test] Espace Détente & Soins Karité Atlantique',
    category: 'wellness',
    countryCode: 'BJ',
    cityId: 'cotonou',
    address: 'Route des Pêches, Cotonou (Fiche de démonstration technique)',
    description:
      'Soin relaxant au beurre de karité du Nord-Bénin, réservable sur créneau horaire vérifié par Journey Brain.',
    priceAmount: 22000,
    priceKnown: true,
    currency: 'XOF',
    durationMinutes: 90,
    capacity: 2,
    dataOrigin: 'demo_test',
    status: 'published',
    imageKey: 'benin_dining',
    imageLicense: EDITORIAL_IMAGES.benin_dining.license,
  },
];

export const VALIDATION_MATRIX: ValidationMatrixRow[] = [
  {
    module: 'Infrastructure Cloud & Auth',
    feature: 'Authentification Google & Base Cloud Firestore dédiée',
    ui: 'Connectée',
    backend: 'Connecté (Firebase Admin SDK)',
    database: 'Provisionnée & Vérifiée',
    security: 'Règles Zero-Trust déployées (ESLint 0 erreur)',
    tests: 'Sonde getDocFromServer + tests JWT serveur',
    status: 'Validé',
    remainingIssues: 'Auth Email/Mot de passe optionnelle désactivée par défaut dans la console Firebase.',
  },
  {
    module: 'Explorer le Bénin & Catalogue National',
    feature: '110 hébergements réels, 17 sites documentés (14 points), transports, traducteurs & services',
    ui: 'Accès 100 % gratuit sans compte + comparateur d’hébergements',
    backend: ' Catalogue synchronisé côté serveur pour devis intègres',
    database: 'Répertoire public + surcharges /services administrables',
    security: 'Origine et statut de vérification affichés sans invention de prix',
    tests: 'Vérification TypeScript & tests catalogue serveur',
    status: 'Validé',
    remainingIssues: 'Confirmation progressive des tarifs « sur demande » auprès des hôtels non partenaires directs.',
  },
  {
    module: 'Dossier Permanent & Carnet Électronique',
    feature: 'Reprise automatique du voyage actif, checklist dynamique, souvenirs & export PDF',
    ui: 'Bouton intelligent Créer / Ouvrir / Suivre + vue imprimable PDF',
    backend: 'Synchronisé avec les étapes et réservations',
    database: 'Collections /journey_folders, /items & /journal',
    security: 'Master Gate propriétaire strict sur le carnet et les étapes',
    tests: 'Compilation et validation des règles Firestore',
    status: 'Validé',
    remainingIssues: 'Aucun blocage.',
  },
  {
    module: 'Amaro Journey Brain & Unicité Transport',
    feature: 'Détection chevauchements, plafonds visites (1/2) & unicité du prestataire de transport',
    ui: 'Alertes claires + suggestions d’alternatives même ville',
    backend: 'Routes /api/amaro/brain/validate & /api/amaro/reservations',
    database: 'Lecture atomique de l’agenda et des réservations',
    security: 'Contrôle serveur bloquant avant création de réservation',
    tests: 'Tests automatisés multi-véhicules même transporteur vs transporteurs distincts',
    status: 'Validé',
    remainingIssues: 'Calcul kilométrique routier fin à relier ultérieurement à Google Maps Platform.',
  },
  {
    module: 'Amaro Budget Guardian',
    feature: 'Suivi 6 états budgétaires, commissions configurables & devises (XOF/EUR/USD)',
    ui: 'Réalisée',
    backend: 'Routes /api/amaro/rates & /api/amaro/finance/quote',
    database: 'Synchronisée avec /reservations & /system_settings',
    security: 'Calculs financiers contrôlés côté serveur, prix immuables par le client',
    tests: 'Tests anti-falsification de prix côté navigateur réussis',
    status: 'Validé',
    remainingIssues: 'Aucun blocage.',
  },
  {
    module: 'Programme Affiliés — Amaro Partners',
    feature: 'Liens ?ref=, attribution multi-pages, anti-auto-parrainage & cycle commission 8 états',
    ui: 'Espace Amaro Partners dédié + gouvernance Admin',
    backend: 'Validation serveur à la réservation + anti-auto-parrainage',
    database: 'Collections /partners & /partner_referrals',
    security: 'Statut « payable » verrouillé par Admin après paiement client ET règlement prestataire',
    tests: 'Tests automatisés anti-auto-parrainage et non-paiement au clic',
    status: 'Validé',
    remainingIssues: 'Virements externes partenaires effectués manuellement en attendant API Mobile Money.',
  },
  {
    module: 'Vérification d’Identité Voyageur (Coffre Privé)',
    feature: 'CNI/Passeport/Séjour sur mobile, 9 statuts, rétention J+7, retrait du consentement & 0 OCR/biométrie',
    ui: 'Caméra mobile recto/verso + notice RGPD 6 points + visionneuse éphémère 120s',
    backend: 'Routes /api/amaro/identity/* (magic bytes + chiffrement AES-256-GCM)',
    database: '/identity_verifications + /private_vault + /access_logs immuables',
    security: 'Isolation stricte par réservation : 403 aux autres prestataires et 403 lecture image à l’Admin',
    tests: 'Tests anti-SVG/script, isolation inter-prestataires, non-accès image Admin et purge',
    status: 'Validé',
    remainingIssues: 'Définir AMARO_VAULT_KEY dédié en production pour persister la clé de chiffrement hors redémarrage.',
  },
  {
    module: 'Amaro Assistant (IA Conversationnelle)',
    feature: 'Dialogue humain libre (1 mot, fautes, dictée vocale), mémoire multi-tours & connexion aux 172 fiches réelles',
    ui: 'Cartes cliquables du vrai catalogue + actions progressives + 0 erreur technique exposée',
    backend: 'Route /api/amaro/assistant (Gemini 3.8 Flash + moteur résilient humain)',
    database: 'Catalogue réel Bénin + lecture contextuelle autorisée du dossier actif',
    security: 'Clé GEMINI_API_KEY conservée côté serveur + fallback humain poli sans fuite technique',
    tests: 'Tests salutations, suivi multi-tours (« Ouidah » -> « Un hôtel » -> « Combien ? ») & anti-fuite',
    status: 'Validé',
    remainingIssues: 'Fonctionne immédiatement en mode conversationnel local ; enrichi par Gemini dès que GEMINI_API_KEY est actif.',
  },
  {
    module: 'Paiements Mobile Money & Cartes',
    feature: 'Architecture modulaire de paiement (MTN MoMo, Moov, Celtiis, Cartes)',
    ui: 'Réalisée avec transparence des statuts',
    backend: 'Calcul serveur prêt, passerelle externe non simulée',
    database: 'Statuts paymentStatus persistés dans /reservations',
    security: 'Aucune donnée bancaire stockée dans Firestore',
    tests: 'Confirmation manuelle admin active en attendant passerelle marchande',
    status: 'À connecter',
    remainingIssues: 'Nécessite contrat marchand (ex: FedaPay / Kkiapay / Stripe) + clés secrètes webhook.',
  },
  {
    module: 'Sauvegarde GitHub & Spck Editor',
    feature: 'Sauvegarde atomique complète AMARO.VOYAGE réservée à l’Administrateur',
    ui: 'Réalisée dans Mon Compte > Sauvegarde GitHub',
    backend: 'Routes /api/github/* protégées par verifyIdToken + contrôle Admin',
    database: 'N/A (Git Data API distante)',
    security: '401/403 vérifiés, secrets exclus du commit',
    tests: 'Tests automatisés 401/403 et synchronisation vérifiée',
    status: 'Validé',
    remainingIssues: 'Exécuter une sauvegarde GitHub après validation finale.',
  },
  {
    module: 'Partenaires pilotes — Conventionnement & Stocks (A / B / C)',
    feature: 'CRM prospection 5 zones (16 statuts), kit 10 modèles éditables, stocks confirmés & activation A/B/C',
    ui: 'Espace Admin « Partenaires pilotes », suivi des transmissions & stocks visibles côté Explorer',
    backend: 'Résolution serveur Niveaux A/B/C, verrouillage atomique anti-surréservation & libération sur annulation',
    database: 'Collections /pilot_partners (Admin privé) & /pilot_stocks + extensions /services & /reservations',
    security: 'Notes internes et contacts commerciaux isolés (Admin seul), zéro contrat ou stock fictif pré-signé',
    tests: 'Tests automatisés Niveaux A/B/C, repli honnête Niveau B, anti-double-booking & libération stock',
    status: 'Validé',
    remainingIssues: 'Démarchage humain réel et signature physique/électronique des conventions au Bénin requis avant activation Niveau C.',
  },
];


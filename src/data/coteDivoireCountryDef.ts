import type { CountryDefinition } from '../types/amaro';

export const COTE_DIVOIRE_COUNTRY_DEF: CountryDefinition = {
  code: 'CI',
  nameFr: 'Côte d’Ivoire',
  nameEn: 'Ivory Coast',
  continent: 'Afrique',
  currency: 'XOF',
  timezone: 'Africa/Abidjan (UTC+0)',
  languages: ['Français', 'Dioula', 'Baoulé', 'Bété', 'Ébrié', 'Sénoufo', 'Agni'],
  operationalStatus: 'operational',
  paymentMethods: [
    'Wave Côte d’Ivoire (paiement Mobile Money vérifié)',
    'Orange Money CI (paiement Mobile Money vérifié)',
    'MTN Mobile Money CI (paiement Mobile Money vérifié)',
    'Moov Money CI (paiement Mobile Money vérifié)',
    'Virement bancaire / règlement encadré AMARO',
  ],
  protocols: {
    visaFr:
      'Exemption de visa pour les ressortissants CEDEAO (carte CEDEAO ou passeport). Pour les autres voyageurs : e-Visa biométrique officiel sur snedai.com ou visa consulaire avant le départ.',
    vaccinesHealthFr:
      'Carnet de vaccination fièvre jaune OBLIGATOIRE à l’arrivée (contrôlé à l’aéroport FHB d’Abidjan). Prévention antipaludique recommandée ; eau minérale capsulée privilégiée.',
    electricalPlugs: 'Prises Type C et Type E (220 V, 50 Hz — standard européen identique à la France)',
    tippingFr:
      'Non obligatoire mais apprécié : 5 à 10 % dans les restaurants avec service en salle, et pourboire libre pour guides ou chauffeurs.',
    seasonsFr:
      'Grande saison sèche de décembre à mars (harmattan au Nord) ; grande saison des pluies de mai à juillet ; petite saison sèche août-septembre sur la côte.',
    securityFr:
      'Vigilance urbaine normale (éviter les zones isolées la nuit, privilégier les taxis compteurs orange, VTC vérifiés ou chauffeurs conventionnés). Mer souvent agitée à Grand-Bassam et Assinie : baignade prudente.',
    dialingCode: '+225',
  },
  localRulesFr: [
    'Devise officielle : Franc CFA BCEAO (XOF — parité fixe 1 EUR = 655,957 XOF). Numérotation téléphonique ivoirienne à 10 chiffres.',
    'Respect strict des chefferies traditionnelles, bois sacrés et danses de masques (Zaouli, Boloye) : demander l’autorisation avant toute photographie.',
    'Règle Transport Amaro : un seul transport pour tout le séjour (incluant l’accueil et le retour aéroport, tarif journalier × jours du séjour).',
  ],
  localRulesEn: [
    'Official currency: West African CFA Franc (XOF — fixed parity 1 EUR = 655.957 XOF). Ivorian phone numbers use 10 digits.',
    'Seek elder or guide permission before photographing sacred forests, traditional chieftaincies, or mask dances.',
    'Amaro Transport Rule: one designated primary transport operator per multi-day stay.',
  ],
  emergencyNumbers: [
    {
      serviceFr: 'Police Secours Côte d’Ivoire',
      serviceEn: 'Ivory Coast Police Emergency',
      number: '170',
      sourceNote: 'Numéro officiel national — Police Nationale de Côte d’Ivoire',
    },
    {
      serviceFr: 'Groupement des Sapeurs-Pompiers Militaires (GSPM)',
      serviceEn: 'Military Fire & Rescue Brigade',
      number: '180',
      sourceNote: 'Numéro court officiel d’urgence incendie et secours en Côte d’Ivoire',
    },
    {
      serviceFr: 'SAMU Côte d’Ivoire (Urgences Médicales)',
      serviceEn: 'Ivory Coast Medical Emergency',
      number: '185',
      sourceNote: 'SAMU Côte d’Ivoire — numéro d’urgence médicale (à vérifier selon district)',
    },
  ],
  cities: [
    {
      id: 'abidjan',
      name: 'Abidjan (District Autonome)',
      region: 'Lagunes',
      summaryFr:
        'Métropole lagunaire majeure d’Afrique de l’Ouest : gratte-ciels du Plateau, résidences de Cocody, ambiance gastronomique de la Zone 4 Marcory et forêt primaire du Banco.',
      summaryEn:
        'West Africa’s premier coastal metropolis: Plateau business district, leafy Cocody, lively Zone 4 Marcory dining, and Banco primary rainforest.',
    },
    {
      id: 'grand-bassam',
      name: 'Grand-Bassam',
      region: 'Sud-Comoé',
      summaryFr:
        'Première capitale coloniale et cité historique classée au patrimoine mondial de l’UNESCO : Quartier France, Musée du Costume, artisanat et plages océanes.',
      summaryEn:
        'Historic first colonial capital and UNESCO World Heritage site: French Quarter architecture, National Costume Museum, and Atlantic beachfront.',
    },
    {
      id: 'assinie',
      name: 'Assinie-Mafia',
      region: 'Sud-Comoé',
      summaryFr:
        'Prestigieuse station balnéaire entre lagune Aby et océan Atlantique : écolodges sur pilotis, cocotiers, surf et traversées en pinasse vers la Passe.',
      summaryEn:
        'Prestigious coastal resort nestled between the Aby Lagoon and the Atlantic: stilt ecolodges, coconut groves, surf, and boat crossings.',
    },
    {
      id: 'yamoussoukro',
      name: 'Yamoussoukro',
      region: 'Bélier (District Autonome)',
      summaryFr:
        'Capitale politique et administrative de la Côte d’Ivoire : monumentale Basilique Notre-Dame de la Paix, lac aux caïmans sacrés et Fondation Félix Houphouët-Boigny.',
      summaryEn:
        'Political capital of Ivory Coast: monumental Basilica of Our Lady of Peace, sacred caiman lake, and Félix Houphouët-Boigny Peace Foundation.',
    },
    {
      id: 'bouake',
      name: 'Bouaké',
      region: 'Gbêkê',
      summaryFr:
        'Deuxième agglomération ivoirienne et grand carrefour commercial du Centre : traditions Baoulé, poterie de Tanou Sakassou et carrefour ferroviaire historique.',
      summaryEn:
        'Second-largest city and Central trading crossroad: Baoulé heritage, Tanou Sakassou pottery, and historic railway terminus.',
    },
    {
      id: 'san-pedro',
      name: 'San-Pédro',
      region: 'Bas-Sassandra',
      summaryFr:
        'Premier port exportateur mondial de fèves de cacao et rivage atlantique sauvage : plages de Balmer, baie de Monogaga et départ pour le Parc National de Taï.',
      summaryEn:
        'World’s leading cocoa export harbor and scenic Atlantic coast: Balmer beach, Monogaga Bay, and gateway to Taï National Park.',
    },
    {
      id: 'grand-bereby',
      name: 'Grand-Béréby',
      region: 'Bas-Sassandra',
      summaryFr:
        'Joyau secret du littoral ouest-ivoirien : Baie des Sirènes, piscines naturelles creusées dans la roche à Tabaoulé et sanctuaire de ponte des tortues marines.',
      summaryEn:
        'Untouched coastal gem: Bay of Mermaids, natural sea rock pools in Tabaoulé, and marine turtle conservation sanctuaries.',
    },
    {
      id: 'sassandra',
      name: 'Sassandra',
      region: 'Gbôklé',
      summaryFr:
        'Cité historique bâtie à l’embouchure spectaculaire du fleuve Sassandra : falaises côtières, plages de Poli-Plage et vestiges de comptoirs maritimes.',
      summaryEn:
        'Historic town poised at the scenic estuary of the Sassandra River: coastal cliffs, Poli Beach, and vintage maritime trading outposts.',
    },
    {
      id: 'man',
      name: 'Man (Région des 18 Montagnes)',
      region: 'Tonkpi',
      summaryFr:
        'Cité montagnarde spectaculaire de l’Ouest ivoirien : Mont Tonkoui, Dent de Man, cascades naturelles, singes sacrés de Gbêpleu et ponts de liane ancestraux de Lieupleu.',
      summaryEn:
        'Highland paradise of the 18 Mountains: Mount Tonkoui, Man Tooth peak, waterfalls, sacred monkeys of Gbêpleu, and traditional vine bridges in Lieupleu.',
    },
    {
      id: 'korhogo',
      name: 'Korhogo',
      region: 'Poro (Grand Nord)',
      summaryFr:
        'Capitale culturelle du peuple Sénoufo et terre du Poro : Mont Korhogo, toiles peintes de Fakaha, forgerons et sculpteurs sur bois de Koni, danses du Boloye.',
      summaryEn:
        'Heartland of Sénoufo culture and Poro initiation: Mount Korhogo, hand-painted mudcloth in Fakaha, Koni woodcarvers, and sacred Boloye dances.',
    },
  ],
};

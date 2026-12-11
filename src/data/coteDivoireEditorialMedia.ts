import type { ServiceCategory } from '../types/amaro';

import abidjanSkylineImg from '../assets/images/ci_home_abidjan_skyline_1795219300524.jpg';
import coastBassamImg from '../assets/images/ci_home_coast_bassam_1795219303850.jpg';
import cultureTraditionsImg from '../assets/images/ci_home_culture_traditions_1795219301393.jpg';
import yamoussoukroNorthImg from '../assets/images/ci_home_yamoussoukro_north_1795219301819.jpg';
import assinieLagoonImg from '../assets/images/ci_assinie_lagoon_resort_1795564770239.jpg';
import manWaterfallsImg from '../assets/images/ci_man_mountains_waterfall_1795564770574.jpg';
import gastronomyMaquisImg from '../assets/images/ci_gastronomy_maquis_feast_1795564771670.jpg';
import sanPedroCoveImg from '../assets/images/ci_sanpedro_coastal_cove_1795564771866.jpg';
import korhogoCraftsImg from '../assets/images/ci_korhogo_senoufo_crafts_1796990670133.jpg';
import sassandraEstuaryImg from '../assets/images/ci_sassandra_estuary_coast_1796990669872.jpg';
import bouakeCraftImg from '../assets/images/ci_bouake_central_craft_1796990670474.jpg';

export interface CiEditorialSlide {
  id: string;
  cityId: string;
  category?: ServiceCategory;
  src: string;
  alt: string;
  regionLabel: string;
  title: string;
  subtitle: string;
}

export const CI_HERO_CAROUSEL_SLIDES: CiEditorialSlide[] = [
  {
    id: 'abidjan-plateau',
    cityId: 'abidjan',
    src: abidjanSkylineImg,
    alt: 'Abidjan — Le Plateau et la lagune Ébrié au coucher du soleil',
    regionLabel: 'District Autonome · Lagunes',
    title: 'Abidjan, perle des lagunes',
    subtitle: 'Skyline du Plateau, forêt du Banco et convivialité de la Zone 4',
  },
  {
    id: 'assinie-lagoon',
    cityId: 'assinie',
    src: assinieLagoonImg,
    alt: 'Assinie-Mafia — Lagune Aby, ponton en bois et océan Atlantique au crépuscule',
    regionLabel: 'Sud-Comoé · Littoral Est',
    title: 'Assinie-Mafia, entre lagune et océan',
    subtitle: 'Écolodges paisibles sur la lagune Aby et plages dorées bordées de cocotiers',
  },
  {
    id: 'man-montagnes',
    cityId: 'man',
    src: manWaterfallsImg,
    alt: 'Man — Montagnes du Tonkpi, cascades tropicales et pont de lianes traditionnel',
    regionLabel: 'Tonkpi · 18 Montagnes',
    title: 'Man et les cimes verdoyantes de l’Ouest',
    subtitle: 'Cascades naturelles, Mont Tonkoui et ponts de lianes ancestraux',
  },
  {
    id: 'grand-bassam-unesco',
    cityId: 'grand-bassam',
    src: coastBassamImg,
    alt: 'Grand-Bassam — Littoral atlantique, cocotiers et cité historique classée UNESCO',
    regionLabel: 'Sud-Comoé · Patrimoine UNESCO',
    title: 'Grand-Bassam, mémoire et rivages',
    subtitle: 'Architecture historique du Quartier France et fête royale de l’Abissa',
  },
  {
    id: 'gastronomie-maquis',
    cityId: 'abidjan',
    category: 'restaurant',
    src: gastronomyMaquisImg,
    alt: 'Cuisine ivoirienne : poisson capitaine braisé, alloco doré, attiéké et kédjenou',
    regionLabel: 'Gastronomie · Terroirs & Maquis',
    title: 'Saveurs authentiques des maquis ivoiriens',
    subtitle: 'Attiéké frais, poisson braisé, alloco caramélisé et kédjenou mijoté',
  },
  {
    id: 'san-pedro-bereby',
    cityId: 'grand-bereby',
    src: sanPedroCoveImg,
    alt: 'Grand-Béréby et San-Pédro — Criques atlantiques sauvages et rochers granitiques',
    regionLabel: 'Bas-Sassandra · Côte Sauvage',
    title: 'Grand-Béréby & San-Pédro',
    subtitle: 'Baie des Sirènes, falaises côtières et sanctuaires marins préservés',
  },
  {
    id: 'korhogo-poro',
    cityId: 'korhogo',
    src: korhogoCraftsImg,
    alt: 'Korhogo — Toiles peintes de Fakaha et artisanat ancestral sénoufo',
    regionLabel: 'Poro · Grand Nord',
    title: 'Korhogo et les arts sénoufo du Poro',
    subtitle: 'Toiles peintes de Fakaha, villages de tisserands et danses du Boloye',
  },
  {
    id: 'sassandra-estuary',
    cityId: 'sassandra',
    src: sassandraEstuaryImg,
    alt: 'Sassandra — Embouchure du fleuve Sassandra, falaises verdoyantes et phare historique',
    regionLabel: 'Gbôklé · Côte Historique',
    title: 'Sassandra, là où le fleuve embrasse l’océan',
    subtitle: 'Phare côtier, criques dorées et mémoire maritime de Côte d’Ivoire',
  },
];

export const CI_CITY_EDITORIAL_MEDIA: Record<
  string,
  { src: string; alt: string; regionTag: string; group: 'littoral' | 'centre_ouest' | 'nord' }
> = {
  abidjan: {
    src: abidjanSkylineImg,
    alt: 'Abidjan — Le Plateau et la lagune Ébrié',
    regionTag: 'Lagunes',
    group: 'littoral',
  },
  'grand-bassam': {
    src: coastBassamImg,
    alt: 'Grand-Bassam — Quartier France UNESCO et littoral atlantique',
    regionTag: 'Sud-Comoé · UNESCO',
    group: 'littoral',
  },
  assinie: {
    src: assinieLagoonImg,
    alt: 'Assinie-Mafia — Lagune Aby et presqu’île océane',
    regionTag: 'Sud-Comoé',
    group: 'littoral',
  },
  yamoussoukro: {
    src: yamoussoukroNorthImg,
    alt: 'Yamoussoukro — Basilique Notre-Dame de la Paix et perspectives monumentales',
    regionTag: 'Bélier · Capitale politique',
    group: 'centre_ouest',
  },
  bouake: {
    src: bouakeCraftImg,
    alt: 'Bouaké — Tissage royal baoulé et carrefour artisanal du Centre',
    regionTag: 'Gbêkê · Pays Baoulé',
    group: 'centre_ouest',
  },
  'san-pedro': {
    src: sanPedroCoveImg,
    alt: 'San-Pédro — Baies atlantiques et port du cacao',
    regionTag: 'Bas-Sassandra',
    group: 'littoral',
  },
  'grand-bereby': {
    src: sanPedroCoveImg,
    alt: 'Grand-Béréby — Baie des Sirènes et piscines naturelles',
    regionTag: 'Bas-Sassandra',
    group: 'littoral',
  },
  sassandra: {
    src: sassandraEstuaryImg,
    alt: 'Sassandra — Estuaire du fleuve Sassandra, phare et falaises côtières',
    regionTag: 'Gbôklé',
    group: 'littoral',
  },
  man: {
    src: manWaterfallsImg,
    alt: 'Man — Montagnes du Tonkpi, cascades et ponts de lianes',
    regionTag: 'Tonkpi · 18 Montagnes',
    group: 'centre_ouest',
  },
  korhogo: {
    src: korhogoCraftsImg,
    alt: 'Korhogo — Toiles peintes de Fakaha et artisanat sénoufo',
    regionTag: 'Poro · Grand Nord',
    group: 'nord',
  },
};

export interface CiCultureChapter {
  id: string;
  kicker: string;
  title: string;
  summary: string;
  highlights: string[];
  src: string;
  alt: string;
  ctaLabel: string;
  targetCategory?: ServiceCategory;
  targetCityId?: string;
}

export const CI_CULTURE_CAROUSEL_CHAPTERS: CiCultureChapter[] = [
  {
    id: 'gastronomy',
    kicker: 'Gastronomie & Convivialité',
    title: 'Tables de terroir et art des maquis',
    summary:
      'La cuisine ivoirienne célèbre la fraîcheur côtière et les produits de la terre : attiéké de manioc fermenté accompagné de capitaine braisé ou de garba, alloco doré, kédjenou mijoté à l’étouffée en canari, placali et sauce graine, servis avec du jus de bissap ou de gingembre frais.',
    highlights: ['Attiéké & poisson braisé', 'Kédjenou en canari', 'Alloco & sauce graine'],
    src: gastronomyMaquisImg,
    alt: 'Table de maquis ivoirien : poisson braisé, alloco, attiéké et kédjenou',
    ctaLabel: 'Explorer les restaurants',
    targetCategory: 'restaurant',
  },
  {
    id: 'crafts',
    kicker: 'Savoir-Faire & Artisanat',
    title: 'Tissage kita, toiles de Fakaha et sculptures',
    summary:
      'Chaque territoire transmet un geste précieux : tissage royal du pagne kita et baoulé, toiles peintes aux pigments naturels à Fakaha près de Korhogo, poteries de Tanou Sakassou et travail du bois et du fer forgé à Koni.',
    highlights: ['Toiles de Korhogo', 'Pagnes tissés baoulé', 'Poterie de Sakassou'],
    src: cultureTraditionsImg,
    alt: 'Artisanat traditionnel de Côte d’Ivoire : tissages, toiles peintes et poterie',
    ctaLabel: 'Découvrir Korhogo & le Nord',
    targetCityId: 'korhogo',
  },
  {
    id: 'rituals',
    kicker: 'Fêtes Royales & Arts Rituels',
    title: 'Abissa, Zaouli et cérémonies du Poro',
    summary:
      'De la fête annuelle de l’Abissa chez les N’Zima à Grand-Bassam au Popo Carnaval de Bonoua, en passant par le masque Zaouli du pays gouro (inscrit à l’UNESCO) et les danses initiatiques Boloye du Nord sénoufo, la culture rythme l’année.',
    highlights: ['Abissa de Grand-Bassam', 'Masque Zaouli (UNESCO)', 'Danses Boloye sénoufo'],
    src: manWaterfallsImg,
    alt: 'Paysages sacrés de l’Ouest et patrimoine vivant de Côte d’Ivoire',
    ctaLabel: 'Explorer les sites culturels',
    targetCategory: 'site',
  },
  {
    id: 'heritage',
    kicker: 'Architecture & Mémoire',
    title: 'De la Basilique de Yamoussoukro au Quartier France',
    summary:
      'Des avenues monumentales de Yamoussoukro à la cité historique de Grand-Bassam classée au patrimoine mondial de l’UNESCO, en passant par le plateau moderne d’Abidjan, la Côte d’Ivoire conjugue mémoire et élan contemporain.',
    highlights: ['Basilique Notre-Dame de la Paix', 'Quartier France UNESCO', 'Plateau d’Abidjan'],
    src: yamoussoukroNorthImg,
    alt: 'Patrimoine monumental de Yamoussoukro en Côte d’Ivoire',
    ctaLabel: 'Voir Yamoussoukro',
    targetCityId: 'yamoussoukro',
  },
];

export function resolveCiHeroSlideForFilter(
  cityId?: string,
  category?: ServiceCategory | 'all'
): CiEditorialSlide {
  if (category === 'restaurant') {
    const food = CI_HERO_CAROUSEL_SLIDES.find((s) => s.id === 'gastronomie-maquis');
    if (food) return food;
  }
  if (cityId && cityId !== 'all') {
    const exactSlide = CI_HERO_CAROUSEL_SLIDES.find((s) => s.cityId === cityId);
    if (exactSlide) return exactSlide;
    const cityMedia = CI_CITY_EDITORIAL_MEDIA[cityId];
    if (cityMedia) {
      return {
        id: `city-${cityId}`,
        cityId,
        src: cityMedia.src,
        alt: cityMedia.alt,
        regionLabel: cityMedia.regionTag,
        title: cityMedia.alt.split('—')[0].trim(),
        subtitle: cityMedia.alt,
      };
    }
  }
  return CI_HERO_CAROUSEL_SLIDES[0];
}

import type { CatalogueItem, PhotoIndicatorType } from '../types/amaro';

const cotonouCoastImg = new URL('../assets/images/benin_cotonou_coastline_1793469936805.jpg', import.meta.url).href;
const calaviLagoonImg = new URL('../assets/images/benin_calavi_lagoon_1793469937987.jpg', import.meta.url).href;
const parakouHeritageImg = new URL('../assets/images/benin_parakou_heritage_1793470068682.jpg', import.meta.url).href;
const beninDiningImg = new URL('../assets/images/benin_hospitality_dining_1793470068680.jpg', import.meta.url).href;
const ouidahMemorialImg = new URL('../assets/images/ouidah_memorial_coast_1793486768331.jpg', import.meta.url).href;
const ganvieStiltImg = new URL('../assets/images/ganvie_stilt_village_1793486769287.jpg', import.meta.url).href;
const abomeyRoyalImg = new URL('../assets/images/abomey_royal_earth_1793486770531.jpg', import.meta.url).href;
const pendjariWildlifeImg = new URL('../assets/images/pendjari_savanna_wildlife_1793486771402.jpg', import.meta.url).href;
const atacoraTataImg = new URL('../assets/images/atacora_kota_tata_1793486772783.jpg', import.meta.url).href;
const portonovoHeritageImg = new URL('../assets/images/portonovo_afrobrazilian_1793486774149.jpg', import.meta.url).href;
const grandpopoCoastImg = new URL('../assets/images/grandpopo_bouche_roy_1793486970721.jpg', import.meta.url).href;
const dassaHillsImg = new URL('../assets/images/dassa_hills_ketou_1793486988427.jpg', import.meta.url).href;

// Prestigious tourism & hospitality assets inspired by Benin Tourism catalogs & operators
const sofitelLuxuryImg = new URL('../assets/images/sofitel_cotonou_luxury_1793965049316.jpg', import.meta.url).href;
const casadelpapaBeachImg = new URL('../assets/images/casadelpapa_ouidah_beach_1793965068661.jpg', import.meta.url).href;
const monumentAmazoneImg = new URL('../assets/images/monument_amazone_cotonou_1793965082199.jpg', import.meta.url).href;
const porteNonRetourImg = new URL('../assets/images/porte_non_retour_ouidah_1793965096525.jpg', import.meta.url).href;
const beninGastronomieRepasImg = new URL('../assets/images/benin_gastronomie_repas_1793965110171.jpg', import.meta.url).href;
const transportSuvImg = new URL('../assets/images/transport_tourisme_suv_1793965125122.jpg', import.meta.url).href;
const hotelChambreEleganteImg = new URL('../assets/images/hotel_chambre_elegante_1793965140141.jpg', import.meta.url).href;
const aubergeCharmeBeninImg = new URL('../assets/images/auberge_charme_benin_1793965155024.jpg', import.meta.url).href;
const pendjariSafariFauneImg = new URL('../assets/images/pendjari_safari_faune_1793965173823.jpg', import.meta.url).href;
const guideCultureBeninImg = new URL('../assets/images/guide_culture_benin_1793965188977.jpg', import.meta.url).href;
const pirogueLacNokoueImg = new URL('../assets/images/pirogue_lac_nokoue_1793965204380.jpg', import.meta.url).href;

// Ensure unused legacy references stay treeshakable cleanly if retained by reference
void ouidahMemorialImg;
void grandpopoCoastImg;
void pendjariWildlifeImg;
void beninDiningImg;

export type { PhotoIndicatorType };

export interface EditorialImageMeta {
  src: string;
  alt: string;
  license: string;
  key: string;
  indicator: PhotoIndicatorType;
  sourceNote?: string;
  author?: string;
}

export function shouldShowIllustrationBadge(indicator?: PhotoIndicatorType): boolean {
  return indicator === 'illustration' || indicator === 'a_verifier';
}

export const EDITORIAL_IMAGES: Record<string, EditorialImageMeta> = {
  cotonou_coast: {
    key: 'cotonou_coast',
    src: cotonouCoastImg,
    alt: 'Boulevard de la Marina et littoral atlantique de Cotonou',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  sofitel_cotonou_luxury: {
    key: 'sofitel_cotonou_luxury',
    src: sofitelLuxuryImg,
    alt: 'Hôtellerie de luxe et piscine ouverte sur l’océan à Cotonou Marina',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  casadelpapa_ouidah_beach: {
    key: 'casadelpapa_ouidah_beach',
    src: casadelpapaBeachImg,
    alt: 'Resort balnéaire éco-responsable entre lagune et océan à Ouidah et Grand-Popo',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  hotel_chambre_elegante: {
    key: 'hotel_chambre_elegante',
    src: hotelChambreEleganteImg,
    alt: 'Chambre et suite hôtelière contemporaine avec terrasse vue mer au Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  auberge_charme_benin: {
    key: 'auberge_charme_benin',
    src: aubergeCharmeBeninImg,
    alt: 'Auberge de charme avec patio fleuri et piscine privée au cœur du Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  monument_amazone_cotonou: {
    key: 'monument_amazone_cotonou',
    src: monumentAmazoneImg,
    alt: 'Statue monumentale de l’Amazone du Dahomey sur le Boulevard de la Marina à Cotonou',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  porte_non_retour_ouidah: {
    key: 'porte_non_retour_ouidah',
    src: porteNonRetourImg,
    alt: 'Monument historique de la Porte du Non-Retour sur la plage océane de Ouidah',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  benin_gastronomie_repas: {
    key: 'benin_gastronomie_repas',
    src: beninGastronomieRepasImg,
    alt: 'Gastronomie traditionnelle béninoise : igname pilée, poisson braisé et alloco',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  transport_tourisme_suv: {
    key: 'transport_tourisme_suv',
    src: transportSuvImg,
    alt: 'Véhicule 4x4 tout-terrain moderne climatisé pour circuits touristiques et safaris',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  guide_culture_benin: {
    key: 'guide_culture_benin',
    src: guideCultureBeninImg,
    alt: 'Guide touristique local certifié partageant l’histoire patrimoniale du Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  pirogue_lac_nokoue: {
    key: 'pirogue_lac_nokoue',
    src: pirogueLacNokoueImg,
    alt: 'Traversée en barque motorisée sécurisée sur les eaux calmes du lac Nokoué',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  calavi_lagoon: {
    key: 'calavi_lagoon',
    src: calaviLagoonImg,
    alt: 'Berge verdoyante et embarcadère du lac Nokoué à Abomey-Calavi au Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  ganvie_stilt: {
    key: 'ganvie_stilt',
    src: ganvieStiltImg,
    alt: 'Habitations sur pilotis et pirogues de la cité lacustre de Ganvié sur le lac Nokoué',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  ouidah_memorial: {
    key: 'ouidah_memorial',
    src: porteNonRetourImg,
    alt: 'Côte atlantique de Ouidah et perspective mémorielle de la Route des Esclaves',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  portonovo_heritage: {
    key: 'portonovo_heritage',
    src: portonovoHeritageImg,
    alt: 'Architecture patrimoniale afro-brésilienne colorée de Porto-Novo au Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  grandpopo_coast: {
    key: 'grandpopo_coast',
    src: casadelpapaBeachImg,
    alt: 'Embouchure lagunaire de la Bouche du Roy entre fleuve Mono, cocotiers et océan à Grand-Popo',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  abomey_royal: {
    key: 'abomey_royal',
    src: abomeyRoyalImg,
    alt: 'Architecture royale en terre rouge et bas-reliefs traditionnels du plateau d’Abomey',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  dassa_hills: {
    key: 'dassa_hills',
    src: dassaHillsImg,
    alt: 'Inselbergs et collines granitiques verdoyantes de Dassa-Zoumè au centre du Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  parakou_heritage: {
    key: 'parakou_heritage',
    src: parakouHeritageImg,
    alt: 'Artisanat textile du coton tissé et culture du Borgou à Parakou et Nikki',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  atacora_tata: {
    key: 'atacora_tata',
    src: atacoraTataImg,
    alt: 'Paysage montagneux de l’Atacora, cascades et architecture vernaculaire Tata Somba',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  pendjari_wildlife: {
    key: 'pendjari_wildlife',
    src: pendjariSafariFauneImg,
    alt: 'Éléphants et savane dorée au lever du jour dans le Parc National de la Pendjari',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  pendjari_safari: {
    key: 'pendjari_safari',
    src: pendjariSafariFauneImg,
    alt: 'Éléphants et faune sauvage dans le Parc National de la Pendjari au Bénin',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
  benin_dining: {
    key: 'benin_dining',
    src: beninGastronomieRepasImg,
    alt: 'Gastronomie béninoise contemporaine et table d’hospitalité ouest-africaine',
    license: 'Inconnu',
    indicator: 'illustration',
    sourceNote: 'Inconnu',
    author: 'Inconnu',
  },
};

/**
 * Résolveur d’images intelligent pour toutes les fiches d'AMARO.VOYAGE
 * Isolé des catalogues multi-pays pour éviter d'alourdir le bundle client initial.
 */
export function resolveItemEditorialImage(
  item: Partial<CatalogueItem> | null | undefined
): EditorialImageMeta {
  if (item?.customPhotoUrl && item.customPhotoUrl.trim().length > 0) {
    return {
      key: 'custom_photo',
      src: item.customPhotoUrl.trim(),
      alt: item.title || 'Photographie certifiée',
      license: item.photoUsageRights || 'Inconnu',
      sourceNote: item.photoSource || 'Fourni par l’établissement',
      author: 'Inconnu',
      indicator: item.photoIndicator || 'propre_etablissement',
    };
  }

  const baseResolved = resolveItemEditorialImageBase(item);
  if (baseResolved.indicator === 'photo_a_ajouter' || !baseResolved.src) {
    return baseResolved;
  }
  if (item?.photoIndicator) {
    return { ...baseResolved, indicator: item.photoIndicator };
  }
  return baseResolved;
}

function resolveItemEditorialImageBase(
  item: Partial<CatalogueItem> | null | undefined
): EditorialImageMeta {
  // RÈGLE STRICTE DE NON-CONTAMINATION : Pour tout pays hors Bénin,
  // ne JAMAIS réutiliser les 13 photos béninoises.
  // Si aucune photo certifiée n'est fournie, renvoyer un statut propre "photo_a_ajouter".
  if (item?.countryCode && item.countryCode !== 'BJ') {
    return {
      key: 'photo_a_ajouter',
      src: '',
      alt: item.title
        ? `${item.title} — Il n’y a pas de photo sur le site du prestataire`
        : 'Il n’y a pas de photo sur le site du prestataire',
      license: item.imageLicense || 'Non disponible',
      sourceNote:
        item.imageSourceNote ||
        'Il n’y a pas de photo sur le site du prestataire',
      author: 'AMARO',
      indicator: 'photo_a_ajouter',
    };
  }

  const cat = item?.category;
  const title = (item?.title || '').toLowerCase();
  const city = (item?.cityId || '').toLowerCase();

  // 1. Catégorie Restaurants & Gastronomie
  if (cat === 'restaurant' || title.includes('restaurant') || title.includes('maquis') || title.includes('saveur')) {
    return EDITORIAL_IMAGES.benin_gastronomie_repas;
  }

  // 2. Catégorie Transport & Mobilité
  if (cat === 'transport' || title.includes('location') || title.includes('véhicule') || title.includes('chauffeur') || title.includes('transfert')) {
    if (title.includes('pirogue') || title.includes('barque') || title.includes('bateau') || title.includes('lac') || title.includes('lagune') || city === 'ganvie') {
      return EDITORIAL_IMAGES.pirogue_lac_nokoue;
    }
    return EDITORIAL_IMAGES.transport_tourisme_suv;
  }

  // 3. Catégorie Guides, Médiation & Traductions
  if (cat === 'translation' || title.includes('guide') || title.includes('interprète') || title.includes('accompagnateur') || title.includes('visite guidée')) {
    return EDITORIAL_IMAGES.guide_culture_benin;
  }

  // 4. Catégorie Sites & Patrimoine
  if (cat === 'site' || title.includes('musée') || title.includes('palais') || title.includes('temple') || title.includes('porte') || title.includes('chute') || title.includes('parc')) {
    if (city === 'ouidah' || title.includes('non-retour') || title.includes('python') || title.includes('esclave') || title.includes('kpassè')) {
      return EDITORIAL_IMAGES.porte_non_retour_ouidah;
    }
    if (city === 'cotonou' || title.includes('amazone') || title.includes('marina') || title.includes('étoile rouge')) {
      return EDITORIAL_IMAGES.monument_amazone_cotonou;
    }
    if (city === 'abomey' || city === 'bohicon' || title.includes('abomey') || title.includes('agongointo') || title.includes('béhanzin')) {
      return EDITORIAL_IMAGES.abomey_royal;
    }
    if (city === 'ganvie' || title.includes('ganvié') || title.includes('nokoué')) {
      return EDITORIAL_IMAGES.pirogue_lac_nokoue;
    }
    if (city === 'portonovo' || title.includes('porto-novo') || title.includes('mosquée') || title.includes('honmè')) {
      return EDITORIAL_IMAGES.portonovo_heritage;
    }
    if (city === 'pendjari' || title.includes('pendjari') || title.includes('safari') || title.includes('parc national')) {
      return EDITORIAL_IMAGES.pendjari_safari_faune;
    }
    if (city === 'natitingou' || city === 'boukoumbe' || title.includes('tata') || title.includes('somba') || title.includes('kota') || title.includes('tanougou')) {
      return EDITORIAL_IMAGES.atacora_tata;
    }
    if (city === 'grandpopo' || city === 'come' || title.includes('bouche du roy') || title.includes('mono')) {
      return EDITORIAL_IMAGES.casadelpapa_ouidah_beach;
    }
    if (city === 'dassa' || city === 'savalou' || title.includes('collines') || title.includes('arigbo')) {
      return EDITORIAL_IMAGES.dassa_hills;
    }
    if (city === 'parakou' || city === 'nikki' || title.includes('nikki') || title.includes('gaani')) {
      return EDITORIAL_IMAGES.parakou_heritage;
    }
    return EDITORIAL_IMAGES.monument_amazone_cotonou;
  }

  // 5. Catégorie Hébergements & Hôtels
  if (cat === 'accommodation') {
    if (
      title.includes('sofitel') ||
      title.includes('novotel') ||
      title.includes('golden tulip') ||
      title.includes('royal') ||
      title.includes('azalai') ||
      title.includes('5 étoiles') ||
      item?.standing === 'luxe'
    ) {
      return EDITORIAL_IMAGES.sofitel_cotonou_luxury;
    }
    if (
      title.includes('suite') ||
      title.includes('diplomate') ||
      title.includes('affaires') ||
      title.includes('business') ||
      title.includes('exécutif') ||
      item?.standing === 'haut_de_gamme'
    ) {
      return EDITORIAL_IMAGES.hotel_chambre_elegante;
    }
    if (
      city === 'ouidah' ||
      city === 'grandpopo' ||
      title.includes('casa del papa') ||
      title.includes('grand-popo') ||
      title.includes('plage') ||
      title.includes('beach') ||
      title.includes('diaspora')
    ) {
      return EDITORIAL_IMAGES.casadelpapa_ouidah_beach;
    }
    if (city === 'pendjari' || title.includes('pendjari') || title.includes('safari lodge')) {
      return EDITORIAL_IMAGES.pendjari_safari_faune;
    }
    if (city === 'natitingou' || city === 'boukoumbe' || title.includes('tata somba')) {
      return EDITORIAL_IMAGES.atacora_tata;
    }
    if (city === 'ganvie' || title.includes('chez m') || title.includes('pilotis')) {
      return EDITORIAL_IMAGES.ganvie_stilt;
    }
    if (city === 'dassa' || city === 'savalou') {
      return EDITORIAL_IMAGES.dassa_hills;
    }
    return EDITORIAL_IMAGES.auberge_charme_benin;
  }

  // Clé explicite si elle existe dans la table
  if (item?.imageKey && EDITORIAL_IMAGES[item.imageKey] && item.imageKey !== 'cotonou_coast') {
    return EDITORIAL_IMAGES[item.imageKey];
  }

  // Fallback par ville du Bénin uniquement (les autres pays utilisent photo_a_ajouter sans image béninoise)
  if (city === 'ouidah') return EDITORIAL_IMAGES.porte_non_retour_ouidah;
  if (city === 'porto-novo' || city === 'cotonou') return EDITORIAL_IMAGES.cotonou_coast;
  if (city === 'abomey' || city === 'bohicon') return EDITORIAL_IMAGES.abomey_royal;
  if (city === 'grand-popo' || city === 'possotome') return EDITORIAL_IMAGES.casadelpapa_ouidah_beach;
  if (city === 'natitingou' || city === 'boukoumbe' || city === 'tanguieta') return EDITORIAL_IMAGES.atacora_tata;
  if (city === 'parakou' || city === 'nikki' || city === 'kandi' || city === 'djougou') return EDITORIAL_IMAGES.parakou_heritage;
  if (city === 'abomey-calavi' || city === 'ganvie') return EDITORIAL_IMAGES.calavi_lagoon;

  return EDITORIAL_IMAGES.monument_amazone_cotonou;
}

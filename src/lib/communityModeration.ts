import type { DiscoveryPostDoc, DiscoveryRubric } from '../types/amaro';

export const DISCOVERY_RUBRIC_META: Record<
  DiscoveryRubric,
  { id: DiscoveryRubric; label: string; shortDesc: string }
> = {
  une_ville_3_idees: {
    id: 'une_ville_3_idees',
    label: 'Une ville en 3 idées',
    shortDesc: 'Repères concrets sur une ville ivoirienne',
  },
  le_saviez_vous: {
    id: 'le_saviez_vous',
    label: 'Le saviez-vous',
    shortDesc: 'Patrimoine et faits vérifiés du catalogue',
  },
  astuce_pratique: {
    id: 'astuce_pratique',
    label: 'Astuce pratique',
    shortDesc: 'Transferts, arrivées et conseils de terrain',
  },
  parc_et_nature: {
    id: 'parc_et_nature',
    label: 'Parc et nature',
    shortDesc: 'Forêts, lagunes et réserves naturelles',
  },
  a_table: {
    id: 'a_table',
    label: 'À table',
    shortDesc: 'Tables vérifiées et saveurs de Côte d’Ivoire',
  },
};

export const DISCOVERY_ALL_RUBRICS: DiscoveryRubric[] = [
  'une_ville_3_idees',
  'le_saviez_vous',
  'astuce_pratique',
  'parc_et_nature',
  'a_table',
];

const FORBIDDEN_WORDS_NORMALIZED = [
  'connard',
  'connasse',
  'salope',
  'putain',
  'encule',
  'fdp',
  'batard',
  'merde',
  'nique',
  'pd',
  'tapette',
  'bougnoule',
  'negre',
  'negro',
  'sale noir',
  'sale blanc',
  'arnaque amaro',
  'escroc',
  'viagra',
  'casino en ligne',
  'crypto gratuit',
  'forex garanti',
  'clique ici pour gagner',
  'fuck',
  'bitch',
  'shit',
  'asshole',
  'scam',
  'porn',
  'xxx',
];

function normalizeForFilter(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateCommunityText(
  rawText: string,
  options?: { minLength?: number; maxLength?: number; fieldLabel?: string; allowUrls?: boolean }
): { ok: true; cleaned: string } | { ok: false; error: string } {
  const minLength = options?.minLength ?? 2;
  const maxLength = options?.maxLength ?? 800;
  const label = options?.fieldLabel || 'Ce texte';
  const cleaned = String(rawText || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

  if (cleaned.length < minLength) {
    return {
      ok: false,
      error: `${label} est trop court (minimum ${minLength} caractères).`,
    };
  }
  if (cleaned.length > maxLength) {
    return {
      ok: false,
      error: `${label} est trop long (maximum ${maxLength} caractères).`,
    };
  }
  if (/<script|javascript:|onerror=|onload=/i.test(cleaned)) {
    return {
      ok: false,
      error: `${label} contient des caractères non autorisés.`,
    };
  }
  if (!options?.allowUrls && /(https?:\/\/|www\.|bit\.ly|tinyurl\.com|t\.me\/)/i.test(cleaned)) {
    return {
      ok: false,
      error: 'Les liens externes ne sont pas autorisés dans les commentaires et avis pour protéger les voyageurs.',
    };
  }

  const normalized = normalizeForFilter(cleaned);
  const padded = ` ${normalized} `;
  for (const banned of FORBIDDEN_WORDS_NORMALIZED) {
    if (padded.includes(` ${banned} `) || (banned.includes(' ') && normalized.includes(banned))) {
      return {
        ok: false,
        error: 'Votre message contient un mot interdit par la charte Amaro. Merci de reformuler avec respect.',
      };
    }
  }

  // Repeated character flood detection (e.g. aaaaaaaaaaaa)
  if (/(.)\1{9,}/i.test(cleaned)) {
    return {
      ok: false,
      error: 'Merci d’écrire un message lisible sans répétition excessive.',
    };
  }

  return { ok: true, cleaned };
}

export function validateDiscoveryPhotoEligibility(
  candidate: {
    id?: string;
    photoUrl?: string;
    photoSource?: string;
    photoVerified?: boolean;
    isDemoData?: boolean;
  },
  existingPosts: DiscoveryPostDoc[]
): { eligible: true } | { eligible: false; reason: string } {
  const url = String(candidate.photoUrl || '').trim();
  const source = String(candidate.photoSource || '').trim();
  if (!url || !candidate.photoVerified) {
    return {
      eligible: false,
      reason: 'Aucune photo publiée et vérifiée pour ce lieu : la publication doit rester en brouillon.',
    };
  }
  if (!/^https:\/\/.+/i.test(url) && !candidate.isDemoData) {
    return {
      eligible: false,
      reason: 'La photo doit provenir d’un lien HTTPS officiel vérifié du lieu concerné.',
    };
  }
  if (!source) {
    return {
      eligible: false,
      reason: 'Le lien d’origine de la photo doit être enregistré avant toute publication.',
    };
  }

  if (!candidate.isDemoData) {
    const duplicate = existingPosts.find(
      (p) =>
        p.id !== candidate.id &&
        !p.isDemoData &&
        p.status !== 'hidden' &&
        String(p.photoUrl || '').trim().toLowerCase() === url.toLowerCase()
    );
    if (duplicate) {
      return {
        eligible: false,
        reason: `Cette photo est déjà utilisée par la publication « ${duplicate.title} ». Une photo ne peut servir que pour une seule publication.`,
      };
    }
  }

  return { eligible: true };
}

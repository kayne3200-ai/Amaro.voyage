import type { CatalogueItem } from '../types/amaro';

export function formatFriendlyOriginLabel(
  origin?: CatalogueItem['dataOrigin'],
  locale: 'fr' | 'en' = 'fr'
): string {
  if (origin === 'verified_partner') {
    return locale === 'en' ? 'Verified AMARO partner' : 'Partenaire vérifié AMARO';
  }
  if (origin === 'pending_verification') {
    return locale === 'en' ? 'Pending verification' : 'En attente de validation';
  }
  if (origin === 'demo_test') {
    return locale === 'en' ? 'Demo listing' : 'Exemple de démonstration';
  }
  return locale === 'en' ? 'Listed establishment (availability on request)' : 'Établissement recensé (sur demande)';
}

export function formatFriendlyCancellationSummary(
  itemOrCategory: Partial<CatalogueItem> | string | undefined,
  locale: 'fr' | 'en' = 'fr'
): string {
  const item: Partial<CatalogueItem> =
    typeof itemOrCategory === 'string'
      ? { category: itemOrCategory as CatalogueItem['category'] }
      : itemOrCategory || {};
  if (item.cancellationPolicy && item.cancellationPolicy.trim().length > 0) {
    return item.cancellationPolicy.trim();
  }
  if (item.category === 'accommodation') {
    return locale === 'en'
      ? 'Free cancellation or date change up to 48 hours before check-in (unless specified otherwise by the hotel).'
      : 'Modification ou annulation sans frais jusqu’à 48 h avant l’arrivée (selon les conditions confirmées par l’établissement).';
  }
  if (item.category === 'transport') {
    return locale === 'en'
      ? 'Free schedule update before driver assignment; flexible adjustment if your flight time changes.'
      : 'Horaire ajustable gratuitement tant que le chauffeur n’est pas assigné, ou en cas de retard de vol.';
  }
  return locale === 'en'
    ? 'Flexible rescheduling up to 24 hours before the activity.'
    : 'Report ou ajustement possible jusqu’à 24 h avant la prestation.';
}

export function formatHumanFolderStatus(status?: string): string {
  switch (status) {
    case 'draft':
    case 'planning':
      return 'En cours de préparation';
    case 'fees_pending':
      return 'En attente de validation du dossier';
    case 'fees_in_verification':
      return 'Vérification du dossier en cours';
    case 'fees_validated':
    case 'coordinating':
    case 'requests_in_progress':
      return 'Confirmations en cours';
    case 'partially_confirmed':
      return 'Partiellement confirmé';
    case 'needs_rescheduling':
    case 'to_replan':
      return 'Ajustement d’horaire requis';
    case 'confirmed':
    case 'fully_confirmed':
    case 'awaiting_balance':
      return 'Confirmé · Prêt à finaliser';
    case 'paid':
    case 'active':
      return 'Confirmé & prêt pour le départ';
    case 'completed':
      return 'Séjour terminé';
    default:
      return 'Dossier actif';
  }
}

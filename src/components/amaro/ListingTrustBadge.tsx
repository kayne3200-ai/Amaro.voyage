import { CheckCircle2, Clock, HelpCircle, ImageOff, Sparkles } from 'lucide-react';
import type { CatalogueItem } from '../../types/amaro';
import { isAmaroOwnAssistanceOffer } from '../../data/amaroGovernanceDefaults';

export type ListingTrustVariant =
  | 'partner_verified'
  | 'directory_unverified'
  | 'amaro_accompaniment'
  | 'pending_provider_validation'
  | 'non_contractual_photo';

interface ListingTrustBadgeProps {
  item?: Pick<
    CatalogueItem,
    | 'id'
    | 'providerId'
    | 'dataOrigin'
    | 'verificationStatus'
    | 'pilotConventionSigned'
    | 'activationLevel'
    | 'photoVerified'
    | 'customPhotoUrl'
  >;
  variant?: ListingTrustVariant;
  showPriorityNotice?: boolean;
  showPhotoNotice?: boolean;
  compact?: boolean;
}

/**
 * Implémentation UNIQUE et partagée des badges de confiance AMARO (Précision 1 — points 6.3 et 10.1)
 * + mention honnête « Illustration non contractuelle » (point 5.4).
 * Zéro doublon entre l'accueil, le catalogue, le modal de détail, l'assistant et le dossier.
 */
export function ListingTrustBadge({
  item,
  variant,
  showPriorityNotice = false,
  showPhotoNotice = false,
  compact = false,
}: ListingTrustBadgeProps) {
  if (variant === 'non_contractual_photo') {
    return null;
  }

  const isAmaroAssistance =
    variant === 'amaro_accompaniment' || (item ? isAmaroOwnAssistanceOffer(item) : false);
  const isConventionedPartner =
    variant === 'partner_verified' ||
    (!isAmaroAssistance &&
      Boolean(
        item && (item.dataOrigin === 'verified_partner' || item.pilotConventionSigned === true)
      ));
  const isPendingProvider =
    variant === 'pending_provider_validation' ||
    Boolean(item && item.dataOrigin === 'pending_verification');
  const isDirectoryVerified =
    !isAmaroAssistance &&
    !isConventionedPartner &&
    !isPendingProvider &&
    item?.verificationStatus === 'verified';
  const hasVerifiedRealPhoto = Boolean(item?.photoVerified && item?.customPhotoUrl);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {isAmaroAssistance ? (
        <span className="inline-flex items-center gap-1 font-semibold text-teal-800 dark:text-teal-300">
          <Sparkles className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
          <span>Accompagnement AMARO</span>
        </span>
      ) : isConventionedPartner ? (
        <span
          title="Établissement ayant accepté la convention AMARO et validé par l’administration."
          className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Partenaire AMARO</span>
        </span>
      ) : isPendingProvider ? (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
          <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>En attente de validation</span>
        </span>
      ) : isDirectoryVerified ? (
        <span
          title="Établissement recensé dont les informations ont été confirmées par le prestataire ou l’administrateur AMARO."
          className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Vérifié</span>
        </span>
      ) : (
        <span
          title="Établissement issu de sources publiques documentées, non encore confirmé par le prestataire ou l’admin."
          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400"
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0 text-slate-500" />
          <span>Recensé, non vérifié</span>
        </span>
      )}

      {showPriorityNotice && isConventionedPartner && !compact && (
        <span className="font-medium text-amber-700 dark:text-amber-300">
          · Priorité partenaire
        </span>
      )}

      {showPhotoNotice && hasVerifiedRealPhoto && (
        <span
          title="Cliché certifié fourni par l’établissement partenaire."
          className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-500" />
          <span>Cliché certifié</span>
        </span>
      )}
    </div>
  );
}

/**
 * Étiquette discrète pour photos d'illustration ou à vérifier (C1.3).
 * Reste STRICTEMENT invisible pour les photos « propres à l'établissement ».
 */
export function PhotoIllustrationBadge({
  indicator,
}: {
  indicator?: 'propre_etablissement' | 'illustration' | 'a_verifier';
}) {
  if (indicator === 'propre_etablissement') {
    return null;
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-black/60 text-slate-200 border border-white/10 backdrop-blur-xs">
      Photo d'illustration
    </span>
  );
}

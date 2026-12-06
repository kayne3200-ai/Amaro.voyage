import React from 'react';
import { Mail, MessageCircle, PhoneCall } from 'lucide-react';
import type { SystemSettingDoc } from '../../types/amaro';
import {
  cleanClientSettingValue,
  isConfiguredSettingValue,
} from '../../data/amaroGovernanceDefaults';
import { toSafeExternalUrl } from '../../lib/formValidation';

interface ContactAmaroBlockProps {
  countrySetting?: SystemSettingDoc | null;
  folderId?: string | null;
  folderTitle?: string | null;
  countryName?: string | null;
  contextLabel?: string;
  compact?: boolean;
  className?: string;
}

export function resolveOfficialAmaroContact(
  countrySetting?: SystemSettingDoc | null,
  folderId?: string | null,
  folderTitle?: string | null
) {
  const rawPhone = cleanClientSettingValue(
    countrySetting?.amaroWhatsappNumber || countrySetting?.supportWhatsappNumber || ''
  );
  const hasPhone = isConfiguredSettingValue(rawPhone);
  const waDigits = hasPhone ? rawPhone.replace(/\D/g, '') : '';
  const hasValidWa = waDigits.length >= 8;

  const refSuffix = folderId ? ` [Réf. dossier : ${folderId}]` : '';
  const titlePart = folderTitle ? ` « ${folderTitle} »` : '';
  const whatsappUrl = hasValidWa
    ? toSafeExternalUrl(
        `https://wa.me/${waDigits}?text=${encodeURIComponent(
          `Bonjour AMARO, j'ai besoin d'assistance pour mon séjour${titlePart}${refSuffix}.`
        )}`
      )
    : null;

  const rawContact = cleanClientSettingValue(countrySetting?.legalContact || '');
  const emailMatch = isConfiguredSettingValue(rawContact)
    ? /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(rawContact)
    : null;
  const emailAddress = emailMatch ? emailMatch[0] : null;
  const emailHref = emailAddress
    ? `mailto:${emailAddress}?subject=${encodeURIComponent(
        `Assistance AMARO${titlePart}${refSuffix}`
      )}`
    : null;

  return {
    whatsappUrl,
    whatsappDisplay: hasValidWa ? rawPhone : null,
    emailHref,
    emailAddress,
    hasAnyChannel: Boolean(whatsappUrl || emailHref),
  };
}

export const ContactAmaroBlock: React.FC<ContactAmaroBlockProps> = ({
  countrySetting,
  folderId,
  folderTitle,
  countryName,
  contextLabel,
  compact = false,
  className = '',
}) => {
  const contact = resolveOfficialAmaroContact(countrySetting, folderId, folderTitle);

  return (
    <section
      aria-label="Contacter AMARO"
      className={`no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        compact ? 'p-4 space-y-2.5' : 'p-5 sm:p-6 space-y-3'
      } ${className}`.trim()}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <PhoneCall className="w-4 h-4" />
          </span>
          <div className="space-y-0.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Contacter AMARO
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {contextLabel ||
                `Une question sur votre séjour, une modification ou un besoin d’assistance${countryName ? ` en ${countryName}` : ' en Côte d’Ivoire'} ? Notre équipe reste joignable.`}
            </p>
          </div>
        </div>

        {contact.hasAnyChannel && (
          <div className="flex flex-wrap items-center gap-2">
            {contact.whatsappUrl && (
              <a
                href={contact.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp AMARO</span>
              </a>
            )}
            {contact.emailHref && (
              <a
                href={contact.emailHref}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Mail className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>E-mail AMARO</span>
              </a>
            )}
          </div>
        )}
      </div>

      {!contact.hasAnyChannel ? (
        <p className="text-xs text-slate-600 dark:text-slate-400 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          Les coordonnées directes (WhatsApp et e-mail) de l’équipe AMARO seront affichées ici dès leur activation dans les réglages officiels.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          {contact.whatsappDisplay && (
            <span>
              WhatsApp : <strong className="font-mono text-slate-800 dark:text-slate-200">{contact.whatsappDisplay}</strong>
            </span>
          )}
          {contact.emailAddress && (
            <span>
              E-mail : <strong className="font-mono text-slate-800 dark:text-slate-200">{contact.emailAddress}</strong>
            </span>
          )}
        </div>
      )}
    </section>
  );
};

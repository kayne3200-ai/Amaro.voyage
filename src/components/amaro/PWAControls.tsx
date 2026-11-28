import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import type { SupportedLocale } from '../../types/amaro';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ locale: SupportedLocale }> = ({ locale }) => {
  const { isInstalled, canPromptNative, isIosSafari, canShowInstallCta, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled || !canShowInstallCta) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptNative) {
      await promptInstall();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={locale === 'fr' ? 'Installer l’application AMARO' : 'Install AMARO app'}
        className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">
          {locale === 'fr' ? 'Installer l’app' : 'Install app'}
        </span>
      </button>

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={locale === 'fr' ? 'Installer AMARO.VOYAGE' : 'Install AMARO.VOYAGE'}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl text-slate-900 dark:text-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {locale === 'fr' ? 'Installer AMARO.VOYAGE sur votre écran' : 'Install AMARO.VOYAGE'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {isIosSafari
                    ? locale === 'fr'
                      ? 'Sur iPhone / iPad Safari, ajoutez AMARO à votre écran d’accueil en 2 gestes :'
                      : 'On iPhone / iPad Safari, add AMARO to your Home Screen in 2 steps:'
                    : locale === 'fr'
                    ? 'Utilisez le menu de votre navigateur pour installer l’application hors-ligne :'
                    : 'Use your browser menu to install the offline travel app:'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label={locale === 'fr' ? 'Fermer' : 'Close'}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">1.</span>
                <span className="inline-flex items-center gap-1.5">
                  {locale === 'fr' ? 'Touchez l’icône Partager' : 'Tap the Share icon'}
                  <Share className="w-3.5 h-3.5 text-teal-600" />
                  {locale === 'fr' ? 'dans la barre du navigateur.' : 'in the browser toolbar.'}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">2.</span>
                <span>
                  {locale === 'fr'
                    ? 'Sélectionnez « Sur l’écran d’accueil » puis confirmez « Ajouter ».'
                    : 'Choose "Add to Home Screen" and confirm "Add".'}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800"
            >
              {locale === 'fr' ? 'Compris' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{
  locale: SupportedLocale;
  hasOfflineSnapshot?: boolean;
  onOpenOfflineJournal?: () => void;
}> = ({ locale, hasOfflineSnapshot, onOpenOfflineJournal }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print bg-amber-950 text-amber-100 border-b border-amber-700 px-3 sm:px-6 py-2.5"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="font-semibold">
            {locale === 'fr'
              ? 'Mode Hors-Ligne actif : votre connexion est coupée. Les numéros d’urgence et votre dernier carnet synchronisé restent lisibles.'
              : 'Offline mode active: network disconnected. Emergency numbers and your last synced travel booklet remain readable.'}
          </span>
        </div>
        {hasOfflineSnapshot && onOpenOfflineJournal && (
          <button
            type="button"
            onClick={onOpenOfflineJournal}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            {locale === 'fr' ? 'Ouvrir Carnet Hors-Ligne' : 'Open Offline Booklet'}
          </button>
        )}
      </div>
    </div>
  );
};

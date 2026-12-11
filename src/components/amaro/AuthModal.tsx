import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Eye, EyeOff, KeyRound, LogIn, Mail, UserPlus, X } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import {
  sanitizePlainText,
  validateEmailAddress,
  validateHumanName,
} from '../../lib/formValidation';

import type { LocaleCode } from '../../types/amaro';

export interface AuthModalProps {
  onClose: () => void;
  onSuccessMessage: (msg: string) => void;
  initialReferralCode?: string | null;
  onSubmitReferralCode?: (code: string) => void;
  locale?: LocaleCode;
}

type AuthMode = 'signin' | 'signup' | 'reset';

function mapFirebaseAuthErrorFr(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Cette adresse e-mail est déjà associée à un compte. Choisissez « Se connecter » ou « Mot de passe oublié ».';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/invalid-email':
      return 'Veuillez saisir une adresse e-mail valide.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives rapprochées. Veuillez patienter quelques instants avant de réessayer.';
    case 'auth/operation-not-allowed':
      return 'La connexion par e-mail/mot de passe doit être activée dans la console Firebase Authentication par le propriétaire.';
    case 'auth/popup-blocked':
      return 'La fenêtre de connexion Google a été bloquée par votre navigateur.';
    default:
      return 'Impossible de finaliser l’authentification. Vérifiez votre connexion et réessayez.';
  }
}

export function AuthModal({
  onClose,
  onSuccessMessage,
  initialReferralCode = null,
  onSubmitReferralCode,
  locale = 'fr',
}: AuthModalProps) {
  const isEn = locale === 'en';
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() =>
    String(initialReferralCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
  );
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    referralCode?: string;
  }>({});

  const persistSignupReferral = () => {
    if (mode !== 'signup' || !onSubmitReferralCode) return;
    const clean = referralCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (clean) {
      onSubmitReferralCode(clean);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      persistSignupReferral();
      await signInWithPopup(auth, googleProvider);
      onSuccessMessage('Connexion Google effectuée.');
      onClose();
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg(mapFirebaseAuthErrorFr(err?.code));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const nextErrors: {
      displayName?: string;
      email?: string;
      password?: string;
      referralCode?: string;
    } = {};

    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      nextErrors.email = emailCheck.error;
    }

    let cleanName = 'Voyageur AMARO';
    if (mode === 'signup' && displayName.trim()) {
      const nameCheck = validateHumanName(displayName, 'Nom ou prénom', false);
      if (!nameCheck.valid) {
        nextErrors.displayName = nameCheck.error;
      } else if (nameCheck.value) {
        cleanName = nameCheck.value;
      }
    }

    if (mode !== 'reset') {
      if (password.length < 6) {
        nextErrors.password =
          'Le mot de passe doit contenir au moins 6 caractères (ex. : MonVoyage2026).';
      } else if (password.length > 128) {
        nextErrors.password =
          'Le mot de passe est trop long (maximum 128 caractères).';
      }
    }

    if (mode === 'signup' && referralCode.trim()) {
      const refCheck = sanitizePlainText(referralCode, {
        fieldLabel: 'Code de parrainage',
        maxLength: 40,
      });
      if (!refCheck.valid) {
        nextErrors.referralCode = refCheck.error;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErrorMsg('Merci de corriger les champs signalés ci-dessous.');
      return;
    }

    const cleanEmail = emailCheck.value || email.trim();
    setFieldErrors({});
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg(
          'Si un compte correspond à cette adresse e-mail, un lien de réinitialisation vient de vous être envoyé.'
        );
        return;
      }

      if (mode === 'signup') {
        persistSignupReferral();
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName.slice(0, 90) });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking verification e-mail dispatch
        }
        onSuccessMessage('Compte créé et connecté. Un e-mail de vérification vous a été adressé.');
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onSuccessMessage('Connexion par e-mail effectuée.');
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(mapFirebaseAuthErrorFr(err?.code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="amaro-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/amaro-emblem.png"
              alt="AMARO.VOYAGE"
              className="h-9 w-auto object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <h2
                id="amaro-auth-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                {mode === 'signin'
                  ? isEn
                    ? 'Sign in to AMARO.VOYAGE'
                    : 'Connexion à AMARO.VOYAGE'
                  : mode === 'signup'
                  ? isEn
                    ? 'Create a traveler or partner account'
                    : 'Créer un compte voyageur ou prestataire'
                  : isEn
                  ? 'Reset my password'
                  : 'Réinitialiser mon mot de passe'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Free · Your prepared itinerary choices are automatically preserved.'
                  : 'Gratuit · Vos choix déjà préparés sont conservés automatiquement.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Fermer'}
            className="min-h-[44px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Segmented mode selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg('');
                setInfoMsg('');
                setFieldErrors({});
              }}
              className={`min-h-[44px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isEn ? 'Sign in' : 'Se connecter'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
                setInfoMsg('');
                setFieldErrors({});
              }}
              className={`min-h-[44px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isEn ? 'Sign up' : 'Créer un compte'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMsg('');
                setInfoMsg('');
                setFieldErrors({});
              }}
              className={`min-h-[44px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'reset'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isEn ? 'Password' : 'Mot de passe'}
            </button>
          </div>

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-xl transition-colors disabled:opacity-50"
              >
                <LogIn className="w-4 h-4 text-[#C56E33]" />
                <span>{isEn ? 'Continue in 1 click with Google' : 'Continuer en 1 clic avec Google'}</span>
              </button>

              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                {isEn
                  ? 'Opened inside WhatsApp or TikTok? If Google popup is blocked, simply sign in by e-mail below.'
                  : 'Ouvert depuis WhatsApp ou TikTok ? Si Google ne s’ouvre pas, connectez-vous simplement par e-mail ci-dessous.'}
              </p>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span>{isEn ? 'or by e-mail' : 'ou par e-mail'}</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>
            </>
          )}

          <form noValidate onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nom ou prénom d’affichage
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (fieldErrors.displayName) {
                      setFieldErrors((p) => ({ ...p, displayName: undefined }));
                    }
                  }}
                  placeholder="Ex. Kouassi Jean"
                  maxLength={90}
                  className={`w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border rounded-xl ${
                    fieldErrors.displayName
                      ? 'border-rose-500 dark:border-rose-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {fieldErrors.displayName && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                    {fieldErrors.displayName}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Adresse e-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((p) => ({ ...p, email: undefined }));
                  }
                }}
                placeholder="vous@exemple.com"
                maxLength={190}
                className={`w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border rounded-xl ${
                  fieldErrors.email
                    ? 'border-rose-500 dark:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((p) => ({ ...p, password: undefined }));
                      }
                    }}
                    placeholder="6 caractères minimum"
                    className={`w-full min-h-[44px] pl-3 pr-11 py-2 text-sm bg-white dark:bg-slate-950 border rounded-xl ${
                      fieldErrors.password
                        ? 'border-rose-500 dark:border-rose-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                    {fieldErrors.password}
                  </p>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Code de parrainage / affiliation (facultatif)
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => {
                    setReferralCode(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9_-]/g, '')
                        .slice(0, 40)
                    );
                    if (fieldErrors.referralCode) {
                      setFieldErrors((p) => ({ ...p, referralCode: undefined }));
                    }
                  }}
                  placeholder="Ex. AMARO2026"
                  maxLength={40}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                />
                {fieldErrors.referralCode && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                    {fieldErrors.referralCode}
                  </p>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  À saisir uniquement lors de la création du compte (lié définitivement après inscription).
                </p>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-3">
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50"
            >
              {mode === 'signin' && (
                <>
                  <Mail className="w-4 h-4" />
                  <span>{busy ? 'Connexion...' : 'Se connecter par e-mail'}</span>
                </>
              )}
              {mode === 'signup' && (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? 'Création...' : 'Créer mon compte'}</span>
                </>
              )}
              {mode === 'reset' && (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>{busy ? 'Envoi...' : 'Recevoir le lien de réinitialisation'}</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

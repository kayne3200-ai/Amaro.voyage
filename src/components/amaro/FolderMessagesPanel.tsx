import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { authorizedFetch } from '../../lib/apiClient';
import type { LocaleCode } from '../../types/amaro';

export interface FolderDossierMessageItem {
  id: string;
  folderId: string;
  senderId: string;
  senderRole: 'client' | 'admin';
  senderName: string;
  message: string;
  createdAtIso: string;
}

interface FolderMessagesPanelProps {
  folderId: string;
  folderTitle?: string;
  viewerRole: 'client' | 'admin';
  locale?: LocaleCode;
  className?: string;
  compact?: boolean;
}

export const FolderMessagesPanel: React.FC<FolderMessagesPanelProps> = ({
  folderId,
  folderTitle,
  viewerRole,
  locale = 'fr',
  className = '',
  compact = false,
}) => {
  const isFr = locale !== 'en';
  const [messages, setMessages] = useState<FolderDossierMessageItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    if (!folderId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}/messages`
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(
          json?.error ||
            (isFr
              ? 'Impossible de charger les messages du dossier.'
              : 'Unable to load folder messages.')
        );
        return;
      }
      setMessages(Array.isArray(json?.messages) ? json.messages : []);
    } catch {
      setErrorMsg(
        isFr
          ? 'Connexion interrompue lors du chargement des échanges.'
          : 'Connection interrupted while loading messages.'
      );
    } finally {
      setLoading(false);
    }
  }, [folderId, isFr]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (listRef.current && messages.length > 0) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length < 2 || sending) return;
    setSending(true);
    setErrorMsg('');
    try {
      const res = await authorizedFetch(
        `/api/amaro/folders/${encodeURIComponent(folderId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmed }),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(
          json?.error ||
            (isFr ? 'Envoi du message refusé.' : 'Unable to send message.')
        );
        return;
      }
      if (json?.message) {
        setMessages((prev) => [...prev, json.message as FolderDossierMessageItem]);
      } else {
        await loadMessages();
      }
      setDraft('');
    } catch {
      setErrorMsg(
        isFr
          ? 'Impossible d’envoyer le message pour le moment.'
          : 'Unable to send message right now.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label={isFr ? 'Messagerie directe du dossier' : 'Dossier direct messaging'}
      className={`no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${
        compact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4'
      } ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </span>
          <div className="space-y-0.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>
                {viewerRole === 'admin'
                  ? isFr
                    ? 'Échanges directs avec le voyageur'
                    : 'Direct messages with traveler'
                  : isFr
                  ? 'Échanger avec mon conseiller AMARO'
                  : 'Message your AMARO advisor'}
              </span>
              {messages.length > 0 && (
                <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                  ({messages.length})
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {folderTitle
                ? isFr
                  ? `Fil privé rattaché au dossier « ${folderTitle} » — conservé dans votre espace.`
                  : `Private thread for "${folderTitle}" — saved inside your folder.`
                : isFr
                ? 'Fil privé rattaché à ce dossier de voyage.'
                : 'Private thread linked to this trip folder.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadMessages()}
          disabled={loading}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isFr ? 'Actualiser' : 'Refresh'}</span>
        </button>
      </div>

      {/* Messages thread */}
      <div
        ref={listRef}
        className="max-h-64 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
      >
        {loading && messages.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            {isFr ? 'Chargement des échanges...' : 'Loading conversation...'}
          </p>
        ) : messages.length === 0 ? (
          <div className="py-4 text-center space-y-1">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {viewerRole === 'admin'
                ? isFr
                  ? 'Aucun message pour ce dossier pour le moment.'
                  : 'No messages on this folder yet.'
                : isFr
                ? 'Posez ici vos questions pratiques (horaires, bagages, régime alimentaire, chauffeur…).'
                : 'Ask practical questions here (timings, luggage, dietary notes, driver…).'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFr
                ? 'Votre conseiller AMARO vous répond directement ici et par notification.'
                : 'Your AMARO advisor replies directly here with notifications.'}
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isOwn = m.senderRole === viewerRole;
            const roleLabel =
              m.senderRole === 'admin'
                ? isFr
                  ? 'Conseiller AMARO'
                  : 'AMARO Advisor'
                : isFr
                ? 'Voyageur'
                : 'Traveler';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 border ${
                    isOwn
                      ? 'bg-[#0B192C] text-white border-slate-800 dark:bg-teal-900 dark:border-teal-700'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[11px] opacity-80">
                    <span className="font-semibold flex items-center gap-1">
                      {m.senderRole === 'admin' && <ShieldCheck className="w-3 h-3 text-amber-400" />}
                      <span>
                        {isOwn ? (isFr ? 'Vous' : 'You') : m.senderName || roleLabel}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {new Date(m.createdAtIso).toLocaleString(isFr ? 'fr-FR' : 'en-US', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{m.message}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {errorMsg && (
        <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      <form onSubmit={(e) => void handleSend(e)} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          placeholder={
            viewerRole === 'admin'
              ? isFr
                ? 'Répondre au voyageur sur ce dossier...'
                : 'Reply to the traveler on this dossier...'
              : isFr
              ? 'Écrire un message à votre conseiller AMARO...'
              : 'Write a message to your AMARO advisor...'
          }
          className="flex-1 min-h-[44px] px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={sending || draft.trim().length < 2}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-600 text-white disabled:opacity-45 transition-colors shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? (isFr ? 'Envoi...' : 'Sending...') : isFr ? 'Envoyer' : 'Send'}</span>
        </button>
      </form>
    </section>
  );
};

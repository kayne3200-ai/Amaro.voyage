import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CatalogueItem,
  DiscoveryPostDoc,
  DiscoveryPostStatus,
  DiscoveryReportDoc,
  DiscoveryRubric,
  DiscoveryStatsSummary,
  TravelerReviewDoc,
} from '../../types/amaro';
import { authorizedFetch } from '../../lib/apiClient';
import {
  DISCOVERY_ALL_RUBRICS,
  DISCOVERY_RUBRIC_META,
  validateDiscoveryPhotoEligibility,
} from '../../lib/communityModeration';

interface AdminDiscoveriesConsoleProps {
  ciCatalogueServices: CatalogueItem[];
  onNotify: (msg: string) => void;
}

export const AdminDiscoveriesConsole: React.FC<AdminDiscoveriesConsoleProps> = ({
  ciCatalogueServices,
  onNotify,
}) => {
  const [posts, setPosts] = useState<DiscoveryPostDoc[]>([]);
  const [stats, setStats] = useState<DiscoveryStatsSummary | null>(null);
  const [reports, setReports] = useState<DiscoveryReportDoc[]>([]);
  const [adminReviews, setAdminReviews] = useState<TravelerReviewDoc[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [includeDemoPreview, setIncludeDemoPreview] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Composer / editor state
  const [editingId, setEditingId] = useState<string>('');
  const [linkedServiceId, setLinkedServiceId] = useState<string>('');
  const [rubric, setRubric] = useState<DiscoveryRubric>('une_ville_3_idees');
  const [title, setTitle] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoSource, setPhotoSource] = useState<string>('');
  const [photoVerified, setPhotoVerified] = useState<boolean>(false);
  const [scheduledForIso, setScheduledForIso] = useState<string>('');
  const [replyDraftByReview, setReplyDraftByReview] = useState<Record<string, string>>({});

  const publishedCiServices = useMemo(
    () =>
      ciCatalogueServices.filter(
        (s) =>
          s.countryCode === 'CI' &&
          s.status === 'published' &&
          s.dataOrigin !== 'demo_test'
      ),
    [ciCatalogueServices]
  );

  useEffect(() => {
    if (!linkedServiceId && publishedCiServices.length > 0) {
      const first = publishedCiServices[0];
      setLinkedServiceId(first.id);
      if (first.photoVerified && first.customPhotoUrl) {
        setPhotoUrl(first.customPhotoUrl);
        setPhotoSource(first.sourceUrl || '');
        setPhotoVerified(true);
      }
    }
  }, [linkedServiceId, publishedCiServices]);

  const loadConsoleData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = includeDemoPreview ? '?includeDemo=true' : '';
      const [discRes, repRes, revRes] = await Promise.all([
        authorizedFetch(`/api/amaro/discoveries${qs}`),
        authorizedFetch('/api/amaro/admin/discoveries/reports'),
        authorizedFetch(`/api/amaro/reviews/admin${qs}`),
      ]);
      if (discRes.ok) {
        const d = await discRes.json();
        setPosts(Array.isArray(d?.posts) ? d.posts : []);
        setStats(d?.stats || null);
      }
      if (repRes.ok) {
        const r = await repRes.json();
        setReports(Array.isArray(r?.reports) ? r.reports : []);
      }
      if (revRes.ok) {
        const rv = await revRes.json();
        setAdminReviews(Array.isArray(rv?.reviews) ? rv.reviews : []);
      }
    } finally {
      setLoading(false);
    }
  }, [includeDemoPreview]);

  useEffect(() => {
    void loadConsoleData();
  }, [loadConsoleData]);

  const handleSelectLinkedService = (serviceId: string) => {
    setLinkedServiceId(serviceId);
    const svc = publishedCiServices.find((s) => s.id === serviceId);
    if (!svc) return;
    if (svc.photoVerified && svc.customPhotoUrl) {
      setPhotoUrl(svc.customPhotoUrl);
      setPhotoSource(svc.sourceUrl || '');
      setPhotoVerified(true);
    } else {
      setPhotoUrl('');
      setPhotoSource(svc.sourceUrl || '');
      setPhotoVerified(false);
    }
  };

  const photoEligibility = useMemo(
    () =>
      validateDiscoveryPhotoEligibility(
        {
          id: editingId || undefined,
          photoUrl,
          photoSource,
          photoVerified,
          isDemoData: false,
        },
        posts
      ),
    [editingId, photoUrl, photoSource, photoVerified, posts]
  );

  const resetForm = () => {
    setEditingId('');
    setTitle('');
    setBody('');
    setScheduledForIso('');
    if (publishedCiServices[0]) {
      handleSelectLinkedService(publishedCiServices[0].id);
    } else {
      setPhotoUrl('');
      setPhotoSource('');
      setPhotoVerified(false);
    }
  };

  const handleSavePost = async (targetStatus: DiscoveryPostStatus) => {
    if (!linkedServiceId) {
      onNotify('Choisissez une fiche publiée de Côte d’Ivoire dans le catalogue.');
      return;
    }
    setBusyAction(`save-${targetStatus}`);
    try {
      const endpoint = editingId
        ? `/api/amaro/admin/discoveries/${encodeURIComponent(editingId)}`
        : '/api/amaro/admin/discoveries';
      const method = editingId ? 'PUT' : 'POST';
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        countryCode: 'CI',
        linkedServiceId,
        rubric,
        title: title.trim(),
        body: body.trim(),
        photoUrl: photoUrl.trim(),
        photoSource: photoSource.trim(),
        photoVerified,
        status: targetStatus,
        ...(targetStatus === 'scheduled' && scheduledForIso
          ? { scheduledForIso: new Date(scheduledForIso).toISOString() }
          : {}),
      };
      const res = await authorizedFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Impossible d’enregistrer la publication.');
        return;
      }
      onNotify(
        targetStatus === 'published'
          ? 'Publication publiée sur le fil Découvertes.'
          : targetStatus === 'scheduled'
          ? 'Publication programmée.'
          : 'Brouillon enregistré.'
      );
      resetForm();
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickStatus = async (post: DiscoveryPostDoc, nextStatus: DiscoveryPostStatus) => {
    setBusyAction(`status-${post.id}`);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/discoveries/${encodeURIComponent(post.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: post.id,
            countryCode: 'CI',
            linkedServiceId: post.linkedServiceId,
            cityId: post.cityId,
            rubric: post.rubric,
            title: post.title,
            body: post.body,
            photoUrl: post.photoUrl,
            photoSource: post.photoSource,
            photoVerified: post.photoVerified,
            status: nextStatus,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Modification du statut refusée.');
        return;
      }
      onNotify(`Statut mis à jour : ${nextStatus}.`);
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setBusyAction(`delete-${postId}`);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/discoveries/${encodeURIComponent(postId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        onNotify('Suppression refusée.');
        return;
      }
      onNotify('Publication supprimée.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncBaseline = async () => {
    setBusyAction('sync-baseline');
    try {
      const res = await authorizedFetch('/api/amaro/admin/discoveries/sync-baseline', {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Échec de synchronisation.');
        return;
      }
      onNotify(`${data.synced ?? 0} publication(s) officielle(s) synchronisée(s) dans Firestore.`);
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadDemoMode = async () => {
    setBusyAction('demo-load');
    try {
      const res = await authorizedFetch('/api/amaro/admin/demo/load', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Impossible de charger le mode démonstration.');
        return;
      }
      setIncludeDemoPreview(true);
      onNotify(
        `Mode démonstration chargé (visible uniquement par vous : ${data.postsCreated} post, ${data.commentsCreated} commentaires, ${data.reviewsCreated} avis).`
      );
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgeDemoMode = async () => {
    setBusyAction('demo-purge');
    try {
      const res = await authorizedFetch('/api/amaro/admin/demo/purge', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Impossible de supprimer les données de démonstration.');
        return;
      }
      onNotify(
        `Données de démonstration supprimées (${data.postsDeleted ?? 0} post(s), ${data.commentsDeleted ?? 0} commentaire(s), ${data.reviewsDeleted ?? 0} avis).`
      );
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveReport = async (
    rep: DiscoveryReportDoc,
    action: 'hide_comment' | 'delete_comment' | 'resolve' | 'dismiss'
  ) => {
    setBusyAction(`report-${rep.id}`);
    try {
      if (action === 'hide_comment' && rep.commentId) {
        await authorizedFetch(
          `/api/amaro/admin/discoveries/${encodeURIComponent(rep.postId)}/comments/${encodeURIComponent(rep.commentId)}/moderate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ decision: 'hidden' }),
          }
        );
      } else if (action === 'delete_comment' && rep.commentId) {
        await authorizedFetch(
          `/api/amaro/admin/discoveries/${encodeURIComponent(rep.postId)}/comments/${encodeURIComponent(rep.commentId)}`,
          { method: 'DELETE' }
        );
      }
      const nextStatus = action === 'dismiss' ? 'dismissed' : 'resolved';
      await authorizedFetch(
        `/api/amaro/admin/discoveries/${encodeURIComponent(rep.postId)}/reports/${encodeURIComponent(rep.id)}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      onNotify('Signalement traité.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleModerateServerReview = async (
    reviewId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyAction(`rev-${reviewId}`);
    try {
      const res = await authorizedFetch(
        `/api/amaro/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        }
      );
      if (!res.ok) {
        onNotify('Échec de modération de l’avis.');
        return;
      }
      onNotify(decision === 'approved' ? 'Avis publié.' : 'Avis refusé.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleReplyReview = async (reviewId: string) => {
    const reply = (replyDraftByReview[reviewId] || '').trim();
    if (!reply) return;
    setBusyAction(`reply-${reviewId}`);
    try {
      const res = await authorizedFetch(
        `/api/amaro/reviews/${encodeURIComponent(reviewId)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reply }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || 'Impossible d’enregistrer la réponse.');
        return;
      }
      setReplyDraftByReview((prev) => ({ ...prev, [reviewId]: '' }));
      onNotify('Réponse officielle enregistrée.');
      await loadConsoleData();
    } finally {
      setBusyAction(null);
    }
  };

  const demoPostsCount = posts.filter((p) => p.isDemoData).length;
  const demoReviewsCount = adminReviews.filter((r) => r.isDemoData).length;
  const realPosts = posts.filter((p) => !p.isDemoData);
  const openReports = reports.filter((r) => r.status === 'open');

  return (
    <section className="p-5 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            Rédaction Officielle AMARO.VOYAGE · Côte d’Ivoire uniquement
          </p>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Fil Découvertes, Statistiques Réelles &amp; Mode Démonstration
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction === 'sync-baseline'}
            onClick={() => void handleSyncBaseline()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Initialiser fiches de base CI</span>
          </button>
          <button
            type="button"
            onClick={() => void loadConsoleData()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* Real Metrics Row (Demo Excluded) */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {[
            { label: 'Publiées', val: stats.totalPublished },
            { label: 'Brouillons', val: stats.totalDrafts },
            { label: 'Vues réelles', val: stats.totalViews },
            { label: 'Clics « Voir la fiche »', val: stats.totalServiceClicks },
            { label: 'J’aime + Cœurs', val: stats.totalLikes + stats.totalHearts },
            { label: 'Commentaires / Partages', val: `${stats.totalComments} / ${stats.totalShares}` },
          ].map((m) => (
            <div
              key={m.label}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-0.5"
            >
              <span className="text-slate-500 block">{m.label}</span>
              <strong className="font-mono tabular-nums text-base text-slate-900 dark:text-white">
                {m.val}
              </strong>
            </div>
          ))}
        </div>
      )}

      {/* Demo Mode Controls (Strictly Admin Only) */}
      <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 max-w-2xl">
            <p className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5 text-sm">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>Mode démonstration (tests de mise en page — invisible aux clients)</span>
            </p>
            <p className="text-amber-900 dark:text-amber-300">
              Les données de démonstration sont marquées dans la base et visibles uniquement par vous (administrateur).
              Actuellement chargées : <strong>{demoPostsCount}</strong> publication(s) démo et{' '}
              <strong>{demoReviewsCount}</strong> avis démo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIncludeDemoPreview((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {includeDemoPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{includeDemoPreview ? 'Aperçu client (sans démo)' : 'Afficher aperçu démo'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyAction === 'demo-load'}
            onClick={() => void handleLoadDemoMode()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white font-bold disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {busyAction === 'demo-load'
                ? 'Chargement...'
                : 'Charger le mode démonstration'}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction === 'demo-purge'}
            onClick={() => void handlePurgeDemoMode()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {busyAction === 'demo-purge'
                ? 'Suppression...'
                : 'Supprimer toutes les données de démonstration'}
            </span>
          </button>
        </div>
      </div>

      {/* Create / Edit Official Publication Form */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {editingId
              ? 'Modifier la publication officielle'
              : 'Créer une publication officielle AMARO.VOYAGE'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-teal-700 underline"
            >
              Annuler la modification
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Fiche réelle liée (Côte d’Ivoire uniquement) *
            </label>
            <select
              value={linkedServiceId}
              onChange={(e) => handleSelectLinkedService(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            >
              {publishedCiServices.map((svc) => (
                <option key={svc.id} value={svc.id}>
                  {svc.cityId.toUpperCase()} · {svc.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Rubrique *
            </label>
            <select
              value={rubric}
              onChange={(e) => setRubric(e.target.value as DiscoveryRubric)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            >
              {DISCOVERY_ALL_RUBRICS.map((r) => (
                <option key={r} value={r}>
                  {DISCOVERY_RUBRIC_META[r].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Titre court (5 à 140 caractères) *
          </label>
          <input
            type="text"
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. Grand-Bassam : entre artisanat, histoire et océan"
            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Texte factuel (3 à 5 phrases tirées uniquement de la fiche) *
          </label>
          <textarea
            rows={3}
            maxLength={1200}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Rédigez uniquement les faits vérifiés sur la fiche (aucun prix, horaire ou lieu inventé)..."
            className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              URL photo vérifiée du lieu (HTTPS, 1 photo = 1 publication)
            </label>
            <input
              type="url"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lien d’origine enregistré de la photo *
            </label>
            <input
              type="url"
              value={photoSource}
              onChange={(e) => setPhotoSource(e.target.value)}
              placeholder="https://site-officiel-ou-source..."
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={photoVerified}
              onChange={(e) => setPhotoVerified(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Je confirme que cette photo appartient au lieu réel et n’est pas utilisée ailleurs</span>
          </label>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 dark:text-slate-400">Programmer le :</label>
            <input
              type="datetime-local"
              value={scheduledForIso}
              onChange={(e) => setScheduledForIso(e.target.value)}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono"
            />
          </div>
        </div>

        {!photoEligibility.eligible && (
          <div className="p-3 rounded-xl bg-amber-100/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{photoEligibility.reason}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void handleSavePost('draft')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
          >
            Enregistrer en brouillon
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction) || !photoEligibility.eligible || !scheduledForIso}
            onClick={() => void handleSavePost('scheduled')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white font-bold"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Programmer</span>
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction) || !photoEligibility.eligible}
            onClick={() => void handleSavePost('published')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 disabled:opacity-45 text-white font-bold"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publier maintenant</span>
          </button>
        </div>
      </div>

      {/* Existing Official & Draft Publications List */}
      <div className="space-y-2.5 text-xs">
        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
          Publications officielles &amp; brouillons ({realPosts.length})
        </h4>
        <div className="space-y-2">
          {realPosts.map((p) => (
            <div
              key={p.id}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-slate-500">
                  <strong className="uppercase text-teal-700 dark:text-teal-400">{p.status}</strong>
                  {' · '}
                  <span>{DISCOVERY_RUBRIC_META[p.rubric]?.label}</span>
                  {' · '}
                  <span className="capitalize">{p.cityId}</span>
                  {p.scheduledForIso ? ` · Prévue : ${p.scheduledForIso.slice(0, 16)}` : ''}
                </p>
                <p className="font-bold text-sm text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-slate-600 dark:text-slate-400">
                  Fiche : {p.linkedServiceTitle} · Vues : {p.viewsCount} · Clics fiche :{' '}
                  {p.serviceClicksCount} · J’aime : {p.likesCount} · Cœurs : {p.heartsCount} · Comm. :{' '}
                  {p.commentsCount} · Partages : {p.sharesCount}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(p.id);
                    setLinkedServiceId(p.linkedServiceId);
                    setRubric(p.rubric);
                    setTitle(p.title);
                    setBody(p.body);
                    setPhotoUrl(p.photoUrl);
                    setPhotoSource(p.photoSource);
                    setPhotoVerified(p.photoVerified);
                    setScheduledForIso(p.scheduledForIso ? p.scheduledForIso.slice(0, 16) : '');
                  }}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Modifier
                </button>
                {p.status !== 'published' && p.photoVerified && p.photoUrl && p.photoSource && (
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(p, 'published')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Publier
                  </button>
                )}
                {p.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(p, 'hidden')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 font-semibold"
                  >
                    Masquer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeletePost(p.id)}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-100 text-rose-800 font-semibold"
                >
                  Supprimer
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reports & Moderation Queue */}
      <div className="space-y-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
        <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
          <Flag className="w-4 h-4 text-amber-600" />
          <span>Signalements ouverts sur Découvertes ({openReports.length})</span>
        </h4>
        {openReports.length === 0 ? (
          <p className="text-slate-500">Aucun signalement ouvert pour le moment.</p>
        ) : (
          <div className="space-y-2">
            {openReports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-2"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    {rep.targetType === 'comment' ? 'Commentaire signalé' : 'Publication signalée'} · par{' '}
                    {rep.reporterName}
                  </strong>
                  <span className="font-mono text-slate-500">{rep.createdAtIso.slice(0, 10)}</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">Motif : {rep.reason}</p>
                <div className="flex flex-wrap gap-2">
                  {rep.targetType === 'comment' && rep.commentId && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, 'hide_comment')}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                      >
                        Masquer le commentaire &amp; résoudre
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, 'delete_comment')}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-700 text-white font-semibold"
                      >
                        Supprimer le commentaire
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(rep, 'resolve')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Marquer résolu
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(rep, 'dismiss')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-semibold"
                  >
                    Ignorer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified Stay Reviews Server Moderation & Admin Reply */}
      {adminReviews.length > 0 && (
        <div className="space-y-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <MessageSquareWarning className="w-4 h-4 text-teal-600" />
            <span>Modération serveur des avis « Séjour vérifié » ({adminReviews.length})</span>
          </h4>
          <div className="space-y-2">
            {adminReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {rev.serviceTitle} · {rev.rating}/5 · {rev.authorDisplayName}
                    {rev.isDemoData ? ' [DÉMO ADMIN]' : ' · Séjour vérifié'}
                  </strong>
                  <span className="font-mono uppercase text-slate-500">
                    {rev.moderationStatus}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">« {rev.comment} »</p>
                {rev.providerReply && (
                  <p className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <strong>Réponse ({rev.providerReplyAuthorName || 'Prestataire'}) :</strong>{' '}
                    {rev.providerReply}
                  </p>
                )}
                {!rev.isDemoData && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleModerateServerReview(rev.id, 'approved')}
                        className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approuver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateServerReview(rev.id, 'rejected')}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-100 text-rose-800 font-semibold"
                      >
                        Refuser
                      </button>
                    </div>
                    {rev.moderationStatus === 'approved' && (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={replyDraftByReview[rev.id] || ''}
                          onChange={(e) =>
                            setReplyDraftByReview((p) => ({ ...p, [rev.id]: e.target.value }))
                          }
                          placeholder="Répondre au nom d’AMARO.VOYAGE ou du prestataire..."
                          className="flex-1 min-w-[200px] min-h-[44px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReplyReview(rev.id)}
                          className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#0B192C] text-white font-semibold"
                        >
                          Répondre
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Eye,
  EyeOff,
  Flag,
  Heart,
  MessageCircle,
  Send,
  Share2,
  ShieldAlert,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import type {
  DiscoveryCommentDoc,
  DiscoveryPostDoc,
  DiscoveryReactionType,
  DiscoveryRubric,
  LocaleCode,
  ServiceCategory,
} from '../../types/amaro';
import { authorizedFetch } from '../../lib/apiClient';
import {
  DISCOVERY_ALL_RUBRICS,
  DISCOVERY_RUBRIC_META,
  validateCommunityText,
} from '../../lib/communityModeration';
import { COTE_DIVOIRE_COUNTRY_DEF } from '../../data/coteDivoireCountryDef';

interface DiscoveriesFeedSectionProps {
  locale: LocaleCode;
  isSignedIn: boolean;
  isAdmin: boolean;
  currentUserId?: string;
  onRequireSignIn: () => void;
  onOpenService: (serviceId: string, cityId: string, category: ServiceCategory) => void;
  onNotify?: (msg: string) => void;
}

export const DiscoveriesFeedSection: React.FC<DiscoveriesFeedSectionProps> = ({
  locale,
  isSignedIn,
  isAdmin,
  currentUserId,
  onRequireSignIn,
  onOpenService,
  onNotify,
}) => {
  const isFr = locale !== 'en';
  const [posts, setPosts] = useState<DiscoveryPostDoc[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeRubric, setActiveRubric] = useState<'all' | DiscoveryRubric>('all');
  const [adminShowDemo, setAdminShowDemo] = useState<boolean>(true);
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const [reactingPostId, setReactingPostId] = useState<string | null>(null);
  const [sharingPostId, setSharingPostId] = useState<string | null>(null);

  // Comment drawers per post
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, DiscoveryCommentDoc[]>>({});
  const [loadingCommentsFor, setLoadingCommentsFor] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentFor, setSubmittingCommentFor] = useState<string | null>(null);

  // Reporting inline drawer
  const [reportingTarget, setReportingTarget] = useState<{
    postId: string;
    targetType: 'post' | 'comment';
    commentId?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<string>('');
  const [submittingReport, setSubmittingReport] = useState<boolean>(false);

  const trackedViewsRef = useRef<Set<string>>(new Set());

  const cityNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of COTE_DIVOIRE_COUNTRY_DEF.cities) {
      map[c.id] = c.name;
    }
    return map;
  }, []);

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (isAdmin && adminShowDemo) {
        qs.set('includeDemo', 'true');
      }
      const res = await authorizedFetch(`/api/amaro/discoveries?${qs.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const loaded: DiscoveryPostDoc[] = Array.isArray(data?.posts) ? data.posts : [];
      // Feed displays published posts (and demo posts ONLY when adminShowDemo is true)
      setPosts(
        loaded.filter((p) => p.status === 'published' && (!p.isDemoData || (isAdmin && adminShowDemo)))
      );
    } catch {
      // Fail gracefully without breaking Home Showcase
    } finally {
      setLoading(false);
    }
  }, [isAdmin, adminShowDemo]);

  useEffect(() => {
    void fetchFeed();
  }, [fetchFeed, isSignedIn]);

  // Record authentic views once per card when rendered
  useEffect(() => {
    for (const p of posts) {
      if (p.isDemoData || p.status !== 'published') continue;
      if (trackedViewsRef.current.has(p.id)) continue;
      trackedViewsRef.current.add(p.id);
      void authorizedFetch(`/api/amaro/discoveries/${encodeURIComponent(p.id)}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'view' }),
      }).catch(() => undefined);
    }
  }, [posts]);

  const loadPostComments = useCallback(
    async (postId: string) => {
      setLoadingCommentsFor((prev) => ({ ...prev, [postId]: true }));
      try {
        const qs = isAdmin && adminShowDemo ? '?includeDemo=true' : '';
        const res = await authorizedFetch(
          `/api/amaro/discoveries/${encodeURIComponent(postId)}/comments${qs}`
        );
        if (!res.ok) return;
        const data = await res.json();
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: Array.isArray(data?.comments) ? data.comments : [],
        }));
      } finally {
        setLoadingCommentsFor((prev) => ({ ...prev, [postId]: false }));
      }
    },
    [isAdmin, adminShowDemo]
  );

  const visiblePosts = useMemo(() => {
    return posts.filter((p) => activeRubric === 'all' || p.rubric === activeRubric);
  }, [posts, activeRubric]);

  const demoCount = useMemo(() => posts.filter((p) => p.isDemoData).length, [posts]);

  const handleReact = async (post: DiscoveryPostDoc, type: DiscoveryReactionType) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setReactingPostId(post.id);
    try {
      const res = await authorizedFetch(
        `/api/amaro/discoveries/${encodeURIComponent(post.id)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify?.(data?.error || 'Impossible d’enregistrer votre réaction.');
        return;
      }
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? {
                ...item,
                viewerReaction: data.viewerReaction ?? null,
                likesCount: Number(data.likesCount ?? item.likesCount),
                heartsCount: Number(data.heartsCount ?? item.heartsCount),
              }
            : item
        )
      );
    } finally {
      setReactingPostId(null);
    }
  };

  const handleShare = async (post: DiscoveryPostDoc) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSharingPostId(post.id);
    try {
      const shareUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/?discovery=${encodeURIComponent(post.id)}`
          : '';
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${post.title} — AMARO.VOYAGE`,
            text: post.body,
            url: shareUrl,
          });
        } catch {
          // User cancelled native share sheet or unsupported desktop context
        }
      } else if (typeof navigator !== 'undefined' && navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
      }

      const res = await authorizedFetch(
        `/api/amaro/discoveries/${encodeURIComponent(post.id)}/share`,
        { method: 'POST' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify?.(data?.error || 'Impossible de comptabiliser le partage.');
        return;
      }
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? { ...item, sharesCount: Number(data.sharesCount ?? item.sharesCount) }
            : item
        )
      );
      onNotify?.(
        data.alreadyShared
          ? 'Lien copié ! Votre partage a déjà été compté sur cette publication.'
          : 'Publication partagée et lien prêt à envoyer.'
      );
    } finally {
      setSharingPostId(null);
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    const raw = (commentDrafts[postId] || '').trim();
    const check = validateCommunityText(raw, {
      minLength: 2,
      maxLength: 600,
      fieldLabel: 'Votre commentaire',
      allowUrls: false,
    });
    if (!check.ok) {
      onNotify?.(check.error);
      return;
    }
    setSubmittingCommentFor(postId);
    try {
      const res = await authorizedFetch(
        `/api/amaro/discoveries/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: check.cleaned }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify?.(data?.error || 'Impossible de publier votre commentaire.');
        return;
      }
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      if (data.comment) {
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: [data.comment as DiscoveryCommentDoc, ...(prev[postId] || [])],
        }));
      }
      setPosts((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                commentsCount: Number(data.commentsCount ?? item.commentsCount + 1),
              }
            : item
        )
      );
      onNotify?.('Commentaire publié.');
    } finally {
      setSubmittingCommentFor(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    const res = await authorizedFetch(
      `/api/amaro/discoveries/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotify?.(data?.error || 'Suppression refusée.');
      return;
    }
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
    }));
    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId
          ? { ...item, commentsCount: Math.max(0, item.commentsCount - 1) }
          : item
      )
    );
    onNotify?.('Commentaire supprimé.');
  };

  const handleHideCommentAdmin = async (postId: string, commentId: string) => {
    const res = await authorizedFetch(
      `/api/amaro/admin/discoveries/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/moderate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'hidden' }),
      }
    );
    if (!res.ok) {
      onNotify?.('Impossible de masquer ce commentaire.');
      return;
    }
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: (prev[postId] || []).map((c) =>
        c.id === commentId ? { ...c, moderationStatus: 'hidden' } : c
      ),
    }));
    onNotify?.('Commentaire masqué au public.');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingTarget) return;
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    const check = validateCommunityText(reportReason, {
      minLength: 4,
      maxLength: 400,
      fieldLabel: 'Le motif du signalement',
      allowUrls: false,
    });
    if (!check.ok) {
      onNotify?.(check.error);
      return;
    }
    setSubmittingReport(true);
    try {
      const res = await authorizedFetch(
        `/api/amaro/discoveries/${encodeURIComponent(reportingTarget.postId)}/report`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetType: reportingTarget.targetType,
            commentId: reportingTarget.commentId,
            reason: check.cleaned,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify?.(data?.error || 'Impossible d’envoyer le signalement.');
        return;
      }
      setReportingTarget(null);
      setReportReason('');
      onNotify?.(data.message || 'Signalement transmis à l’administrateur.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleOpenServiceCard = (post: DiscoveryPostDoc) => {
    if (!post.isDemoData && post.status === 'published') {
      void authorizedFetch(`/api/amaro/discoveries/${encodeURIComponent(post.id)}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'service_click' }),
      }).catch(() => undefined);
    }
    onOpenService(post.linkedServiceId, post.cityId, post.category);
  };

  return (
    <section
      id="amaro-discoveries-feed"
      className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16 space-y-6 border-b border-stone-200/80 dark:border-slate-800"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-semibold text-teal-800 dark:text-teal-400">
            AMARO.VOYAGE · Publications officielles Côte d’Ivoire
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            {isFr ? 'Découvertes' : 'Discoveries'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isFr
              ? 'Idées vérifiées, conseils d’arrivée et adresses réelles issues directement du catalogue Côte d’Ivoire. Aucun tarif ni fait inventé.'
              : 'Verified ideas, practical arrival tips, and real listings directly linked to our Ivory Coast catalog.'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs">
            <span className="font-semibold text-amber-950 dark:text-amber-200 px-1.5">
              {adminShowDemo
                ? `Aperçu Admin (${demoCount} démo visible)`
                : 'Aperçu client (sans démo)'}
            </span>
            <button
              type="button"
              onClick={() => setAdminShowDemo((v) => !v)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              {adminShowDemo ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{adminShowDemo ? 'Aperçu client' : 'Voir données démo'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Rubric Filter Segmented Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-stone-200/75 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveRubric('all')}
          className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeRubric === 'all'
              ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Toutes ({posts.length})
        </button>
        {DISCOVERY_ALL_RUBRICS.map((rubricKey) => {
          const meta = DISCOVERY_RUBRIC_META[rubricKey];
          const active = activeRubric === rubricKey;
          return (
            <button
              key={rubricKey}
              type="button"
              onClick={() => setActiveRubric(rubricKey)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {meta.label}
            </button>
          );
        })}
      </div>

      {loading && posts.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-80 rounded-2xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="p-8 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
          <Compass className="w-7 h-7 text-teal-700 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Aucune publication dans cette rubrique pour le moment
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Seules les fiches vérifiées disposant d’une photo authentique sont publiées ici.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visiblePosts.map((post) => {
            const rubricLabel = DISCOVERY_RUBRIC_META[post.rubric]?.label || 'Découverte';
            const cityLabel = cityNameById[post.cityId] || post.cityId;
            const photoFailed = !post.photoUrl || Boolean(failedPhotos[post.id]);
            const commentsOpen = Boolean(openComments[post.id]);
            const postComments = commentsByPost[post.id] || [];
            const likedActive = post.viewerReaction === 'like';
            const heartActive = post.viewerReaction === 'heart';

            return (
              <article
                key={post.id}
                className={`bg-white dark:bg-slate-900 border rounded-2xl overflow-hidden flex flex-col justify-between ${
                  post.isDemoData
                    ? 'border-amber-400 dark:border-amber-600 ring-1 ring-amber-300/60'
                    : 'border-stone-200/90 dark:border-slate-800'
                }`}
              >
                <div>
                  {/* Photo du lieu vérifié */}
                  <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                    {!photoFailed ? (
                      <img
                        src={post.photoUrl}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() =>
                          setFailedPhotos((prev) => ({ ...prev, [post.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B2235] to-[#0F3D36] flex flex-col items-center justify-center p-5 text-center">
                        <Compass className="w-7 h-7 text-amber-300 mb-1.5" />
                        <span className="text-xs font-semibold text-white">{post.title}</span>
                      </div>
                    )}
                    {post.isDemoData && (
                      <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold">
                        DÉMO ADMIN UNIQUEMENT
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2.5">
                    {/* Clean unboxed typographic metadata line */}
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <strong className="text-teal-800 dark:text-teal-400">
                        {post.signature}
                      </strong>
                      <span aria-hidden="true"> · </span>
                      <span>{rubricLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{cityLabel}</span>
                    </p>

                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {post.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {post.body}
                    </p>

                    {post.photoSource && (
                      <p className="text-[11px] text-slate-400 truncate">
                        Source photo : {post.photoSource}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 space-y-3">
                  {/* Direct button to real catalog service sheet */}
                  <button
                    type="button"
                    onClick={() => handleOpenServiceCard(post)}
                    className="w-full min-h-[44px] inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#0B192C] hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Voir la fiche</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  {/* Real Counters & Reactions Row (start at 0) */}
                  <div className="pt-2 border-t border-stone-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={reactingPostId === post.id}
                      onClick={() => void handleReact(post, 'like')}
                      aria-label="J'aime"
                      className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        likedActive
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-400 text-teal-800 dark:text-teal-300'
                          : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${likedActive ? 'fill-current' : ''}`} />
                      <span className="font-mono tabular-nums">{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      disabled={reactingPostId === post.id}
                      onClick={() => void handleReact(post, 'heart')}
                      aria-label="Cœur"
                      className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        heartActive
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-700 dark:text-rose-300'
                          : 'bg-stone-50 dark:bg-slate-950 border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${heartActive ? 'fill-current' : ''}`} />
                      <span className="font-mono tabular-nums">{post.heartsCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !commentsOpen;
                        setOpenComments((prev) => ({ ...prev, [post.id]: next }));
                        if (next && !commentsByPost[post.id]) {
                          void loadPostComments(post.id);
                        }
                      }}
                      aria-label="Commentaires"
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{post.commentsCount}</span>
                    </button>

                    <button
                      type="button"
                      disabled={sharingPostId === post.id}
                      onClick={() => void handleShare(post)}
                      aria-label="Partager"
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{post.sharesCount}</span>
                    </button>

                    {!post.isDemoData && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isSignedIn) {
                            onRequireSignIn();
                            return;
                          }
                          setReportingTarget({ postId: post.id, targetType: 'post' });
                          setReportReason('');
                        }}
                        aria-label="Signaler cette publication"
                        className="min-h-[44px] min-w-[44px] ml-auto inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-amber-700"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Report inline form */}
                  {reportingTarget &&
                    reportingTarget.postId === post.id &&
                    reportingTarget.targetType === 'post' && (
                      <form
                        onSubmit={handleSubmitReport}
                        className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs"
                      >
                        <p className="font-semibold text-amber-950 dark:text-amber-200">
                          Signaler un contenu inexact ou inapproprié
                        </p>
                        <input
                          type="text"
                          required
                          minLength={4}
                          maxLength={350}
                          value={reportReason}
                          onChange={(e) => setReportReason(e.target.value)}
                          placeholder="Précisez le motif..."
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={submittingReport}
                            className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-600 text-white font-semibold"
                          >
                            {submittingReport ? 'Envoi...' : 'Envoyer'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportingTarget(null)}
                            className="min-h-[44px] px-3 py-2 text-slate-600"
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    )}

                  {/* Comments Drawer */}
                  {commentsOpen && (
                    <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-950 border border-stone-200 dark:border-slate-800 space-y-3 text-xs">
                      {loadingCommentsFor[post.id] ? (
                        <p className="text-slate-500">Chargement des commentaires...</p>
                      ) : postComments.length === 0 ? (
                        <p className="text-slate-500">Aucun commentaire pour l’instant (0).</p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {postComments.map((c) => {
                            const canDeleteComment = Boolean(
                              isAdmin || (currentUserId && c.authorId === currentUserId)
                            );
                            return (
                              <div
                                key={c.id}
                                className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-slate-900 dark:text-white truncate">
                                    {c.authorName}
                                    {c.moderationStatus === 'hidden' ? ' · [Masqué]' : ''}
                                  </strong>
                                  <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                                    {c.createdAtIso.slice(0, 10)}
                                  </span>
                                </div>
                                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {c.text}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                                  {isAdmin && c.moderationStatus !== 'hidden' && !c.isDemoData && (
                                    <button
                                      type="button"
                                      onClick={() => void handleHideCommentAdmin(post.id, c.id)}
                                      className="text-amber-700 hover:underline font-semibold inline-flex items-center gap-1"
                                    >
                                      <ShieldAlert className="w-3 h-3" />
                                      <span>Masquer</span>
                                    </button>
                                  )}
                                  {canDeleteComment && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteComment(post.id, c.id)}
                                      className="text-rose-700 hover:underline font-semibold inline-flex items-center gap-1"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Supprimer</span>
                                    </button>
                                  )}
                                  {!canDeleteComment && !c.isDemoData && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!isSignedIn) {
                                          onRequireSignIn();
                                          return;
                                        }
                                        setReportingTarget({
                                          postId: post.id,
                                          targetType: 'comment',
                                          commentId: c.id,
                                        });
                                        setReportReason('');
                                      }}
                                      className="text-slate-500 hover:text-amber-700 inline-flex items-center gap-1"
                                    >
                                      <Flag className="w-3 h-3" />
                                      <span>Signaler</span>
                                    </button>
                                  )}
                                </div>

                                {reportingTarget &&
                                  reportingTarget.postId === post.id &&
                                  reportingTarget.targetType === 'comment' &&
                                  reportingTarget.commentId === c.id && (
                                    <form
                                      onSubmit={handleSubmitReport}
                                      className="mt-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 space-y-1.5"
                                    >
                                      <input
                                        type="text"
                                        required
                                        minLength={4}
                                        maxLength={350}
                                        value={reportReason}
                                        onChange={(e) => setReportReason(e.target.value)}
                                        placeholder="Motif du signalement..."
                                        className="w-full min-h-[38px] px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-amber-300 text-xs"
                                      />
                                      <div className="flex gap-2">
                                        <button
                                          type="submit"
                                          disabled={submittingReport}
                                          className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold"
                                        >
                                          Envoyer
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setReportingTarget(null)}
                                          className="px-2 py-1 text-slate-500"
                                        >
                                          Annuler
                                        </button>
                                      </div>
                                    </form>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAddComment(post.id);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          maxLength={600}
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          placeholder={
                            isSignedIn
                              ? 'Écrire un commentaire...'
                              : 'Connectez-vous pour commenter...'
                          }
                          className="flex-1 min-h-[44px] px-3 py-2 bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 rounded-xl text-xs"
                        />
                        <button
                          type="submit"
                          disabled={submittingCommentFor === post.id}
                          className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0B192C] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{submittingCommentFor === post.id ? '...' : 'Envoyer'}</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

import crypto from 'crypto';
import type {
  NotificationChannelType,
  NotificationDeliveryStatus,
  NotificationDispatchDoc,
} from '../types/amaro';
import { redactSecrets } from './securityMiddleware';

export interface NotificationChannelDiagnostic {
  configured: boolean;
  status: 'active' | 'configured' | 'channel_unconfigured';
  providerMode: string;
}

export interface NotificationChannelsDiagnosticsMap {
  in_app: NotificationChannelDiagnostic;
  email: NotificationChannelDiagnostic;
  sms: NotificationChannelDiagnostic;
  whatsapp: NotificationChannelDiagnostic;
}

export interface RecipientNotificationContact {
  email?: string;
  phone?: string;
  whatsapp?: string;
  muteNonEssential?: boolean;
  notifyEmail?: boolean;
  notifySms?: boolean;
  notifyWhatsapp?: boolean;
}

export interface NotificationDispatchHookPayload {
  channel: 'email' | 'sms' | 'whatsapp';
  recipientId: string;
  recipientRole: 'client' | 'provider' | 'admin';
  destination: string;
  kind: 'reservation' | 'payment' | 'alternative' | 'system';
  title: string;
  body: string;
  ctaUrl?: string;
  reservationId?: string;
  folderId?: string;
}

export type NotificationDispatchHook = (
  payload: NotificationDispatchHookPayload
) => Promise<{ ok: boolean; errorDetail?: string }>;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0') return true;
  if (h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h.startsWith('127.') || h.startsWith('10.') || h.startsWith('169.254.')) return true;
  if (h.startsWith('192.168.')) return true;
  const m172 = /^172\.(\d{1,3})\./.exec(h);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function isSafeExternalHttpsUrl(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolvePublicAppUrl(): string {
  const raw = String(process.env.APP_URL || '').trim();
  if (raw && /^https?:\/\//i.test(raw) && !/MY_APP_URL/i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return 'https://amaro.voyage';
}

export function maskContactForAudit(
  channel: NotificationChannelType,
  destination?: string
): string {
  const clean = String(destination || '').trim();
  if (!clean) return '';
  if (channel === 'email') {
    const parts = clean.split('@');
    if (parts.length === 2 && parts[0].length > 0) {
      return `${parts[0].slice(0, 2)}***@${parts[1]}`;
    }
    return '***@***';
  }
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-2)}`;
}

export function getNotificationChannelDiagnostics(
  hook?: NotificationDispatchHook
): NotificationChannelsDiagnosticsMap {
  if (typeof hook === 'function') {
    return {
      in_app: { configured: true, status: 'active', providerMode: 'firestore_realtime' },
      email: { configured: true, status: 'configured', providerMode: 'custom_hook' },
      sms: { configured: true, status: 'configured', providerMode: 'custom_hook' },
      whatsapp: { configured: true, status: 'configured', providerMode: 'custom_hook' },
    };
  }

  const smtpKey = String(process.env.SMTP_API_KEY || '').trim();
  const smtpWebhook = isSafeExternalHttpsUrl(process.env.SMTP_WEBHOOK_URL);
  const emailMode = smtpWebhook
    ? 'https_webhook'
    : smtpKey.startsWith('xkeysib-')
    ? 'brevo_api'
    : smtpKey.startsWith('re_')
    ? 'resend_api'
    : smtpKey
    ? 'smtp_key_configured'
    : 'unconfigured';
  const emailConfigured = Boolean(smtpWebhook || smtpKey);

  const smsKey = String(process.env.SMS_API_KEY || '').trim();
  const smsWebhook = isSafeExternalHttpsUrl(process.env.SMS_WEBHOOK_URL);
  const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioFrom = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  const smsMode = smsWebhook
    ? 'https_webhook'
    : twilioSid && smsKey && twilioFrom
    ? 'twilio_api'
    : smsKey
    ? 'sms_key_configured'
    : 'unconfigured';
  const smsConfigured = Boolean(smsWebhook || smsKey);

  const waKey = String(process.env.WHATSAPP_API_KEY || '').trim();
  const waWebhook = isSafeExternalHttpsUrl(process.env.WHATSAPP_WEBHOOK_URL);
  const waPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const waMode = waWebhook
    ? 'https_webhook'
    : waKey && waPhoneId
    ? 'meta_cloud_api'
    : waKey
    ? 'whatsapp_key_configured'
    : 'unconfigured';
  const waConfigured = Boolean(waWebhook || waKey);

  return {
    in_app: { configured: true, status: 'active', providerMode: 'firestore_realtime' },
    email: {
      configured: emailConfigured,
      status: emailConfigured ? 'configured' : 'channel_unconfigured',
      providerMode: emailMode,
    },
    sms: {
      configured: smsConfigured,
      status: smsConfigured ? 'configured' : 'channel_unconfigured',
      providerMode: smsMode,
    },
    whatsapp: {
      configured: waConfigured,
      status: waConfigured ? 'configured' : 'channel_unconfigured',
      providerMode: waMode,
    },
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailHtml(params: {
  title: string;
  body: string;
  ctaUrl: string;
  recipientRole: 'client' | 'provider' | 'admin';
}): string {
  const roleLabel =
    params.recipientRole === 'provider'
      ? 'Espace Partenaire AMARO'
      : params.recipientRole === 'admin'
      ? 'Console Coordination AMARO'
      : 'Votre Dossier de Voyage AMARO';
  return [
    '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;">',
    '  <div style="background:#0B192C;color:#ffffff;padding:16px 20px;border-radius:12px 12px 0 0;font-weight:700;font-size:15px;">',
    '    AMARO.VOYAGE <span style="font-weight:400;color:#cbd5e1;font-size:12px;">· ' +
      escapeHtml(roleLabel) +
      '</span>',
    '  </div>',
    '  <div style="background:#ffffff;border:1px solid #e2e8f0;border-top:none;padding:20px;border-radius:0 0 12px 12px;">',
    `    <h2 style="margin:0 0 10px 0;font-size:17px;color:#0f172a;">${escapeHtml(params.title)}</h2>`,
    `    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.55;color:#334155;">${escapeHtml(params.body)}</p>`,
    `    <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:11px 18px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;">Ouvrir mon espace AMARO</a>`,
    '    <p style="margin:18px 0 0 0;font-size:11px;color:#64748b;">Notification transactionnelle automatique AMARO.VOYAGE — Ne répondez pas directement si votre espace client est disponible.</p>',
    '  </div>',
    '</div>',
  ].join('\n');
}

function normalizePhoneForTransport(raw: string): string {
  const clean = String(raw || '').replace(/[\s\-\(\)\.]/g, '').trim();
  if (!clean) return '';
  if (clean.startsWith('00')) return `+${clean.slice(2)}`;
  return clean;
}

export async function sendExternalChannelMessage(params: {
  channel: 'email' | 'sms' | 'whatsapp';
  recipientId: string;
  recipientRole: 'client' | 'provider' | 'admin';
  destination: string;
  kind: 'reservation' | 'payment' | 'alternative' | 'system';
  title: string;
  body: string;
  reservationId?: string;
  folderId?: string;
  ctaPath?: string;
  hook?: NotificationDispatchHook;
  fetcher?: typeof fetch;
}): Promise<{ status: NotificationDeliveryStatus; summary: string; errorDetail?: string }> {
  const fetchFn = params.fetcher || fetch;
  const appUrl = resolvePublicAppUrl();
  const ctaUrl = params.ctaPath
    ? `${appUrl}${params.ctaPath.startsWith('/') ? '' : '/'}${params.ctaPath}`
    : appUrl;

  if (typeof params.hook === 'function') {
    try {
      const res = await params.hook({
        channel: params.channel,
        recipientId: params.recipientId,
        recipientRole: params.recipientRole,
        destination: params.destination,
        kind: params.kind,
        title: params.title,
        body: params.body,
        ctaUrl,
        reservationId: params.reservationId,
        folderId: params.folderId,
      });
      const masked = maskContactForAudit(params.channel, params.destination);
      if (res.ok) {
        return {
          status: 'sent',
          summary: `Transmis (${params.channel.toUpperCase()}) vers ${masked || 'destinataire'}`,
        };
      }
      return {
        status: 'failed',
        summary: `Échec envoi ${params.channel.toUpperCase()} vers ${masked || 'destinataire'}`,
        errorDetail: String(res.errorDetail || 'Transport hook returned failure').slice(0, 380),
      };
    } catch (err) {
      return {
        status: 'failed',
        summary: `Erreur technique d’envoi ${params.channel.toUpperCase()}`,
        errorDetail: redactSecrets(err).slice(0, 380),
      };
    }
  }

  const diagnostics = getNotificationChannelDiagnostics();
  const diag = diagnostics[params.channel];
  if (!diag.configured) {
    return {
      status: 'channel_unconfigured',
      summary: `Canal ${params.channel.toUpperCase()} non configuré côté serveur`,
      errorDetail: `Variable d’environnement ${params.channel.toUpperCase()} manquante.`,
    };
  }

  const dest =
    params.channel === 'email'
      ? String(params.destination || '').trim()
      : normalizePhoneForTransport(params.destination);

  if (!dest) {
    return {
      status: 'failed',
      summary: `Coordonnée ${params.channel.toUpperCase()} absente pour le destinataire`,
      errorDetail: `Aucune adresse/numéro ${params.channel} renseigné sur le profil cible.`,
    };
  }

  const masked = maskContactForAudit(params.channel, dest);

  try {
    if (params.channel === 'email') {
      const webhookUrl = isSafeExternalHttpsUrl(process.env.SMTP_WEBHOOK_URL);
      const apiKey = String(process.env.SMTP_API_KEY || '').trim();
      const fromEmail =
        String(process.env.SMTP_FROM_EMAIL || '').trim() || 'AMARO.VOYAGE <no-reply@amaro.voyage>';
      const html = buildEmailHtml({
        title: params.title,
        body: params.body,
        ctaUrl,
        recipientRole: params.recipientRole,
      });

      if (webhookUrl) {
        const res = await fetchFn(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            channel: 'email',
            from: fromEmail,
            to: dest,
            subject: `[AMARO.VOYAGE] ${params.title}`,
            text: `${params.title}\n\n${params.body}\n\nAccéder à AMARO : ${ctaUrl}`,
            html,
            kind: params.kind,
            recipientRole: params.recipientRole,
            reservationId: params.reservationId || '',
            folderId: params.folderId || '',
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          return {
            status: 'failed',
            summary: `Refus webhook e-mail (HTTP ${res.status}) vers ${masked}`,
            errorDetail: `HTTP ${res.status}`,
          };
        }
        return { status: 'sent', summary: `E-mail transmis à ${masked}` };
      }

      if (apiKey.startsWith('xkeysib-')) {
        const senderMatch = /^(.*)<([^>]+)>$/.exec(fromEmail);
        const senderName = senderMatch ? senderMatch[1].trim().replace(/^["']|["']$/g, '') || 'AMARO.VOYAGE' : 'AMARO.VOYAGE';
        const senderAddr = senderMatch ? senderMatch[2].trim() : fromEmail;
        const res = await fetchFn('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderAddr },
            to: [{ email: dest }],
            subject: `[AMARO.VOYAGE] ${params.title}`,
            textContent: `${params.title}\n\n${params.body}\n\nAccéder à AMARO : ${ctaUrl}`,
            htmlContent: html,
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          return {
            status: 'failed',
            summary: `Échec API Brevo (HTTP ${res.status}) vers ${masked}`,
            errorDetail: redactSecrets(errText || `HTTP ${res.status}`).slice(0, 360),
          };
        }
        return { status: 'sent', summary: `E-mail transmis via Brevo à ${masked}` };
      }

      if (apiKey.startsWith('re_')) {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [dest],
            subject: `[AMARO.VOYAGE] ${params.title}`,
            text: `${params.title}\n\n${params.body}\n\nAccéder à AMARO : ${ctaUrl}`,
            html,
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          return {
            status: 'failed',
            summary: `Échec API e-mail (HTTP ${res.status}) vers ${masked}`,
            errorDetail: redactSecrets(errText || `HTTP ${res.status}`).slice(0, 360),
          };
        }
        return { status: 'sent', summary: `E-mail transmis à ${masked}` };
      }

      return {
        status: 'channel_unconfigured',
        summary: 'Clé SMTP détectée sans SMTP_WEBHOOK_URL HTTPS ni fournisseur REST Brevo (xkeysib-...) / Resend (re_...)',
        errorDetail: 'Configurez SMTP_WEBHOOK_URL (https://), Brevo (xkeysib-...) ou Resend (re_...).',
      };
    }

    if (params.channel === 'whatsapp') {
      const webhookUrl = isSafeExternalHttpsUrl(process.env.WHATSAPP_WEBHOOK_URL);
      const apiKey = String(process.env.WHATSAPP_API_KEY || '').trim();
      const phoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      const textMsg = `*AMARO.VOYAGE — ${params.title}*\n${params.body}\n\nSuivi : ${ctaUrl}`;

      if (webhookUrl) {
        const res = await fetchFn(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            channel: 'whatsapp',
            to: dest,
            message: textMsg,
            title: params.title,
            body: params.body,
            ctaUrl,
            kind: params.kind,
            recipientRole: params.recipientRole,
            reservationId: params.reservationId || '',
            folderId: params.folderId || '',
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          return {
            status: 'failed',
            summary: `Refus webhook WhatsApp (HTTP ${res.status}) vers ${masked}`,
            errorDetail: `HTTP ${res.status}`,
          };
        }
        return { status: 'sent', summary: `Message WhatsApp transmis à ${masked}` };
      }

      if (apiKey && phoneId) {
        const waTo = dest.replace(/^\+/, '');
        const res = await fetchFn(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: waTo,
              type: 'text',
              text: { preview_url: false, body: textMsg.slice(0, 1024) },
            }),
            signal: AbortSignal.timeout(7000),
          }
        );
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          return {
            status: 'failed',
            summary: `Échec Meta WhatsApp API (HTTP ${res.status}) vers ${masked}`,
            errorDetail: redactSecrets(errText || `HTTP ${res.status}`).slice(0, 360),
          };
        }
        return { status: 'sent', summary: `Message WhatsApp transmis à ${masked}` };
      }

      return {
        status: 'channel_unconfigured',
        summary: 'Clé WhatsApp sans WHATSAPP_WEBHOOK_URL HTTPS ni WHATSAPP_PHONE_NUMBER_ID Meta',
        errorDetail:
          'Configurez WHATSAPP_WEBHOOK_URL (https://) ou WHATSAPP_PHONE_NUMBER_ID.',
      };
    }

    // SMS channel
    const smsWebhook = isSafeExternalHttpsUrl(process.env.SMS_WEBHOOK_URL);
    const smsKey = String(process.env.SMS_API_KEY || '').trim();
    const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twilioFrom = String(process.env.TWILIO_FROM_NUMBER || '').trim();
    const smsBody = `AMARO.VOYAGE: ${params.title} — ${params.body}`.slice(0, 310);

    if (smsWebhook) {
      const res = await fetchFn(smsWebhook, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(smsKey ? { Authorization: `Bearer ${smsKey}` } : {}),
        },
        body: JSON.stringify({
          channel: 'sms',
          to: dest,
          message: smsBody,
          kind: params.kind,
          recipientRole: params.recipientRole,
          reservationId: params.reservationId || '',
          folderId: params.folderId || '',
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        return {
          status: 'failed',
          summary: `Refus webhook SMS (HTTP ${res.status}) vers ${masked}`,
          errorDetail: `HTTP ${res.status}`,
        };
      }
      return { status: 'sent', summary: `SMS transmis à ${masked}` };
    }

    if (twilioSid && smsKey && twilioFrom) {
      const authHeader = Buffer.from(`${twilioSid}:${smsKey}`).toString('base64');
      const form = new URLSearchParams({
        To: dest,
        From: twilioFrom,
        Body: smsBody,
      });
      const res = await fetchFn(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: 'failed',
          summary: `Échec API SMS Twilio (HTTP ${res.status}) vers ${masked}`,
          errorDetail: redactSecrets(errText || `HTTP ${res.status}`).slice(0, 360),
        };
      }
      return { status: 'sent', summary: `SMS transmis à ${masked}` };
    }

    return {
      status: 'channel_unconfigured',
      summary: 'Clé SMS sans SMS_WEBHOOK_URL HTTPS ni TWILIO_ACCOUNT_SID + TWILIO_FROM_NUMBER',
      errorDetail: 'Configurez SMS_WEBHOOK_URL (https://) ou Twilio.',
    };
  } catch (err) {
    return {
      status: 'failed',
      summary: `Erreur réseau lors de l’envoi ${params.channel.toUpperCase()} vers ${masked}`,
      errorDetail: redactSecrets(err).slice(0, 360),
    };
  }
}

export async function dispatchMultiChannelEvent(params: {
  eventKey: string;
  recipientId: string;
  recipientRole: 'client' | 'provider' | 'admin';
  senderId?: string;
  reservationId?: string;
  folderId?: string;
  kind: 'reservation' | 'payment' | 'alternative' | 'system';
  title: string;
  body: string;
  ctaPath?: string;
  contact: RecipientNotificationContact;
  hook?: NotificationDispatchHook;
  fetcher?: typeof fetch;
  recordDispatches?: (dispatches: NotificationDispatchDoc[]) => Promise<void>;
  writeInAppNotification?: (doc: {
    id: string;
    recipientId: string;
    senderId: string;
    kind: 'reservation' | 'payment' | 'alternative' | 'system';
    title: string;
    body: string;
  }) => Promise<void>;
  skipInAppDocWrite?: boolean;
}): Promise<{
  dispatches: NotificationDispatchDoc[];
  sentChannels: NotificationChannelType[];
  failedChannels: NotificationChannelType[];
}> {
  const nowIso = new Date().toISOString();
  const safeKey = crypto
    .createHash('sha256')
    .update(`${params.eventKey}|${params.recipientId}`)
    .digest('hex')
    .slice(0, 14);

  const dispatches: NotificationDispatchDoc[] = [];
  const sentChannels: NotificationChannelType[] = [];
  const failedChannels: NotificationChannelType[] = [];

  if (!params.skipInAppDocWrite && params.writeInAppNotification) {
    try {
      await params.writeInAppNotification({
        id: `notif-ev-${safeKey}`,
        recipientId: params.recipientId,
        senderId: params.senderId || 'amaro_system',
        kind: params.kind,
        title: params.title.slice(0, 155),
        body: params.body.slice(0, 780),
      });
    } catch {
      // Non-blocking
    }
  }

  dispatches.push({
    id: `nd-app-${safeKey}`,
    recipientId: params.recipientId,
    reservationId: params.reservationId || '',
    folderId: params.folderId || '',
    channel: 'in_app',
    status: 'sent',
    title: params.title.slice(0, 155),
    summary: params.body.slice(0, 480),
    createdAtIso: nowIso,
  });
  sentChannels.push('in_app');

  const isNonEssential = params.kind === 'system';
  const mutedNonEssential = Boolean(params.contact.muteNonEssential && isNonEssential);

  const externalTargets: Array<{
    channel: 'email' | 'sms' | 'whatsapp';
    enabled: boolean;
    destination: string;
    shortPrefix: string;
  }> = [
    {
      channel: 'email',
      enabled: params.contact.notifyEmail !== false && !mutedNonEssential,
      destination: String(params.contact.email || '').trim(),
      shortPrefix: 'mail',
    },
    {
      channel: 'sms',
      enabled: params.contact.notifySms !== false && !mutedNonEssential,
      destination: String(params.contact.phone || params.contact.whatsapp || '').trim(),
      shortPrefix: 'sms',
    },
    {
      channel: 'whatsapp',
      enabled: params.contact.notifyWhatsapp !== false && !mutedNonEssential,
      destination: String(params.contact.whatsapp || params.contact.phone || '').trim(),
      shortPrefix: 'wa',
    },
  ];

  const externalResults = await Promise.all(
    externalTargets.map(async (target) => {
      if (!target.enabled) {
        return {
          channel: target.channel,
          dispatch: {
            id: `nd-${target.shortPrefix}-${safeKey}`,
            recipientId: params.recipientId,
            reservationId: params.reservationId || '',
            folderId: params.folderId || '',
            channel: target.channel,
            status: 'created' as NotificationDeliveryStatus,
            title: `${params.title}`.slice(0, 155),
            summary: mutedNonEssential
              ? 'Envoi externe suspendu (mode calme actif)'
              : `Canal ${target.channel} désactivé dans les préférences utilisateur`,
            createdAtIso: nowIso,
          },
        };
      }

      const result = await sendExternalChannelMessage({
        channel: target.channel,
        recipientId: params.recipientId,
        recipientRole: params.recipientRole,
        destination: target.destination,
        kind: params.kind,
        title: params.title,
        body: params.body,
        reservationId: params.reservationId,
        folderId: params.folderId,
        ctaPath: params.ctaPath,
        hook: params.hook,
        fetcher: params.fetcher,
      });

      return {
        channel: target.channel,
        dispatch: {
          id: `nd-${target.shortPrefix}-${safeKey}`,
          recipientId: params.recipientId,
          reservationId: params.reservationId || '',
          folderId: params.folderId || '',
          channel: target.channel,
          status: result.status,
          title: params.title.slice(0, 155),
          summary: result.summary.slice(0, 480),
          ...(result.errorDetail ? { errorDetail: result.errorDetail.slice(0, 380) } : {}),
          createdAtIso: nowIso,
        },
      };
    })
  );

  for (const item of externalResults) {
    dispatches.push(item.dispatch);
    if (item.dispatch.status === 'sent') sentChannels.push(item.channel);
    if (item.dispatch.status === 'failed') failedChannels.push(item.channel);
  }

  if (params.recordDispatches) {
    await params.recordDispatches(dispatches);
  }

  return { dispatches, sentChannels, failedChannels };
}

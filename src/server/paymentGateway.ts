import crypto from 'crypto';
import type {
  CurrencyCode,
  PaymentGatewayProviderId,
  ServiceCategory,
} from '../types/amaro';

export const SUPPORTED_PAYMENT_GATEWAY_PROVIDERS: PaymentGatewayProviderId[] = [
  'paystack',
  'cinetpay',
  'fedapay',
  'stripe',
  'custom_hmac',
];

export interface PaymentGatewayDiagnostics {
  configured: boolean;
  provider: string;
  webhookSecretConfigured: boolean;
  supportedProviders: PaymentGatewayProviderId[];
  manualFallbackActive: boolean;
}

export interface PaymentCheckoutRequest {
  provider: PaymentGatewayProviderId;
  reference: string;
  amount: number;
  currency: CurrencyCode;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  title: string;
  returnUrl: string;
  notifyUrl: string;
  metadata: Record<string, string>;
}

export interface PaymentCheckoutResult {
  checkoutUrl: string;
  checkoutId: string;
}

export type PaymentCheckoutHook = (
  params: PaymentCheckoutRequest
) => Promise<PaymentCheckoutResult>;

export interface VerifiedWebhookEvent {
  valid: boolean;
  reason?: string;
  provider: PaymentGatewayProviderId;
  eventId: string;
  reference: string;
  checkoutId: string;
  status: 'succeeded' | 'failed';
  amount: number;
  currency: string;
  gatewayRef: string;
}

export function isSupportedGatewayProvider(
  value: string
): value is PaymentGatewayProviderId {
  return SUPPORTED_PAYMENT_GATEWAY_PROVIDERS.includes(
    value as PaymentGatewayProviderId
  );
}

export function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Block loopback / private IPv4 & IPv6 literals against SSRF
  if (
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    /^10\./.test(host) ||
    /^127\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc00:/i.test(host) ||
    /^fd[0-9a-f]{2}:/i.test(host)
  ) {
    return false;
  }
  return true;
}

export function resolveConfiguredGatewayProvider(): PaymentGatewayProviderId | null {
  const raw = String(process.env.PAYMENT_GATEWAY_PROVIDER || '')
    .trim()
    .toLowerCase();
  if (!raw || !isSupportedGatewayProvider(raw)) return null;
  return raw;
}

export function resolveGatewayWebhookSecret(): string {
  return String(process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET || '').trim();
}

export function getPaymentGatewayDiagnostics(
  hook?: PaymentCheckoutHook
): PaymentGatewayDiagnostics {
  const envProvider = resolveConfiguredGatewayProvider();
  const apiKey = String(process.env.PAYMENT_GATEWAY_API_KEY || '').trim();
  const siteId = String(process.env.PAYMENT_GATEWAY_SITE_ID || '').trim();
  const customUrl = String(process.env.PAYMENT_GATEWAY_CHECKOUT_URL || '').trim();
  const webhookSecretConfigured = Boolean(resolveGatewayWebhookSecret());

  let envReady = false;
  if (envProvider === 'cinetpay') {
    envReady = Boolean(apiKey && siteId);
  } else if (envProvider === 'custom_hmac') {
    envReady = Boolean(apiKey && isSafeExternalHttpsUrl(customUrl));
  } else if (envProvider) {
    envReady = Boolean(apiKey);
  }

  const hookConfigured = typeof hook === 'function';
  const configured = envReady || hookConfigured;
  const activeProvider = envProvider || (hookConfigured ? 'custom_hmac' : '');

  return {
    configured,
    provider: activeProvider,
    webhookSecretConfigured,
    supportedProviders: [...SUPPORTED_PAYMENT_GATEWAY_PROVIDERS],
    manualFallbackActive: !configured,
  };
}

function timingSafeHexEqual(providedHex: string, expectedHex: string): boolean {
  const cleanA = String(providedHex || '').trim().toLowerCase();
  const cleanB = String(expectedHex || '').trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
  if (!/^[0-9a-f]+$/.test(cleanA) || !/^[0-9a-f]+$/.test(cleanB)) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
}

export function buildDeterministicReceiptSnapshot(params: {
  reservationId: string;
  folderId: string;
  clientId: string;
  serviceId: string;
  serviceTitle: string;
  category: ServiceCategory | string;
  cityId: string;
  providerId: string;
  scheduledDate: string;
  scheduledTime: string;
  participants: number;
  providerPrice: number;
  amaroFee: number;
  taxAmount: number;
  totalAmount: number;
  currency: CurrencyCode | string;
  status: string;
  paymentStatus: string;
  issuedAt: string;
}) {
  const digest = crypto
    .createHash('sha256')
    .update(
      `AMARO-RECEIPT|${params.reservationId}|${params.clientId}|${params.totalAmount || 0}|${params.currency || 'XOF'}`
    )
    .digest('hex')
    .toUpperCase();

  const receiptNumber = `AMR-REC-${String(params.scheduledDate || '')
    .replace(/-/g, '')
    .slice(0, 8)}-${digest.slice(0, 8)}`;

  return {
    receiptNumber,
    verificationCode: digest.slice(0, 16),
    reservationId: params.reservationId,
    folderId: params.folderId,
    serviceId: params.serviceId,
    serviceTitle: params.serviceTitle,
    category: params.category,
    cityId: params.cityId,
    providerId: params.providerId,
    scheduledDate: params.scheduledDate,
    scheduledTime: params.scheduledTime,
    participants: params.participants ?? 1,
    providerPrice: params.providerPrice ?? 0,
    amaroFee: params.amaroFee ?? 0,
    taxAmount: params.taxAmount ?? 0,
    totalAmount: params.totalAmount ?? 0,
    currency: params.currency || 'XOF',
    status: params.status,
    paymentStatus: params.paymentStatus,
    issuedAt: params.issuedAt || new Date().toISOString(),
    conditionsSummary:
      'Document électronique officiel AMARO attestant la confirmation d’encaissement associé à ce dossier de voyage. Conditions d’annulation ou de report selon le règlement prestataire et le statut de la réservation.',
  };
}

export async function initiateGatewayCheckout(
  req: PaymentCheckoutRequest,
  hook?: PaymentCheckoutHook
): Promise<PaymentCheckoutResult> {
  if (typeof hook === 'function') {
    return hook(req);
  }

  const apiKey = String(process.env.PAYMENT_GATEWAY_API_KEY || '').trim();
  const siteId = String(process.env.PAYMENT_GATEWAY_SITE_ID || '').trim();
  const customCheckoutUrl = String(process.env.PAYMENT_GATEWAY_CHECKOUT_URL || '').trim();

  if (!apiKey) {
    throw new Error('Passerelle de paiement non configurée côté serveur.');
  }

  if (req.provider === 'paystack') {
    const unitMultiplier = req.currency === 'XOF' ? 100 : 100;
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: req.customerEmail || 'voyageur@amaro.voyage',
        amount: Math.round(req.amount * unitMultiplier),
        currency: req.currency,
        reference: req.reference,
        callback_url: req.returnUrl,
        metadata: req.metadata,
      }),
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.status || !data?.data?.authorization_url) {
      throw new Error(data?.message || 'Initialisation Paystack refusée.');
    }
    return {
      checkoutUrl: String(data.data.authorization_url),
      checkoutId: String(data.data.access_code || data.data.reference || req.reference),
    };
  }

  if (req.provider === 'cinetpay') {
    if (!siteId) {
      throw new Error('Identifiant site CinetPay (PAYMENT_GATEWAY_SITE_ID) manquant.');
    }
    const response = await fetch('https://api-checkout.cinetpay.com/v2/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apikey: apiKey,
        site_id: siteId,
        transaction_id: req.reference,
        amount: Math.round(req.amount),
        currency: req.currency,
        description: req.title.slice(0, 120),
        return_url: req.returnUrl,
        notify_url: req.notifyUrl,
        customer_name: req.customerName || 'Voyageur AMARO',
        customer_email: req.customerEmail || 'voyageur@amaro.voyage',
        customer_phone_number: req.customerPhone || '',
        channels: 'ALL',
        metadata: JSON.stringify(req.metadata),
      }),
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.data?.payment_url) {
      throw new Error(data?.description || data?.message || 'Initialisation CinetPay refusée.');
    }
    return {
      checkoutUrl: String(data.data.payment_url),
      checkoutId: String(data.data.payment_token || req.reference),
    };
  }

  if (req.provider === 'fedapay') {
    const response = await fetch('https://api.fedapay.com/v1/transactions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description: req.title.slice(0, 140),
        amount: Math.round(req.amount),
        currency: { iso: req.currency },
        callback_url: req.returnUrl,
        custom_metadata: { ...req.metadata, reference: req.reference },
      }),
    });
    const data: any = await response.json().catch(() => ({}));
    const tx = data?.['v1/transaction'] || data?.transaction || data;
    const txId = tx?.id ? String(tx.id) : '';
    if (!response.ok || !txId) {
      throw new Error(data?.message || 'Création transaction FedaPay refusée.');
    }
    const tokenRes = await fetch(`https://api.fedapay.com/v1/transactions/${encodeURIComponent(txId)}/token`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    const tokenData: any = await tokenRes.json().catch(() => ({}));
    const url = tokenData?.url || tx?.payment_url || '';
    if (!tokenRes.ok || !url) {
      throw new Error('Génération du lien de paiement FedaPay impossible.');
    }
    return {
      checkoutUrl: String(url),
      checkoutId: txId,
    };
  }

  if (req.provider === 'stripe') {
    const isZeroDecimal = req.currency === 'XOF';
    const unitAmount = isZeroDecimal ? Math.round(req.amount) : Math.round(req.amount * 100);
    const body = new URLSearchParams();
    body.set('mode', 'payment');
    body.set('client_reference_id', req.reference);
    body.set('success_url', req.returnUrl);
    body.set('cancel_url', req.returnUrl);
    body.set('customer_email', req.customerEmail || 'voyageur@amaro.voyage');
    body.set('line_items[0][price_data][currency]', req.currency.toLowerCase());
    body.set('line_items[0][price_data][unit_amount]', String(unitAmount));
    body.set('line_items[0][price_data][product_data][name]', req.title.slice(0, 120));
    body.set('line_items[0][quantity]', '1');
    body.set('metadata[reference]', req.reference);

    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.url) {
      throw new Error(data?.error?.message || 'Création session Stripe refusée.');
    }
    return {
      checkoutUrl: String(data.url),
      checkoutId: String(data.id || req.reference),
    };
  }

  // custom_hmac
  if (!isSafeExternalHttpsUrl(customCheckoutUrl)) {
    throw new Error(
      'URL PAYMENT_GATEWAY_CHECKOUT_URL invalide ou non sécurisée (HTTPS public requis).'
    );
  }
  const payloadStr = JSON.stringify({
    reference: req.reference,
    amount: req.amount,
    currency: req.currency,
    customerEmail: req.customerEmail,
    customerName: req.customerName,
    customerPhone: req.customerPhone || '',
    title: req.title,
    returnUrl: req.returnUrl,
    notifyUrl: req.notifyUrl,
    metadata: req.metadata,
  });
  const sig = crypto.createHmac('sha256', apiKey).update(payloadStr, 'utf8').digest('hex');
  const response = await fetch(customCheckoutUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-amaro-signature': sig,
    },
    body: payloadStr,
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !data?.checkoutUrl) {
    throw new Error(data?.error || 'Création du paiement personnalisé refusée.');
  }
  return {
    checkoutUrl: String(data.checkoutUrl),
    checkoutId: String(data.checkoutId || req.reference),
  };
}

function getHeaderCaseInsensitive(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) return String(v[0] || '');
      return String(v || '');
    }
  }
  return '';
}

export function verifySignedWebhookPayload(params: {
  provider: PaymentGatewayProviderId;
  rawBody: Buffer | string;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
}): VerifiedWebhookEvent {
  const rawStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : String(params.rawBody || '');
  const secret = String(params.secret || '').trim();

  const fail = (reason: string): VerifiedWebhookEvent => ({
    valid: false,
    reason,
    provider: params.provider,
    eventId: '',
    reference: '',
    checkoutId: '',
    status: 'failed',
    amount: 0,
    currency: 'XOF',
    gatewayRef: '',
  });

  if (!secret || !rawStr) {
    return fail('Secret webhook ou corps de requête manquant.');
  }

  let signatureValid = false;

  if (params.provider === 'stripe') {
    const header = getHeaderCaseInsensitive(params.headers, 'stripe-signature');
    const parts = header.split(',').map((p) => p.trim());
    const tPart = parts.find((p) => p.startsWith('t='))?.slice(2) || '';
    const v1Part = parts.find((p) => p.startsWith('v1='))?.slice(3) || '';
    if (tPart && v1Part) {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${tPart}.${rawStr}`, 'utf8')
        .digest('hex');
      signatureValid = timingSafeHexEqual(v1Part, expected);
    }
  } else if (params.provider === 'paystack') {
    const header = getHeaderCaseInsensitive(params.headers, 'x-paystack-signature');
    const expected = crypto
      .createHmac('sha512', secret)
      .update(rawStr, 'utf8')
      .digest('hex');
    signatureValid = timingSafeHexEqual(header, expected);
  } else if (params.provider === 'cinetpay') {
    const header =
      getHeaderCaseInsensitive(params.headers, 'x-cinetpay-signature') ||
      getHeaderCaseInsensitive(params.headers, 'x-token');
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawStr, 'utf8')
      .digest('hex');
    signatureValid = timingSafeHexEqual(header, expected);
  } else if (params.provider === 'fedapay') {
    const header = getHeaderCaseInsensitive(params.headers, 'x-fedapay-signature');
    if (header.includes('s=') && header.includes('t=')) {
      const parts = header.split(',').map((p) => p.trim());
      const tPart = parts.find((p) => p.startsWith('t='))?.slice(2) || '';
      const sPart = parts.find((p) => p.startsWith('s='))?.slice(2) || '';
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${tPart}.${rawStr}`, 'utf8')
        .digest('hex');
      signatureValid = timingSafeHexEqual(sPart, expected);
    } else {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(rawStr, 'utf8')
        .digest('hex');
      signatureValid = timingSafeHexEqual(header, expected);
    }
  } else {
    const header =
      getHeaderCaseInsensitive(params.headers, 'x-amaro-signature') ||
      getHeaderCaseInsensitive(params.headers, 'x-webhook-signature');
    const cleanHeader = header.replace(/^sha256=/i, '').trim();
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawStr, 'utf8')
      .digest('hex');
    signatureValid = timingSafeHexEqual(cleanHeader, expected);
  }

  if (!signatureValid) {
    return fail('Signature HMAC webhook invalide.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawStr);
  } catch {
    return fail('Corps JSON webhook illisible.');
  }

  if (params.provider === 'stripe') {
    const obj = parsed?.data?.object || {};
    const currency = String(obj.currency || 'XOF').toUpperCase();
    const rawAmt = Number(obj.amount_total ?? obj.amount ?? 0);
    const amount = currency === 'XOF' ? rawAmt : rawAmt / 100;
    const paid =
      parsed?.type === 'checkout.session.completed' ||
      parsed?.type === 'payment_intent.succeeded' ||
      obj.payment_status === 'paid' ||
      obj.status === 'succeeded';
    return {
      valid: true,
      provider: 'stripe',
      eventId: String(parsed?.id || `evt-stripe-${Date.now()}`),
      reference: String(obj.client_reference_id || obj.metadata?.reference || ''),
      checkoutId: String(obj.id || ''),
      status: paid ? 'succeeded' : 'failed',
      amount,
      currency,
      gatewayRef: String(obj.payment_intent || obj.id || ''),
    };
  }

  if (params.provider === 'paystack') {
    const d = parsed?.data || {};
    const currency = String(d.currency || 'XOF').toUpperCase();
    const amount = Number(d.amount || 0) / 100;
    const paid =
      parsed?.event === 'charge.success' ||
      String(d.status || '').toLowerCase() === 'success';
    return {
      valid: true,
      provider: 'paystack',
      eventId: String(d.id || parsed?.event || `evt-paystack-${Date.now()}`),
      reference: String(d.reference || d.metadata?.reference || ''),
      checkoutId: String(d.access_code || d.id || ''),
      status: paid ? 'succeeded' : 'failed',
      amount,
      currency,
      gatewayRef: String(d.reference || d.id || ''),
    };
  }

  const d = parsed?.data || parsed || {};
  const rawStatus = String(
    d.status || parsed?.status || d.payment_status || parsed?.event || ''
  ).toLowerCase();
  const paid = [
    'succeeded',
    'success',
    'paid',
    'approved',
    'accepted',
    'completed',
    'payment.succeeded',
  ].includes(rawStatus);

  return {
    valid: true,
    provider: params.provider,
    eventId: String(parsed?.eventId || d.id || `evt-${params.provider}-${Date.now()}`),
    reference: String(d.reference || d.transaction_id || d.metadata?.reference || parsed?.reference || ''),
    checkoutId: String(d.checkoutId || d.payment_token || d.id || ''),
    status: paid ? 'succeeded' : 'failed',
    amount: Number(d.amount ?? parsed?.amount ?? 0),
    currency: String(d.currency?.iso || d.currency || parsed?.currency || 'XOF').toUpperCase(),
    gatewayRef: String(d.gatewayRef || d.operator_id || d.reference || d.id || ''),
  };
}

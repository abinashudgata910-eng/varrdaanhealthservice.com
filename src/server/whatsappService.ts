import crypto from 'node:crypto';

export type WhatsAppProvider = 'meta' | 'twilio';

export interface MetaWhatsAppConfig {
  provider: 'meta';
  phoneNumberId: string;
  accessToken: string;
  otpTemplateName: string;
  apiVersion: string;
  adminPhone: string;
}

export interface TwilioWhatsAppConfig {
  provider: 'twilio';
  accountSid: string;
  authToken: string;
  fromWhatsApp: string;
  adminPhone: string;
}

export type WhatsAppProviderConfig = MetaWhatsAppConfig | TwilioWhatsAppConfig;

export interface WhatsAppProviderStatus {
  configured: boolean;
  activeProvider: WhatsAppProvider | null;
  providers: {
    meta: boolean;
    twilio: boolean;
  };
  adminPhone: string;
}

export type WhatsAppNotificationEvent =
  | {
      eventType: 'booking_created';
      toPhone: string;
      requestId: string;
      customerName: string;
      serviceLabel: string;
      address: string;
      pincode: string;
    }
  | {
      eventType: 'partner_registered';
      toPhone: string;
      partnerName: string;
      roleLabel: string;
      credentialId: string;
    }
  | {
      eventType: 'partner_status_changed';
      toPhone: string;
      partnerName: string;
      roleLabel: string;
      approvalStatus: 'approved' | 'rejected' | 'terminated';
      reason?: string;
    }
  | {
      eventType: 'request_status_changed';
      toPhone: string;
      requestId: string;
      serviceLabel: string;
      status: string;
      partnerName?: string;
      doctorName?: string;
    }
  | {
      eventType: 'request_broadcast_partner';
      toPhone: string;
      toPhones?: string[];
      requestId: string;
      serviceLabel: string;
      departmentLabel?: string;
      address: string;
      pincode: string;
    };

interface OtpRecord {
  hashHex: string;
  provider: WhatsAppProvider;
  expiresAtMs: number;
  attempts: number;
  lastSentAtMs: number;
  sendTimestamps: number[];
}

const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const NUMERIC_ID_REGEX = /^[0-9]{6,30}$/;
const GRAPH_VERSION_REGEX = /^v[0-9]{2}\.[0-9]$/;
const TWILIO_SID_REGEX = /^AC[a-fA-F0-9]{32}$/;
const TWILIO_WHATSAPP_FROM_REGEX = /^whatsapp:\+[0-9]{8,15}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;
const MAX_VERIFY_ATTEMPTS = 5;
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export function normalizeIndianPhone(raw: unknown): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  let ten = digits;
  if (ten.length === 12 && ten.startsWith('91')) {
    ten = ten.slice(2);
  } else if (ten.length === 11 && ten.startsWith('0')) {
    ten = ten.slice(1);
  }
  return INDIAN_MOBILE_REGEX.test(ten) ? ten : null;
}

export function normalizeWhatsAppProvider(raw: unknown): WhatsAppProvider | null {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase();
  if (cleaned === 'meta' || cleaned === 'twilio') {
    return cleaned;
  }
  return null;
}

export function normalizeTwilioWhatsAppFrom(raw: unknown): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.startsWith('YOUR_')) return null;
  const withoutPrefix = trimmed.replace(/^whatsapp:/i, '').replace(/[\s()-]/g, '');
  const e164 = withoutPrefix.startsWith('+') ? withoutPrefix : `+${withoutPrefix}`;
  const formatted = `whatsapp:${e164}`;
  return TWILIO_WHATSAPP_FROM_REGEX.test(formatted) ? formatted : null;
}

export function readMetaWhatsAppConfig(
  env: Record<string, string | undefined> = process.env
): MetaWhatsAppConfig | null {
  const phoneNumberId = (env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const accessToken = (env.WHATSAPP_ACCESS_TOKEN || '').trim();
  if (
    !phoneNumberId ||
    !accessToken ||
    phoneNumberId.startsWith('YOUR_') ||
    accessToken.startsWith('YOUR_') ||
    !NUMERIC_ID_REGEX.test(phoneNumberId)
  ) {
    return null;
  }

  const rawVersion = (env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const apiVersion = GRAPH_VERSION_REGEX.test(rawVersion) ? rawVersion : 'v21.0';
  const otpTemplateName =
    (env.WHATSAPP_OTP_TEMPLATE_NAME || 'vardaan_otp').trim().slice(0, 80) ||
    'vardaan_otp';
  const adminPhone =
    normalizeIndianPhone(env.WHATSAPP_ADMIN_PHONE || '9861312048') || '9861312048';

  return {
    provider: 'meta',
    phoneNumberId,
    accessToken,
    otpTemplateName,
    apiVersion,
    adminPhone,
  };
}

export function readTwilioWhatsAppConfig(
  env: Record<string, string | undefined> = process.env
): TwilioWhatsAppConfig | null {
  const accountSid = (env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (env.TWILIO_AUTH_TOKEN || '').trim();
  const fromWhatsApp = normalizeTwilioWhatsAppFrom(env.TWILIO_WHATSAPP_FROM);

  if (
    !accountSid ||
    !authToken ||
    !fromWhatsApp ||
    accountSid.startsWith('YOUR_') ||
    authToken.startsWith('YOUR_') ||
    !TWILIO_SID_REGEX.test(accountSid)
  ) {
    return null;
  }

  const adminPhone =
    normalizeIndianPhone(env.WHATSAPP_ADMIN_PHONE || '9861312048') || '9861312048';

  return {
    provider: 'twilio',
    accountSid,
    authToken,
    fromWhatsApp,
    adminPhone,
  };
}

export function readWhatsAppConfig(
  env: Record<string, string | undefined> = process.env
): MetaWhatsAppConfig | null {
  return readMetaWhatsAppConfig(env);
}

export function resolveWhatsAppProviderConfig(
  env: Record<string, string | undefined> = process.env,
  requestedProvider?: WhatsAppProvider | null
): WhatsAppProviderConfig | null {
  const meta = readMetaWhatsAppConfig(env);
  const twilio = readTwilioWhatsAppConfig(env);

  if (requestedProvider === 'meta') return meta;
  if (requestedProvider === 'twilio') return twilio;

  const preferred = normalizeWhatsAppProvider(env.WHATSAPP_PROVIDER);
  if (preferred === 'twilio') {
    return twilio || meta;
  }
  return meta || twilio;
}

export function readWhatsAppProviderStatus(
  env: Record<string, string | undefined> = process.env
): WhatsAppProviderStatus {
  const meta = readMetaWhatsAppConfig(env);
  const twilio = readTwilioWhatsAppConfig(env);
  const active = resolveWhatsAppProviderConfig(env);
  const adminPhone =
    normalizeIndianPhone(env.WHATSAPP_ADMIN_PHONE || '9861312048') || '9861312048';

  return {
    configured: Boolean(active),
    activeProvider: active?.provider ?? null,
    providers: {
      meta: Boolean(meta),
      twilio: Boolean(twilio),
    },
    adminPhone,
  };
}

function sanitizeText(value: unknown, maxLen: number): string {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildWhatsAppOtpMessageText(otpCode: string): string {
  return `Your Vardaan Health WhatsApp verification OTP is ${otpCode}. Valid for 5 minutes. Do not share this code with anyone.`;
}

export function buildForgotPasswordWhatsAppMessage(
  roleLabel: string,
  phone10: string,
  temporaryPassword: string
): string {
  const cleanRole = sanitizeText(roleLabel, 40) || 'Account';
  return `Vardaan Health Password Recovery (${cleanRole} - +91 ${phone10}): Your new temporary strong password is ${temporaryPassword} . Sign in on vardaanhealthservice.com and change it from your portal Security tab. Never share this password. Helpline: +91 98613 12048.`;
}

export function buildWhatsAppOtpPayload(
  phone10: string,
  otpCode: string,
  templateName: string
) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: `91${phone10}`,
    type: 'template',
    template: {
      name: templateName,
      language: { code: 'en_US' },
      components: [
        {
          type: 'body',
          parameters: [{ type: 'text', text: otpCode }],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: otpCode }],
        },
      ],
    },
  };
}

export function buildWhatsAppTextPayload(phone10: string, bodyText: string) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: `91${phone10}`,
    type: 'text',
    text: {
      preview_url: false,
      body: bodyText.slice(0, 1000),
    },
  };
}

export function buildTwilioWhatsAppFormParams(
  fromWhatsApp: string,
  phone10: string,
  bodyText: string
): URLSearchParams {
  const params = new URLSearchParams();
  params.set('From', fromWhatsApp);
  params.set('To', `whatsapp:+91${phone10}`);
  params.set('Body', bodyText.slice(0, 1000));
  return params;
}

export function buildWhatsAppNotificationText(
  event: WhatsAppNotificationEvent
): string {
  switch (event.eventType) {
    case 'booking_created': {
      const reqId = sanitizeText(event.requestId, 24);
      const service = sanitizeText(event.serviceLabel, 60);
      const name = sanitizeText(event.customerName, 80);
      const addr = sanitizeText(event.address, 200);
      const pin = sanitizeText(event.pincode, 6);
      return `Vardaan Health 1-Hr Care Confirmed (${reqId}): ${service} for ${name} at ${addr} - ${pin}. Our verified team is being dispatched within 60 minutes. Helpline: +91 98613 12048.`;
    }
    case 'partner_registered': {
      const name = sanitizeText(event.partnerName, 80);
      const role = sanitizeText(event.roleLabel, 40);
      const cred = sanitizeText(event.credentialId, 60);
      return `Vardaan Health Admin Alert: New ${role} registration submitted by ${name} (ID: ${cred}). Open the Admin Portal to inspect certificate/license photo and approve.`;
    }
    case 'partner_status_changed': {
      const name = sanitizeText(event.partnerName, 80);
      const role = sanitizeText(event.roleLabel, 40);
      const reason = sanitizeText(event.reason || '', 200);
      if (event.approvalStatus === 'approved') {
        return `Vardaan Health: Congratulations ${name}, your ${role} account has been verified and APPROVED by Admin. You can now sign in to accept 1-hour home care requests.`;
      }
      if (event.approvalStatus === 'terminated') {
        return `Vardaan Health Notice: Your ${role} access has been TERMINATED by Admin.${reason ? ` Reason: ${reason}.` : ''} Contact +91 98613 12048 or vardaanhealthcare4@gmail.com for compliance review.`;
      }
      return `Vardaan Health Notice: Your ${role} registration was not approved.${reason ? ` Note: ${reason}.` : ''} Contact +91 98613 12048 for support.`;
    }
    case 'request_status_changed': {
      const reqId = sanitizeText(event.requestId, 24);
      const service = sanitizeText(event.serviceLabel, 60);
      const status = sanitizeText(event.status, 30).replace(/_/g, ' ').toUpperCase();
      const partner = sanitizeText(event.partnerName || '', 80);
      const doctor = sanitizeText(event.doctorName || '', 80);
      const staffNote = [
        partner ? `Partner: ${partner}` : '',
        doctor ? `Doctor: ${doctor}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      return `Vardaan Health Update (${reqId}): Your 1-hour ${service} request is now ${status}.${staffNote ? ` ${staffNote}.` : ''} Helpline: +91 98613 12048.`;
    }
    case 'request_broadcast_partner': {
      const reqId = sanitizeText(event.requestId, 24);
      const service = sanitizeText(event.serviceLabel, 60);
      const dept = sanitizeText(event.departmentLabel || '', 60);
      const addr = sanitizeText(event.address, 160);
      const pin = sanitizeText(event.pincode, 6);
      const deptText = dept ? ` [${dept}]` : '';
      return `Vardaan Health 1-Hr Dispatch Alert (${reqId}): New ${service}${deptText} request at ${addr} - ${pin}. Open your Vardaan Partner/Doctor Portal immediately to accept first. Once accepted, it locks exclusively to the accepting partner.`;
    }
  }
}

export function createWhatsAppOtpManager(secretOverride?: string) {
  const signingSecret =
    secretOverride ||
    process.env.WHATSAPP_SESSION_SECRET ||
    crypto.randomBytes(32).toString('hex');
  const store = new Map<string, OtpRecord>();

  const hmacHex = (data: string): string =>
    crypto.createHmac('sha256', signingSecret).update(data).digest('hex');

  const issueOtp = (
    phone10: string,
    nowMs: number = Date.now(),
    provider: WhatsAppProvider = 'meta'
  ): { ok: true; otpCode: string; provider: WhatsAppProvider } | { ok: false; error: string; retryAfterSec?: number } => {
    const existing = store.get(phone10);
    if (existing) {
      const elapsed = nowMs - existing.lastSentAtMs;
      if (elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        return {
          ok: false,
          error: `Please wait ${retryAfterSec}s before requesting another WhatsApp OTP.`,
          retryAfterSec,
        };
      }
      const recentSends = existing.sendTimestamps.filter(
        (ts) => nowMs - ts < RATE_WINDOW_MS
      );
      if (recentSends.length >= MAX_SENDS_PER_WINDOW) {
        return {
          ok: false,
          error:
            'Too many WhatsApp OTP requests for this number. Please try again in 15 minutes.',
        };
      }
      const otpCode = String(crypto.randomInt(100000, 1000000));
      store.set(phone10, {
        hashHex: hmacHex(`${phone10}:${otpCode}`),
        provider,
        expiresAtMs: nowMs + OTP_TTL_MS,
        attempts: 0,
        lastSentAtMs: nowMs,
        sendTimestamps: [...recentSends, nowMs],
      });
      return { ok: true, otpCode, provider };
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    store.set(phone10, {
      hashHex: hmacHex(`${phone10}:${otpCode}`),
      provider,
      expiresAtMs: nowMs + OTP_TTL_MS,
      attempts: 0,
      lastSentAtMs: nowMs,
      sendTimestamps: [nowMs],
    });
    return { ok: true, otpCode, provider };
  };

  const verifyOtp = (
    phone10: string,
    codeInput: string,
    nowMs: number = Date.now()
  ):
    | { ok: true; sessionToken: string; provider: WhatsAppProvider; verifiedAtMs: number }
    | { ok: false; error: string } => {
    const cleanCode = String(codeInput || '').replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      return { ok: false, error: 'Please enter the 6-digit WhatsApp OTP.' };
    }

    const record = store.get(phone10);
    if (!record) {
      return {
        ok: false,
        error: 'No active WhatsApp OTP found. Please request a new code.',
      };
    }

    if (nowMs > record.expiresAtMs) {
      store.delete(phone10);
      return {
        ok: false,
        error: 'This WhatsApp OTP has expired. Please request a new code.',
      };
    }

    const candidateHex = hmacHex(`${phone10}:${cleanCode}`);
    const a = Buffer.from(record.hashHex, 'hex');
    const b = Buffer.from(candidateHex, 'hex');
    const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!matches) {
      record.attempts += 1;
      if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
        store.delete(phone10);
        return {
          ok: false,
          error:
            'Too many incorrect OTP attempts. Please request a new WhatsApp OTP.',
        };
      }
      return {
        ok: false,
        error: 'Incorrect WhatsApp OTP. Please check your WhatsApp message and try again.',
      };
    }

    const verifiedProvider = record.provider;
    store.delete(phone10);
    return {
      ok: true,
      sessionToken: signSessionToken(phone10, nowMs, verifiedProvider),
      provider: verifiedProvider,
      verifiedAtMs: nowMs,
    };
  };

  const signSessionToken = (
    phone10: string,
    nowMs: number = Date.now(),
    provider: WhatsAppProvider = 'meta',
    extra?: { role?: string; authMethod?: 'whatsapp_otp' | 'password' }
  ): string => {
    const payload = Buffer.from(
      JSON.stringify({
        phone: phone10,
        provider,
        role: extra?.role,
        authMethod: extra?.authMethod || 'whatsapp_otp',
        exp: nowMs + SESSION_TTL_MS,
      })
    ).toString('base64url');
    const sig = hmacHex(payload);
    return `${payload}.${sig}`;
  };

  const verifySessionToken = (
    token: string,
    nowMs: number = Date.now()
  ): {
    phone: string;
    provider: WhatsAppProvider;
    role?: string;
    authMethod?: 'whatsapp_otp' | 'password';
  } | null => {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigHex] = parts;
    const expectedHex = hmacHex(payloadB64);
    try {
      const a = Buffer.from(sigHex, 'hex');
      const b = Buffer.from(expectedHex, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
      const parsed = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as {
        phone?: string;
        provider?: string;
        role?: string;
        authMethod?: 'whatsapp_otp' | 'password';
        exp?: number;
      };
      if (
        !parsed.phone ||
        !INDIAN_MOBILE_REGEX.test(parsed.phone) ||
        typeof parsed.exp !== 'number' ||
        nowMs > parsed.exp
      ) {
        return null;
      }
      const provider = normalizeWhatsAppProvider(parsed.provider) || 'meta';
      const result: {
        phone: string;
        provider: WhatsAppProvider;
        role?: string;
        authMethod?: 'whatsapp_otp' | 'password';
      } = { phone: parsed.phone, provider };
      if (parsed.role) result.role = parsed.role;
      if (parsed.authMethod) result.authMethod = parsed.authMethod;
      return result;
    } catch {
      return null;
    }
  };

  return {
    issueOtp,
    verifyOtp,
    signSessionToken,
    verifySessionToken,
  };
}

export async function sendWhatsAppGraphRequest(
  config: MetaWhatsAppConfig,
  payload: Record<string, unknown>
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const endpoint = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let detail = `Meta WhatsApp API returned HTTP ${response.status}.`;
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string; code?: number };
      };
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // keep status message
    }
    return { ok: false, error: detail };
  }

  try {
    const okJson = (await response.json()) as {
      messages?: { id?: string }[];
    };
    return { ok: true, messageId: okJson?.messages?.[0]?.id };
  } catch {
    return { ok: true };
  }
}

export async function sendTwilioWhatsAppRequest(
  config: TwilioWhatsAppConfig,
  phone10: string,
  bodyText: string
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`;
  const basicAuth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString(
    'base64'
  );
  const formBody = buildTwilioWhatsAppFormParams(config.fromWhatsApp, phone10, bodyText);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });

  if (!response.ok) {
    let detail = `Twilio WhatsApp API returned HTTP ${response.status}.`;
    try {
      const errJson = (await response.json()) as {
        message?: string;
        code?: number;
      };
      if (errJson?.message) {
        detail = errJson.message;
      }
    } catch {
      // keep status message
    }
    return { ok: false, error: detail };
  }

  try {
    const okJson = (await response.json()) as { sid?: string };
    return { ok: true, messageId: okJson?.sid };
  } catch {
    return { ok: true };
  }
}

export async function sendWhatsAppOtpViaProvider(
  config: WhatsAppProviderConfig,
  phone10: string,
  otpCode: string
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const textBody = buildWhatsAppOtpMessageText(otpCode);

  if (config.provider === 'twilio') {
    return sendTwilioWhatsAppRequest(config, phone10, textBody);
  }

  const templatePayload = buildWhatsAppOtpPayload(
    phone10,
    otpCode,
    config.otpTemplateName
  );
  let result = await sendWhatsAppGraphRequest(config, templatePayload);

  // If custom Meta authentication template is pending approval, try plain text message
  if (!result.ok && /template/i.test(result.error)) {
    result = await sendWhatsAppGraphRequest(
      config,
      buildWhatsAppTextPayload(phone10, textBody)
    );
  }

  return result;
}

export async function sendWhatsAppTextViaProvider(
  config: WhatsAppProviderConfig,
  phone10: string,
  bodyText: string
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  if (config.provider === 'twilio') {
    return sendTwilioWhatsAppRequest(config, phone10, bodyText);
  }
  return sendWhatsAppGraphRequest(
    config,
    buildWhatsAppTextPayload(phone10, bodyText)
  );
}

import { createHash } from "node:crypto";

export interface MetaCapiUserData {
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  externalId?: string;
  clientIpAddress?: string;
  clientUserAgent?: string;
  fbc?: string;
  fbp?: string;
  country?: string;
}

export interface SendMetaCapiEventInput {
  eventName:
    | "PageView"
    | "Search"
    | "ViewContent"
    | "Lead"
    | "InitiateCheckout"
    | "AddPaymentInfo"
    | "Purchase";
  eventId: string;
  eventSourceUrl?: string;
  userData?: MetaCapiUserData;
  customData?: Record<string, unknown>;
  eventTime?: number;
}

export interface SendMetaCapiResult {
  ok: boolean;
  skipped?: boolean;
  status?: number;
  error?: string;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hashEmail(raw?: string): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().toLowerCase();
  return clean && clean.includes("@") ? sha256(clean) : undefined;
}

function hashPhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  let digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return undefined;
  // Assume Brasil (55) se usuário informou apenas DDD + número
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return sha256(digits);
}

function hashText(raw?: string): string | undefined {
  if (!raw) return undefined;
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return clean ? sha256(clean) : undefined;
}

function hashExternalId(raw?: string): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim();
  return clean ? sha256(clean) : undefined;
}

export async function sendMetaCapiEvent(
  input: SendMetaCapiEventInput
): Promise<SendMetaCapiResult> {
  const pixelId = (
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    ""
  ).trim();
  const accessToken = (process.env.META_CAPI_ACCESS_TOKEN || "").trim();
  const testEventCode = (process.env.META_TEST_EVENT_CODE || "").trim();

  // Sem variáveis configuradas → no-op seguro (não afeta o sistema atual)
  if (!pixelId || !accessToken) {
    return { ok: true, skipped: true };
  }

  const u = input.userData || {};
  const userPayload: Record<string, unknown> = {};

  const em = hashEmail(u.email);
  const ph = hashPhone(u.phone);
  const fn = hashText(u.firstName);
  const ln = hashText(u.lastName);
  const ext = hashExternalId(u.externalId);
  const country = hashText(u.country || "br");

  if (em) userPayload.em = [em];
  if (ph) userPayload.ph = [ph];
  if (fn) userPayload.fn = [fn];
  if (ln) userPayload.ln = [ln];
  if (ext) userPayload.external_id = [ext];
  if (country) userPayload.country = [country];
  if (u.clientIpAddress) userPayload.client_ip_address = u.clientIpAddress;
  if (u.clientUserAgent) userPayload.client_user_agent = u.clientUserAgent;
  if (u.fbc) userPayload.fbc = u.fbc;
  if (u.fbp) userPayload.fbp = u.fbp;

  const eventBody: Record<string, unknown> = {
    data: [
      {
        event_name: input.eventName,
        event_time: input.eventTime || Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        action_source: "website",
        ...(input.eventSourceUrl ? { event_source_url: input.eventSourceUrl } : {}),
        user_data: userPayload,
        ...(input.customData && Object.keys(input.customData).length > 0
          ? { custom_data: input.customData }
          : {}),
      },
    ],
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
  };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(eventBody),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn("[Meta CAPI] Erro HTTP", res.status, errText.slice(0, 200));
      return { ok: false, status: res.status, error: errText.slice(0, 200) };
    }

    return { ok: true, status: res.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao enviar evento para Meta CAPI.";
    console.warn("[Meta CAPI] Falha de rede:", message);
    return { ok: false, error: message };
  }
}

"use client";

export interface MetaAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  fbc?: string;
  fbp?: string;
  landing_page?: string;
  first_seen_at?: string;
}

export type MetaEventName =
  | "PageView"
  | "Search"
  | "ViewContent"
  | "Lead"
  | "InitiateCheckout"
  | "AddPaymentInfo"
  | "Purchase";

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: unknown;
  }
}

const ATTRIBUTION_KEY = "hc_attribution";
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 dias

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function writeCookie(name: string, value: string, maxAgeSeconds = COOKIE_MAX_AGE_SECONDS): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function getMetaAttribution(): MetaAttribution {
  if (typeof window === "undefined") return {};

  let stored: MetaAttribution = {};
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_KEY);
    if (raw) stored = JSON.parse(raw) as MetaAttribution;
  } catch {
    // ignore parse errors
  }

  if (!stored || Object.keys(stored).length === 0) {
    try {
      const fromCookie = readCookie(ATTRIBUTION_KEY);
      if (fromCookie) stored = JSON.parse(fromCookie) as MetaAttribution;
    } catch {
      // ignore cookie parse errors
    }
  }

  const fbc = readCookie("_fbc") || stored.fbc || "";
  const fbp = readCookie("_fbp") || stored.fbp || "";

  return {
    ...stored,
    ...(fbc ? { fbc } : {}),
    ...(fbp ? { fbp } : {}),
  };
}

/**
 * Captura UTMs e fbclid no primeiro acesso e preserva em localStorage + cookie first-party.
 * Não sobrescreve origem existente quando o usuário navega sem UTMs.
 */
export function captureMetaAttribution(): MetaAttribution {
  if (typeof window === "undefined") return {};

  const existing = getMetaAttribution();
  const params = new URLSearchParams(window.location.search);

  const keys = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "fbclid",
  ] as const;

  const incoming: Partial<MetaAttribution> = {};
  let hasIncoming = false;

  for (const key of keys) {
    const val = params.get(key)?.trim();
    if (val) {
      incoming[key] = val.slice(0, 200);
      hasIncoming = true;
    }
  }

  if (!hasIncoming && Object.keys(existing).length > 0) {
    return existing;
  }

  const nowMs = Date.now();
  const next: MetaAttribution = {
    ...existing,
    ...incoming,
    landing_page: existing.landing_page || window.location.pathname,
    first_seen_at: existing.first_seen_at || new Date(nowMs).toISOString(),
  };

  if (incoming.fbclid) {
    const generatedFbc = `fb.1.${nowMs}.${incoming.fbclid}`;
    next.fbc = generatedFbc;
    if (!readCookie("_fbc")) {
      writeCookie("_fbc", generatedFbc, 90 * 24 * 60 * 60);
    }
  }

  const serialized = JSON.stringify(next);
  try {
    window.localStorage.setItem(ATTRIBUTION_KEY, serialized);
  } catch {
    // ignore storage errors
  }
  writeCookie(ATTRIBUTION_KEY, serialized);

  return next;
}

export function createMetaEventId(prefix = "evt"): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // fallback below
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface TrackMetaOptions {
  eventId?: string;
  mirrorCapi?: boolean;
  userData?: {
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    externalId?: string;
  };
}

/**
 * Dispara evento no Meta Pixel (browser) e, opcionalmente, espelha via CAPI (/api/tracking/meta)
 * usando o mesmo event_id para deduplicação automática no Events Manager.
 */
export function trackMetaEvent(
  eventName: MetaEventName,
  customData: Record<string, unknown> = {},
  options: TrackMetaOptions = {}
): string {
  const eventId = options.eventId || createMetaEventId(eventName.toLowerCase());
  if (typeof window === "undefined") return eventId;

  const attribution = getMetaAttribution();
  const enrichedData: Record<string, unknown> = {
    ...customData,
    ...(attribution.utm_source ? { utm_source: attribution.utm_source } : {}),
    ...(attribution.utm_medium ? { utm_medium: attribution.utm_medium } : {}),
    ...(attribution.utm_campaign ? { utm_campaign: attribution.utm_campaign } : {}),
  };

  try {
    if (typeof window.fbq === "function") {
      window.fbq("track", eventName, enrichedData, { eventID: eventId });
    }
  } catch {
    // nunca interrompe o fluxo do usuário
  }

  if (options.mirrorCapi) {
    const payload = JSON.stringify({
      eventName,
      eventId,
      eventSourceUrl: window.location.href,
      customData: enrichedData,
      userData: options.userData || {},
      fbc: attribution.fbc,
      fbp: attribution.fbp,
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        const sent = navigator.sendBeacon("/api/tracking/meta", blob);
        if (sent) return eventId;
      }
      fetch("/api/tracking/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // falha de tracking nunca pode bloquear reserva/cadastro
    }
  }

  return eventId;
}

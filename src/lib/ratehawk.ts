import "server-only";
import { fetchLiveExchangeRates } from "./currency";

export type RateHawkEnvironment = "sandbox" | "production";

export interface RateHawkConfig {
  environment: RateHawkEnvironment;
  baseUrl: string;
  keyId: string;
  apiKey: string;
  configured: boolean;
}

export interface RateHawkGuestRoom {
  adults: number;
  children: number[]; // idades das crianças
}

export interface RateHawkSearchParams {
  checkIn: string;
  checkOut: string;
  destinationQuery?: string;
  regionId?: number;
  hotelIds?: string[];
  property?: string;
  residency?: string;
  currency?: string;
  language?: string;
  guests: RateHawkGuestRoom[];
  limit?: number;
}

export interface RateHawkHotelContent {
  id: string;
  hid?: number;
  name: string;
  starRating: number;
  address?: string;
  city?: string;
  regionName?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  description?: string;
  heroImage?: string;
  gallery: string[];
  facilities: string[];
}

export interface RateHawkNormalizedRate {
  rateKey: string; // book_hash / match_hash
  rateClass: "NOR" | "NRF";
  rateType: "BOOKABLE";
  net: number;
  originalNet: number;
  originalCurrency: string;
  fxRate: number;
  paymentType: "AT_WEB";
  boardCode: string;
  boardName: string;
  cancellationPolicies: { amount: number; from: string }[];
}

export interface RateHawkNormalizedRoom {
  code: string;
  name: string;
  heroImage?: string;
  gallery: string[];
  rates: RateHawkNormalizedRate[];
}

export interface RateHawkNormalizedHotel {
  provider: "ratehawk";
  code: number;
  ratehawkId: string;
  name: string;
  categoryCode: string;
  categoryName: string;
  destinationCode: string;
  destinationName: string;
  zoneName: string;
  latitude?: number;
  longitude?: number;
  minRate: number;
  maxRate: number;
  currency: "BRL";
  originalCurrency: string;
  originalMinRate: number;
  fxRateToBRL: number;
  heroImage?: string;
  gallery: string[];
  description?: string;
  address?: string;
  phone?: string;
  city?: string;
  facilities: string[];
  rooms: RateHawkNormalizedRoom[];
}

const DESTINATION_CODE_TO_QUERY: Record<string, string> = {
  RIO: "Rio de Janeiro, Brazil",
  SAO: "Sao Paulo, Brazil",
  FLN: "Florianopolis, Brazil",
  BSB: "Brasilia, Brazil",
  SSA: "Salvador, Brazil",
  REC: "Recife, Brazil",
  FOR: "Fortaleza, Brazil",
  POA: "Gramado, Brazil",
  MCZ: "Maceio, Brazil",
  NAT: "Natal, Brazil",
  IGU: "Foz do Iguacu, Brazil",
  CWB: "Curitiba, Brazil",
  BPS: "Porto Seguro, Brazil",
  BZC: "Armacao dos Buzios, Brazil",
};

const MEAL_LABELS_PT: Record<string, string> = {
  nomeal: "Somente Hospedagem",
  breakfast: "Café da Manhã Incluído",
  "half-board": "Meia Pensão",
  "full-board": "Pensão Completa",
  "all-inclusive": "All Inclusive",
  "soft-all-inclusive": "All Inclusive Soft",
  "ultra-all-inclusive": "Ultra All Inclusive",
  dinner: "Jantar Incluído",
  lunch: "Almoço Incluído",
};

// Cache em memória com teto de entradas
const regionCache = new Map<string, { regionId: number; name: string; ts: number }>();
const hotelInfoCache = new Map<string, { data: RateHawkHotelContent; ts: number }>();
const CONTENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h

export function getRateHawkConfig(): RateHawkConfig {
  const environment: RateHawkEnvironment =
    (process.env.RATEHAWK_ENVIRONMENT || "").trim().toLowerCase() === "production"
      ? "production"
      : "sandbox";

  const defaultBaseUrl =
    environment === "production"
      ? "https://api.ratehawk.com"
      : "https://api-sandbox.ratehawk.com";

  const baseUrl = (process.env.RATEHAWK_ENDPOINT_URL || defaultBaseUrl)
    .trim()
    .replace(/\/+$/, "");

  const keyId = (process.env.RATEHAWK_KEY_ID || "").trim();
  const apiKey = (process.env.RATEHAWK_API_KEY || "").trim();

  return {
    environment,
    baseUrl,
    keyId,
    apiKey,
    configured: Boolean(keyId && apiKey),
  };
}

function buildAuthHeader(cfg: RateHawkConfig): string {
  return `Basic ${Buffer.from(`${cfg.keyId}:${cfg.apiKey}`).toString("base64")}`;
}

export function formatRateHawkImageUrl(template?: string, size = "1024x768"): string | undefined {
  if (!template || typeof template !== "string") return undefined;
  const clean = template.trim();
  if (!clean) return undefined;
  return clean.replace("{size}", size);
}

async function rateHawkPost<T = any>(
  path: string,
  payload: Record<string, unknown>,
  timeoutMs = 20000
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const cfg = getRateHawkConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      error: "Credenciais RateHawk (RATEHAWK_KEY_ID e RATEHAWK_API_KEY) não configuradas no ambiente.",
    };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: buildAuthHeader(cfg),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === "error") {
      const errMsg =
        json?.error ||
        json?.debug?.validation_error ||
        `RateHawk retornou HTTP ${res.status}`;
      return { ok: false, status: res.status, error: String(errMsg) };
    }

    return { ok: true, status: res.status, data: json?.data as T };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro de rede ao conectar na RateHawk.";
    return { ok: false, status: 502, error: message };
  }
}

export async function checkRateHawkStatus() {
  const cfg = getRateHawkConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      environment: cfg.environment,
      baseUrl: cfg.baseUrl,
      message: "Defina RATEHAWK_KEY_ID e RATEHAWK_API_KEY nas variáveis de ambiente para ativar a RateHawk.",
    };
  }

  const probe = await rateHawkPost<{ regions?: any[]; hotels?: any[] }>(
    "/api/b2b/v3/search/multicomplete/",
    { query: "Rio de Janeiro", language: cfg.environment === "sandbox" ? "en" : "pt" },
    10000
  );

  return {
    ok: probe.ok,
    configured: true,
    environment: cfg.environment,
    baseUrl: cfg.baseUrl,
    regionsSampleCount: probe.data?.regions?.length ?? 0,
    hotelsSampleCount: probe.data?.hotels?.length ?? 0,
    message: probe.ok
      ? `RateHawk (${cfg.environment}) conectada com sucesso.`
      : probe.error || "Falha ao autenticar na RateHawk.",
  };
}

export async function searchRateHawkMulticomplete(query: string) {
  const cfg = getRateHawkConfig();
  const language = cfg.environment === "sandbox" ? "en" : "pt";
  return rateHawkPost<{
    regions?: { id: number; name: string; type: string; country_code: string }[];
    hotels?: { id: string; hid?: number; name: string; region_id: number }[];
  }>("/api/b2b/v3/search/multicomplete/", { query: query.trim(), language }, 12000);
}

async function resolveRegionId(destinationQuery: string, cfg: RateHawkConfig): Promise<{ regionId: number; name: string } | null> {
  const normalizedKey = `${cfg.environment}:${destinationQuery.trim().toLowerCase()}`;
  const cached = regionCache.get(normalizedKey);
  if (cached && Date.now() - cached.ts < CONTENT_CACHE_TTL_MS) {
    return { regionId: cached.regionId, name: cached.name };
  }

  const lookupQuery = DESTINATION_CODE_TO_QUERY[destinationQuery.toUpperCase()] || destinationQuery;
  const res = await searchRateHawkMulticomplete(lookupQuery);
  const firstRegion = res.data?.regions?.[0];
  if (firstRegion?.id) {
    if (regionCache.size > 512) {
      const oldest = regionCache.keys().next().value;
      if (oldest) regionCache.delete(oldest);
    }
    regionCache.set(normalizedKey, { regionId: Number(firstRegion.id), name: firstRegion.name, ts: Date.now() });
    return { regionId: Number(firstRegion.id), name: firstRegion.name };
  }

  // No ambiente Sandbox da RateHawk, apenas regiões de teste (ex.: 2395, 2011, 2734, 6053839) têm inventário
  if (cfg.environment === "sandbox") {
    return { regionId: 2395, name: "Sandbox Test Region (2395)" };
  }

  return null;
}

export async function fetchRateHawkHotelInfo(idOrHid: string | number): Promise<RateHawkHotelContent | null> {
  const cfg = getRateHawkConfig();
  const cacheKey = `${cfg.environment}:${idOrHid}`;
  const cached = hotelInfoCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CONTENT_CACHE_TTL_MS) {
    return cached.data;
  }

  const payload: Record<string, unknown> = {
    language: cfg.environment === "sandbox" ? "en" : "pt",
  };
  if (typeof idOrHid === "number") {
    payload.hid = idOrHid;
  } else {
    payload.id = idOrHid;
  }

  const res = await rateHawkPost<any>("/api/b2b/v3/hotel/info/", payload, 10000);
  const raw = res.data;
  if (!res.ok || !raw) return null;

  const gallery = (Array.isArray(raw.images) ? raw.images : [])
    .map((tpl: string) => formatRateHawkImageUrl(tpl, "1024x768"))
    .filter((u: string | undefined): u is string => Boolean(u))
    .slice(0, 15);

  const facilities: string[] = [];
  if (Array.isArray(raw.amenity_groups)) {
    for (const grp of raw.amenity_groups) {
      if (Array.isArray(grp?.amenities)) {
        for (const item of grp.amenities) {
          if (typeof item === "string" && facilities.length < 24) {
            facilities.push(item);
          }
        }
      }
    }
  }

  const descriptionParts = Array.isArray(raw.description_struct)
    ? raw.description_struct
        .flatMap((s: any) => (Array.isArray(s?.paragraphs) ? s.paragraphs : []))
        .filter((p: unknown): p is string => typeof p === "string")
    : [];

  const content: RateHawkHotelContent = {
    id: String(raw.id || idOrHid),
    hid: typeof raw.hid === "number" ? raw.hid : undefined,
    name: String(raw.name || raw.id || "Hotel"),
    starRating: Math.max(1, Math.min(5, Number(raw.star_rating || 3))),
    address: raw.address ? String(raw.address) : undefined,
    city: raw.region?.name ? String(raw.region.name) : undefined,
    regionName: raw.region?.name ? String(raw.region.name) : undefined,
    latitude: typeof raw.latitude === "number" ? raw.latitude : undefined,
    longitude: typeof raw.longitude === "number" ? raw.longitude : undefined,
    phone: raw.phone ? String(raw.phone) : undefined,
    description: descriptionParts.join("\n\n").slice(0, 2000) || undefined,
    heroImage: gallery[0],
    gallery,
    facilities,
  };

  if (hotelInfoCache.size > 1000) {
    const oldest = hotelInfoCache.keys().next().value;
    if (oldest) hotelInfoCache.delete(oldest);
  }
  hotelInfoCache.set(cacheKey, { data: content, ts: Date.now() });
  return content;
}

export async function searchRateHawkAvailability(params: RateHawkSearchParams): Promise<{
  ok: boolean;
  provider: "ratehawk";
  environment: RateHawkEnvironment;
  checkIn: string;
  checkOut: string;
  regionName?: string;
  total: number;
  hotels: RateHawkNormalizedHotel[];
  message?: string;
}> {
  const cfg = getRateHawkConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      provider: "ratehawk",
      environment: cfg.environment,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      total: 0,
      hotels: [],
      message: "Credenciais RateHawk (RATEHAWK_KEY_ID / RATEHAWK_API_KEY) ainda não configuradas.",
    };
  }

  const currency = cfg.environment === "sandbox" ? "USD" : (params.currency || "BRL").toUpperCase();
  const language = cfg.environment === "sandbox" ? "en" : (params.language || "pt").toLowerCase();
  const residency = (params.residency || "br").toLowerCase();
  const maxHotels = Math.max(1, Math.min(40, params.limit || 25));

  let rawHotels: any[] = [];
  let regionName = params.destinationQuery || "Brasil";

  // 1. Se o cliente buscou hotel específico (property ou hotelIds)
  let targetHotelIds = params.hotelIds?.filter(Boolean) || [];
  if (targetHotelIds.length === 0 && params.property?.trim()) {
    const mc = await searchRateHawkMulticomplete(params.property.trim());
    targetHotelIds = (mc.data?.hotels || []).map((h) => h.id).filter(Boolean).slice(0, 10);
  }

  if (targetHotelIds.length > 0) {
    const serpHotels = await rateHawkPost<{ hotels?: any[] }>(
      "/api/b2b/v3/search/serp/hotels/",
      {
        checkin: params.checkIn,
        checkout: params.checkOut,
        residency,
        language,
        currency,
        ids: targetHotelIds,
        guests: params.guests,
      },
      25000
    );
    if (!serpHotels.ok) {
      return {
        ok: false,
        provider: "ratehawk",
        environment: cfg.environment,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        total: 0,
        hotels: [],
        message: serpHotels.error,
      };
    }
    rawHotels = serpHotels.data?.hotels || [];
  } else {
    let regionId = params.regionId;
    if (!regionId) {
      const resolved = await resolveRegionId(params.destinationQuery || "RIO", cfg);
      if (!resolved) {
        return {
          ok: false,
          provider: "ratehawk",
          environment: cfg.environment,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          total: 0,
          hotels: [],
          message: "Região não encontrada na base da RateHawk.",
        };
      }
      regionId = resolved.regionId;
      regionName = resolved.name;
    }

    const serpRegion = await rateHawkPost<{ hotels?: any[] }>(
      "/api/b2b/v3/search/serp/region/",
      {
        checkin: params.checkIn,
        checkout: params.checkOut,
        residency,
        language,
        currency,
        region_id: regionId,
        guests: params.guests,
      },
      25000
    );

    if (!serpRegion.ok) {
      return {
        ok: false,
        provider: "ratehawk",
        environment: cfg.environment,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        regionName,
        total: 0,
        hotels: [],
        message: serpRegion.error,
      };
    }
    rawHotels = serpRegion.data?.hotels || [];
  }

  const sliced = rawHotels.slice(0, maxHotels);
  const fxRates = await fetchLiveExchangeRates().catch(() => ({ BRL: 1, USD: 5.8, EUR: 6.25 } as Record<string, number>));

  // Busca metadados/fotos em paralelo (concorrência limitada a 8)
  const infoMap = new Map<string, RateHawkHotelContent>();
  const queue = sliced.map((h) => String(h.id || h.hid));
  let idx = 0;
  await Promise.all(
    Array.from({ length: Math.min(8, queue.length) }, async () => {
      while (idx < queue.length) {
        const hotelId = queue[idx++];
        const info = await fetchRateHawkHotelInfo(hotelId).catch(() => null);
        if (info) infoMap.set(hotelId, info);
      }
    })
  );

  const normalizedHotels: RateHawkNormalizedHotel[] = [];

  for (const h of sliced) {
    const hotelId = String(h.id || h.hid || "");
    const rawRates = Array.isArray(h.rates) ? h.rates : [];
    if (!hotelId || rawRates.length === 0) continue;

    const info = infoMap.get(hotelId);
    const roomsMap = new Map<string, RateHawkNormalizedRate[]>();

    let minBRL = Infinity;
    let maxBRL = 0;
    let origCurrency = currency;
    let origMin = Infinity;
    let usedFx = 1;

    for (const r of rawRates) {
      const payment = r.payment_options?.payment_types?.[0];
      const rawAmount = Number(payment?.show_amount ?? payment?.amount ?? 0);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;

      const rateCurrency = String(payment?.show_currency_code || payment?.currency_code || currency).toUpperCase();
      const fx = rateCurrency === "BRL" ? 1 : Number(fxRates[rateCurrency] || 5.8);
      const netBRL = Math.round(rawAmount * fx * 100) / 100;

      if (netBRL < minBRL) {
        minBRL = netBRL;
        origMin = rawAmount;
        origCurrency = rateCurrency;
        usedFx = fx;
      }
      if (netBRL > maxBRL) maxBRL = netBRL;

      const freeCancelBefore = payment?.cancellation_penalties?.free_cancellation_before;
      const policies: { amount: number; from: string }[] = Array.isArray(
        payment?.cancellation_penalties?.policies
      )
        ? payment.cancellation_penalties.policies
            .filter((p: any) => p?.start_at)
            .map((p: any) => ({
              amount: Math.round(Number(p.amount_show || p.amount_charge || rawAmount) * fx * 100) / 100,
              from: String(p.start_at),
            }))
        : [];

      const isRefundable = Boolean(freeCancelBefore) && new Date(freeCancelBefore).getTime() > Date.now();
      const mealCode = String(r.meal || "nomeal").toLowerCase();
      const boardName = MEAL_LABELS_PT[mealCode] || String(r.meal_data?.value || mealCode);
      const roomName = String(r.room_name || "Quarto Standard");

      const normalizedRate: RateHawkNormalizedRate = {
        rateKey: String(r.book_hash || r.match_hash || ""),
        rateClass: isRefundable ? "NOR" : "NRF",
        rateType: "BOOKABLE",
        net: netBRL,
        originalNet: rawAmount,
        originalCurrency: rateCurrency,
        fxRate: fx,
        paymentType: "AT_WEB",
        boardCode: mealCode.toUpperCase(),
        boardName,
        cancellationPolicies: isRefundable && policies.length === 0
          ? [{ amount: netBRL, from: String(freeCancelBefore) }]
          : policies,
      };

      const existingRoomRates = roomsMap.get(roomName) || [];
      existingRoomRates.push(normalizedRate);
      roomsMap.set(roomName, existingRoomRates);
    }

    if (!Number.isFinite(minBRL) || roomsMap.size === 0) continue;

    const rooms: RateHawkNormalizedRoom[] = Array.from(roomsMap.entries()).map(([roomName, rates], rIdx) => ({
      code: `RH-${rIdx + 1}`,
      name: roomName,
      heroImage: info?.heroImage,
      gallery: info?.gallery || [],
      rates: rates.sort((a, b) => a.net - b.net),
    }));

    const stars = info?.starRating || 3;
    const numericCode = typeof h.hid === "number" ? h.hid : info?.hid || Math.abs(
      hotelId.split("").reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
    );

    normalizedHotels.push({
      provider: "ratehawk",
      code: numericCode,
      ratehawkId: hotelId,
      name: info?.name || hotelId.replace(/_/g, " "),
      categoryCode: `${stars}EST`,
      categoryName: `${stars} ESTRELAS`,
      destinationCode: (params.destinationQuery || "RIO").toUpperCase().slice(0, 10),
      destinationName: info?.regionName || regionName,
      zoneName: info?.city || regionName,
      latitude: info?.latitude,
      longitude: info?.longitude,
      minRate: minBRL,
      maxRate: maxBRL || minBRL,
      currency: "BRL",
      originalCurrency: origCurrency,
      originalMinRate: origMin,
      fxRateToBRL: usedFx,
      heroImage: info?.heroImage,
      gallery: info?.gallery || [],
      description: info?.description,
      address: info?.address,
      phone: info?.phone,
      city: info?.city,
      facilities: info?.facilities || [],
      rooms,
    });
  }

  return {
    ok: true,
    provider: "ratehawk",
    environment: cfg.environment,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    regionName,
    total: rawHotels.length,
    hotels: normalizedHotels.sort((a, b) => a.minRate - b.minRate),
  };
}

export async function prebookRateHawkRate(bookHash: string, priceIncreasePercent = 5) {
  return rateHawkPost<any>("/api/b2b/v3/hotel/prebook/", {
    hash: bookHash,
    price_increase_percent: priceIncreasePercent,
  });
}

export async function createRateHawkBookingForm(input: {
  partnerOrderId: string;
  bookHash: string;
  userIp: string;
  language?: string;
}) {
  const cfg = getRateHawkConfig();
  return rateHawkPost<any>("/api/b2b/v3/hotel/order/booking/form/", {
    partner_order_id: input.partnerOrderId,
    book_hash: input.bookHash,
    language: cfg.environment === "sandbox" ? "en" : (input.language || "pt"),
    user_ip: input.userIp,
  });
}

export async function finishRateHawkBooking(input: {
  partnerOrderId: string;
  userEmail: string;
  userPhone: string;
  guests: { first_name: string; last_name: string; is_child?: boolean; age?: number }[];
  paymentType: { type: string; amount: string; currency_code: string };
  language?: string;
}) {
  const cfg = getRateHawkConfig();
  return rateHawkPost<any>("/api/b2b/v3/hotel/order/booking/finish/", {
    user: {
      email: input.userEmail,
      phone: input.userPhone,
    },
    partner: {
      partner_order_id: input.partnerOrderId,
    },
    language: cfg.environment === "sandbox" ? "en" : (input.language || "pt"),
    rooms: [{ guests: input.guests }],
    payment_type: input.paymentType,
  });
}

export async function checkRateHawkBookingStatus(partnerOrderId: string) {
  return rateHawkPost<any>("/api/b2b/v3/hotel/order/booking/finish/status/", {
    partner_order_id: partnerOrderId,
  });
}

export async function cancelRateHawkBooking(partnerOrderId: string) {
  return rateHawkPost<any>("/api/b2b/v3/hotel/order/cancel/", {
    partner_order_id: partnerOrderId,
  });
}

import { NextRequest, NextResponse } from "next/server";
import { searchRateHawkAvailability } from "@/lib/ratehawk";
import { calculateVellutoPricing } from "@/lib/pricingEngine";
import { checkIpRateLimit } from "@/lib/rateLimit";

interface CacheEntry {
  timestamp: number;
  payload: unknown;
}

const availabilityCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 3 * 60 * 1000;

function dateInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function GET(request: NextRequest) {
  const rate = checkIpRateLimit(request, "ratehawk-availability", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Muitas buscas seguidas. Aguarde alguns segundos." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const checkIn = (searchParams.get("checkIn") || "").trim();
    const checkOut = (searchParams.get("checkOut") || "").trim();
    const destination = (searchParams.get("destinationCode") || searchParams.get("destination") || "RIO").trim();
    const property = (searchParams.get("property") || "").trim().slice(0, 120);
    const regionIdRaw = searchParams.get("regionId");
    const regionId = regionIdRaw && /^\d+$/.test(regionIdRaw) ? Number(regionIdRaw) : undefined;
    const adults = Math.max(1, Math.min(20, Number(searchParams.get("adults") || "2")));
    const children = Math.max(0, Math.min(10, Number(searchParams.get("children") || "0")));
    const infants = Math.max(0, Math.min(10, Number(searchParams.get("infants") || "0")));
    const limit = Math.max(1, Math.min(40, Number(searchParams.get("limit") || "25")));
    const forceRefresh = searchParams.get("refresh") === "true";

    if (
      ![adults, children, infants].every(Number.isSafeInteger) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) ||
      checkIn < dateInBrazil() ||
      checkOut <= checkIn
    ) {
      return NextResponse.json(
        { ok: false, message: "Confira as datas (YYYY-MM-DD) e a quantidade de hóspedes." },
        { status: 400 }
      );
    }

    const cacheKey = JSON.stringify([destination.toUpperCase(), regionId, property, checkIn, checkOut, adults, children, infants, limit]);
    const cached = availabilityCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return NextResponse.json(cached.payload, { headers: { "Cache-Control": "no-store" } });
    }

    const childAges = [
      ...Array.from({ length: children }, () => 8),
      ...Array.from({ length: infants }, () => 1),
    ];

    const result = await searchRateHawkAvailability({
      checkIn,
      checkOut,
      destinationQuery: destination,
      regionId,
      property: property || undefined,
      guests: [{ adults, children: childAges }],
      limit,
    });

    const enrichedHotels = result.hotels.map((hotel) => {
      const netRate = Math.max(1, Number(hotel.minRate || 100));
      const barRate = Math.max(Math.round(netRate * 1.3), Math.round(netRate * 1.45));
      let clubPricing;
      try {
        const p = calculateVellutoPricing(netRate, barRate, 0.15);
        clubPricing = {
          barRate,
          memberPixPrice: p.pix.pixPrice,
          savingsVsBar: p.pix.savingsVsBar,
          savingsPercent: p.pix.savingsVsBarPercent,
          creditCardInstallments: p.creditCard.installments.map(
            ({ installments, totalCharged, installmentValue, isInterestFreeLabel }) => ({
              installments,
              totalCharged,
              installmentValue,
              isInterestFreeLabel,
            })
          ),
        };
      } catch {
        const pixPrice = Math.round(netRate * 1.15 * 100) / 100;
        clubPricing = {
          barRate,
          memberPixPrice: pixPrice,
          savingsVsBar: Math.round((barRate - pixPrice) * 100) / 100,
          savingsPercent: Math.round(((barRate - pixPrice) / barRate) * 100),
          creditCardInstallments: [],
        };
      }
      return {
        ...hotel,
        hospedeClubPricing: clubPricing,
      };
    });

    const payload = {
      ok: result.ok,
      provider: "ratehawk",
      environment: result.environment,
      checkIn: result.checkIn,
      checkOut: result.checkOut,
      regionName: result.regionName,
      total: result.total,
      hotels: enrichedHotels,
      message: result.message,
    };

    if (result.ok) {
      if (availabilityCache.size >= 128) {
        const oldest = availabilityCache.keys().next().value;
        if (oldest) availabilityCache.delete(oldest);
      }
      availabilityCache.set(cacheKey, { timestamp: Date.now(), payload });
    }

    return NextResponse.json(payload, {
      status: result.ok ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar RateHawk.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

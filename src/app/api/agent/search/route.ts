import { NextRequest, NextResponse } from "next/server";
import { findBrazilHotelbedsCodes, searchHotelbedsAvailability } from "@/lib/hotelbeds";
import { calculateVellutoPricing } from "@/lib/pricingEngine";
import { getSyncExchangeRateToBRL } from "@/lib/currency";
import { constantTimeEqual } from "@/lib/adminSession";
import { checkIpRateLimit } from "@/lib/rateLimit";

function isAuthorizedAgentRequest(request: NextRequest): boolean {
  const expected = (
    process.env.AGENT_API_SECRET ||
    process.env.WACLI_API_KEY ||
    process.env.WACLI_TOKEN ||
    ""
  ).trim();
  if (!expected) return false;
  const auth = request.headers.get("authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim() || request.headers.get("x-agent-api-key")?.trim() || "";
  return Boolean(supplied) && supplied.length <= 512 && constantTimeEqual(supplied, expected);
}

function dateInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function calcNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((end - start) / 86400000));
}

function extractStars(categoryCode?: string, categoryName?: string): number {
  const source = `${categoryCode || ""} ${categoryName || ""}`;
  const match = source.match(/(\d)/);
  return match ? Number(match[1]) : 0;
}

function toMemberPixPrice(netBRL: number, barBRL?: number): number {
  const safeNet = Math.max(1, Number(netBRL || 0));
  const safeBar = Math.max(Math.round(safeNet * 1.3), Number(barBRL || Math.round(safeNet * 1.45)));
  try {
    return calculateVellutoPricing(safeNet, safeBar, 0.15).pix.pixPrice;
  } catch {
    return Math.round(safeNet * 1.15 * 100) / 100;
  }
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedAgentRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "Autorização necessária (Bearer AGENT_API_SECRET)." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const rate = checkIpRateLimit(request, "agent-search", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Limite de consultas atingido. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }
  try {
    const { searchParams } = new URL(request.url);
    const checkIn = (searchParams.get("checkIn") || "").trim();
    const checkOut = (searchParams.get("checkOut") || "").trim();
    const destinationCode = (searchParams.get("destinationCode") || "RIO").trim().toUpperCase();
    const property = (searchParams.get("property") || "").trim().slice(0, 120);
    const adults = Math.max(1, Math.min(20, Number(searchParams.get("adults") || "2")));
    const children = Math.max(0, Math.min(20, Number(searchParams.get("children") || "0")));
    const infants = Math.max(0, Math.min(10, Number(searchParams.get("infants") || "0")));
    const starsParam = (searchParams.get("stars") || "").trim();
    const requestedStars = /^[1-5]$/.test(starsParam) ? Number(starsParam) : null;
    const limit = Math.max(1, Math.min(10, Number(searchParams.get("limit") || "5")));
    const roomsPerHotel = Math.max(1, Math.min(3, Number(searchParams.get("roomsPerHotel") || "2")));

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) ||
      checkIn < dateInBrazil() ||
      checkOut <= checkIn
    ) {
      return NextResponse.json(
        { ok: false, message: "Datas inválidas. Informe checkIn e checkOut no formato YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const nights = calcNights(checkIn, checkOut);
    const options = {
      checkIn,
      checkOut,
      destinationCode,
      occupancies: [
        {
          rooms: 1,
          adults,
          children: children + infants,
          ...(children + infants > 0
            ? {
                paxes: [
                  ...Array.from({ length: children }, () => ({ type: "CH" as const, age: 8 })),
                  ...Array.from({ length: infants }, () => ({ type: "CH" as const, age: 1 })),
                ],
              }
            : {}),
        },
      ],
    };

    let result;
    if (property) {
      const codes = await findBrazilHotelbedsCodes(property).catch(() => null);
      if (codes?.length) {
        result = await searchHotelbedsAvailability({ ...options, hotelCodes: codes.slice(0, 200) });
      } else {
        result = await searchHotelbedsAvailability(options);
      }
    } else {
      result = await searchHotelbedsAvailability(options);
    }

    if (!result.ok || !Array.isArray(result.hotels)) {
      return NextResponse.json(
        { ok: false, message: result.message || "Falha ao consultar disponibilidade." },
        { status: 502 }
      );
    }

    const mapped = result.hotels
      .map((hotel: any) => {
        const rawCurrency = String(hotel.originalCurrency || hotel.currency || "BRL").trim().toUpperCase();
        const isAlreadyConverted = hotel.currency === "BRL" && Boolean(hotel.fxRateToBRL);
        const fxMultiplier =
          hotel.currency === "BRL" && !hotel.originalCurrency
            ? 1
            : Number(hotel.fxRateToBRL || getSyncExchangeRateToBRL(rawCurrency) || 1);

        const stars = extractStars(hotel.categoryCode, hotel.categoryName);

        const rooms = (Array.isArray(hotel.rooms) ? hotel.rooms : [])
          .flatMap((room: any) => {
            const rates = Array.isArray(room.rates) ? room.rates : [];
            if (rates.length === 0) return [];
            const cheapestRate = [...rates].sort((a: any, b: any) => Number(a.net || Infinity) - Number(b.net || Infinity))[0];
            const rawNet = Number(cheapestRate.net || 0);
            if (rawNet <= 0) return [];
            const netBRL = isAlreadyConverted
              ? rawNet
              : Math.round(rawNet * fxMultiplier * 100) / 100;
            const totalPix = toMemberPixPrice(netBRL);
            const policies = Array.isArray(cheapestRate.cancellationPolicies)
              ? cheapestRate.cancellationPolicies
              : [];
            const isRefundable =
              String(cheapestRate.rateClass || "").toUpperCase() !== "NRF" &&
              policies.length > 0 &&
              Boolean(policies[0]?.from);

            return [
              {
                name: String(room.name || "Quarto Standard"),
                boardName: String(cheapestRate.boardName || "Somente hospedagem"),
                totalPix,
                dailyRate: Math.round((totalPix / nights) * 100) / 100,
                refundable: isRefundable,
                freeCancellationUntil: isRefundable ? String(policies[0].from).slice(0, 10) : null,
              },
            ];
          })
          .sort((a: any, b: any) => a.totalPix - b.totalPix);

        const cheapestRoom = rooms[0];
        if (!cheapestRoom) return null;

        return {
          name: String(hotel.name || "Hotel"),
          stars,
          categoryName: String(hotel.categoryName || ""),
          zone: String(hotel.zoneName || hotel.destinationName || destinationCode),
          address: String(hotel.address || ""),
          memberPixTotal: cheapestRoom.totalPix,
          dailyRate: cheapestRoom.dailyRate,
          rooms: rooms.slice(0, roomsPerHotel),
        };
      })
      .filter((h: any): h is NonNullable<typeof h> => h !== null);

    let filtered = mapped;
    let starsFallbackUsed = false;
    if (requestedStars !== null) {
      const exactMatches = mapped.filter((h: any) => h.stars === requestedStars);
      if (exactMatches.length > 0) {
        filtered = exactMatches;
      } else {
        starsFallbackUsed = true;
      }
    }

    const sortedCheapest = filtered
      .sort((a: any, b: any) => a.memberPixTotal - b.memberPixTotal)
      .slice(0, limit);

    return NextResponse.json({
      ok: true,
      destinationCode,
      property: property || null,
      checkIn,
      checkOut,
      nights,
      adults,
      children,
      starsRequested: requestedStars,
      starsFallbackUsed,
      totalAvailable: mapped.length,
      totalReturned: sortedCheapest.length,
      bookingUrl: "https://hospedeclub.com.br",
      hotels: sortedCheapest,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao buscar tarifas para o agente.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

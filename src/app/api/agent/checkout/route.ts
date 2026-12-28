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

function getMercadoPagoAccessToken(): string {
  const mode = (process.env.CHECKOUT_MODE || "").trim().toLowerCase();
  if (mode === "test") {
    return (
      process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim() ||
      process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
      process.env.MP_ACCESS_TOKEN?.trim() ||
      ""
    );
  }
  return (
    process.env.MERCADOPAGO_PROD_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim() ||
    process.env.MP_ACCESS_TOKEN?.trim() ||
    ""
  );
}

async function createMercadoPagoPixCode(input: {
  reference: string;
  amount: number;
  description: string;
  payerName: string;
  payerEmail: string;
  payerCpf: string;
}): Promise<{ qrCode: string | null; error: string | null }> {
  const accessToken = getMercadoPagoAccessToken();
  if (!accessToken) return { qrCode: null, error: "Access Token não configurado." };
  const parts = input.payerName.trim().split(/\s+/);
  const firstName = parts[0] || "Cliente";
  const lastName = parts.slice(1).join(" ") || "HospedeClub";
  const cleanCpf = input.payerCpf.replace(/\D/g, "");
  try {
    const res = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `hc-wa-${input.reference}`,
      },
      body: JSON.stringify({
        transaction_amount: Number(input.amount.toFixed(2)),
        description: input.description.slice(0, 250),
        payment_method_id: "pix",
        external_reference: input.reference,
        payer: {
          email: input.payerEmail,
          first_name: firstName,
          last_name: lastName,
          identification: { type: "CPF", number: cleanCpf },
        },
        notification_url: "https://hospedeclub.com.br/api/webhooks/payment",
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    const qrCode = data?.point_of_interaction?.transaction_data?.qr_code;
    if (res.ok && qrCode) {
      return { qrCode: String(qrCode), error: null };
    }
    const errMsg =
      data?.message ||
      data?.cause?.[0]?.description ||
      `HTTP ${res.status} ao gerar Pix no Mercado Pago`;
    console.warn("[Agent Checkout] Pix error:", errMsg);
    return { qrCode: null, error: String(errMsg) };
  } catch (err: unknown) {
    return {
      qrCode: null,
      error: err instanceof Error ? err.message : "Falha ao gerar Pix.",
    };
  }
}

function normalize(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function dateInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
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

async function createCheckoutProLink(input: {
  reference: string;
  title: string;
  amount: number;
  payerName: string;
  payerEmail: string;
  payerCpf: string;
  payerPhone: string;
  paymentMethod: "pix" | "card" | "both";
}): Promise<{ ok: boolean; paymentUrl?: string; preferenceId?: string; isSimulation: boolean; message?: string }> {
  const accessToken = getMercadoPagoAccessToken();

  if (!accessToken) {
    return {
      ok: true,
      isSimulation: true,
      paymentUrl: `https://hospedeclub.com.br/?ref=${encodeURIComponent(input.reference)}`,
      preferenceId: `PREF-SIM-${Date.now()}`,
      message: "Modo simulação: configure MERCADOPAGO_ACCESS_TOKEN para gerar links reais do Mercado Pago.",
    };
  }

  const nameParts = input.payerName.trim().split(/\s+/);
  const firstName = nameParts[0] || "Cliente";
  const lastName = nameParts.slice(1).join(" ") || "HospedeClub";
  const cleanCpf = input.payerCpf.replace(/\D/g, "");
  const cleanPhone = input.payerPhone.replace(/\D/g, "");

  const excludedPaymentTypes =
    input.paymentMethod === "card"
      ? [{ id: "bank_transfer" }, { id: "ticket" }]
      : [{ id: "ticket" }];

  const payload = {
    external_reference: input.reference,
    items: [
      {
        id: input.reference,
        title: input.title.slice(0, 250),
        quantity: 1,
        currency_id: "BRL",
        unit_price: Number(input.amount.toFixed(2)),
      },
    ],
    payer: {
      name: firstName,
      surname: lastName,
      email: input.payerEmail,
      identification: { type: "CPF", number: cleanCpf },
      ...(cleanPhone.length >= 10
        ? { phone: { area_code: cleanPhone.slice(-11, -9), number: cleanPhone.slice(-9) } }
        : {}),
    },
    payment_methods: {
      excluded_payment_types: excludedPaymentTypes,
      installments: 12,
    },
    back_urls: {
      success: "https://hospedeclub.com.br",
      pending: "https://hospedeclub.com.br",
      failure: "https://hospedeclub.com.br",
    },
    auto_return: "approved",
    notification_url: "https://hospedeclub.com.br/api/webhooks/payment",
    statement_descriptor: "HOSPEDE CLUB",
  };

  try {
    const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        isSimulation: false,
        message: data?.message || "Erro ao criar link no Mercado Pago.",
      };
    }

    return {
      ok: true,
      isSimulation: false,
      preferenceId: String(data.id || ""),
      paymentUrl: String(data.init_point || data.sandbox_init_point || ""),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      isSimulation: false,
      message: err instanceof Error ? err.message : "Falha de comunicação com o Mercado Pago.",
    };
  }
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedAgentRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "Autorização necessária (Bearer AGENT_API_SECRET)." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const rate = checkIpRateLimit(request, "agent-checkout", 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Limite de gerações de checkout atingido. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }
  try {
    const body = await request.json();

    const destinationCode = String(body.destinationCode || "RIO").trim().toUpperCase();
    const hotelName = String(body.hotelName || "").trim();
    const roomName = String(body.roomName || "").trim();
    const checkIn = String(body.checkIn || "").trim();
    const checkOut = String(body.checkOut || "").trim();
    const adults = Math.max(1, Math.min(20, Number(body.adults || 2)));
    const children = Math.max(0, Math.min(20, Number(body.children || 0)));

    const guestName = String(body.guestName || "").trim();
    const guestCpf = String(body.guestCpf || "").replace(/\D/g, "");
    const guestEmail = String(body.guestEmail || "").trim().toLowerCase();
    const guestPhone = String(body.guestPhone || "").replace(/\D/g, "");
    const rawMethod = String(body.paymentMethod || "pix").trim().toLowerCase();
    const paymentMethod: "pix" | "card" | "both" =
      rawMethod.includes("cart") || rawMethod.includes("card")
        ? "card"
        : rawMethod.includes("amb") || rawMethod.includes("both")
        ? "both"
        : "pix";

    const missing: string[] = [];
    if (!hotelName) missing.push("hotelName");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || checkIn < dateInBrazil()) missing.push("checkIn válido (YYYY-MM-DD)");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkOut) || checkOut <= checkIn) missing.push("checkOut válido (YYYY-MM-DD)");
    if (guestName.length < 3) missing.push("guestName (nome completo)");
    if (guestCpf.length !== 11) missing.push("guestCpf (11 dígitos)");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) missing.push("guestEmail válido");
    if (guestPhone.length < 10) missing.push("guestPhone (com DDD)");

    if (missing.length > 0) {
      return NextResponse.json(
        { ok: false, message: `Dados obrigatórios faltando ou inválidos: ${missing.join(", ")}.` },
        { status: 400 }
      );
    }

    // Revalida tarifa ao vivo na Hotelbeds (nunca confia em preço enviado pelo cliente/IA)
    const options = {
      checkIn,
      checkOut,
      destinationCode,
      occupancies: [
        {
          rooms: 1,
          adults,
          children,
          ...(children > 0 ? { paxes: Array.from({ length: children }, () => ({ type: "CH" as const, age: 8 })) } : {}),
        },
      ],
    };

    const codes = await findBrazilHotelbedsCodes(hotelName).catch(() => null);
    const avail = codes?.length
      ? await searchHotelbedsAvailability({ ...options, hotelCodes: codes.slice(0, 100) })
      : await searchHotelbedsAvailability(options);

    if (!avail.ok || !Array.isArray(avail.hotels) || avail.hotels.length === 0) {
      return NextResponse.json(
        { ok: false, message: "Não foi possível confirmar disponibilidade atual para esse hotel/período." },
        { status: 502 }
      );
    }

    const normHotel = normalize(hotelName);
    const matchedHotel =
      avail.hotels.find((h: any) => normalize(h.name) === normHotel) ||
      avail.hotels.find((h: any) => normalize(h.name).includes(normHotel) || normHotel.includes(normalize(h.name)));

    if (!matchedHotel) {
      return NextResponse.json(
        { ok: false, message: `Hotel "${hotelName}" não encontrado com disponibilidade para essas datas.` },
        { status: 404 }
      );
    }

    const rawCurrency = String(matchedHotel.originalCurrency || matchedHotel.currency || "BRL").trim().toUpperCase();
    const isAlreadyConverted = matchedHotel.currency === "BRL" && Boolean(matchedHotel.fxRateToBRL);
    const fxMultiplier =
      matchedHotel.currency === "BRL" && !matchedHotel.originalCurrency
        ? 1
        : Number(matchedHotel.fxRateToBRL || getSyncExchangeRateToBRL(rawCurrency) || 1);

    const allRooms = (Array.isArray(matchedHotel.rooms) ? matchedHotel.rooms : [])
      .flatMap((room: any) => {
        const rates = Array.isArray(room.rates) ? room.rates : [];
        if (rates.length === 0) return [];
        const cheapestRate = [...rates].sort((a: any, b: any) => Number(a.net || Infinity) - Number(b.net || Infinity))[0];
        const rawNet = Number(cheapestRate.net || 0);
        if (rawNet <= 0) return [];
        const netBRL = isAlreadyConverted ? rawNet : Math.round(rawNet * fxMultiplier * 100) / 100;
        const totalPix = toMemberPixPrice(netBRL);
        return [
          {
            name: String(room.name || "Quarto Standard"),
            boardName: String(cheapestRate.boardName || "Somente hospedagem"),
            totalPix,
          },
        ];
      })
      .sort((a: any, b: any) => a.totalPix - b.totalPix);

    const normRoom = normalize(roomName);
    const matchedRoom =
      (normRoom &&
        allRooms.find(
          (r: any) => normalize(r.name).includes(normRoom) || normRoom.includes(normalize(r.name))
        )) ||
      allRooms[0];

    if (!matchedRoom) {
      return NextResponse.json(
        { ok: false, message: "Não há quartos disponíveis para essa seleção no momento." },
        { status: 404 }
      );
    }

    const reference = `HC-WA-${Date.now().toString(36).toUpperCase()}`;
    const description = `Hóspede Club - ${matchedHotel.name} (${matchedRoom.name}) ${checkIn} a ${checkOut}`;

    // Cria link seguro Checkout Pro (suporta Pix e Cartão em até 12x)
    const linkResult = await createCheckoutProLink({
      reference,
      title: description,
      amount: matchedRoom.totalPix,
      payerName: guestName,
      payerEmail: guestEmail,
      payerCpf: guestCpf,
      payerPhone: guestPhone,
      paymentMethod,
    });

    if (!linkResult.ok) {
      return NextResponse.json(
        { ok: false, message: linkResult.message || "Falha ao gerar link de pagamento." },
        { status: 502 }
      );
    }

    // Se for Pix, também gera o código Pix Copia e Cola direto para enviar no WhatsApp
    let pixCopyPaste: string | null = null;
    let pixError: string | null = null;
    if (paymentMethod === "pix" || paymentMethod === "both") {
      const pixRes = await createMercadoPagoPixCode({
        reference,
        amount: matchedRoom.totalPix,
        description,
        payerName: guestName,
        payerEmail: guestEmail,
        payerCpf: guestCpf,
      });
      pixCopyPaste = pixRes.qrCode;
      pixError = pixRes.error;
    }

    return NextResponse.json({
      ok: true,
      reference,
      hotelName: matchedHotel.name,
      roomName: matchedRoom.name,
      boardName: matchedRoom.boardName,
      checkIn,
      checkOut,
      adults,
      children,
      totalAmount: matchedRoom.totalPix,
      paymentMethod,
      paymentUrl: linkResult.paymentUrl,
      pixCopyPaste,
      pixError,
      isSimulation: linkResult.isSimulation,
      message: linkResult.message || "Link de pagamento gerado com sucesso.",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao gerar checkout pelo agente.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

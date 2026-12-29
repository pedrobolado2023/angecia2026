import { NextRequest, NextResponse } from "next/server";
import { sendMetaCapiEvent } from "@/lib/metaCapi";
import { checkIpRateLimit } from "@/lib/rateLimit";

const ALLOWED_EVENTS = new Set([
  "PageView",
  "Search",
  "ViewContent",
  "Lead",
  "InitiateCheckout",
  "AddPaymentInfo",
  "Purchase",
]);

function readClientIp(request: NextRequest): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || undefined;
  return request.headers.get("x-real-ip")?.trim() || undefined;
}

export async function GET() {
  const pixelId = (
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    ""
  ).trim();
  const safeId = /^\d{5,30}$/.test(pixelId) ? pixelId : "";
  return NextResponse.json(
    { pixelId: safeId },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}

export async function POST(request: NextRequest) {
  const rate = checkIpRateLimit(request, "tracking-meta", 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Muitas requisições." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "Payload inválido." }, { status: 400 });
    }

    const eventName = String(body.eventName || "").trim();
    const eventId = String(body.eventId || "").trim().slice(0, 128);

    if (!ALLOWED_EVENTS.has(eventName) || !eventId) {
      return NextResponse.json({ ok: false, error: "Evento ou eventId inválido." }, { status: 400 });
    }

    const fbcFromCookie = request.cookies.get("_fbc")?.value;
    const fbpFromCookie = request.cookies.get("_fbp")?.value;
    const userData = body.userData && typeof body.userData === "object" ? body.userData : {};

    const result = await sendMetaCapiEvent({
      eventName: eventName as Parameters<typeof sendMetaCapiEvent>[0]["eventName"],
      eventId,
      eventSourceUrl: typeof body.eventSourceUrl === "string" ? body.eventSourceUrl.slice(0, 500) : undefined,
      customData: body.customData && typeof body.customData === "object" ? body.customData : undefined,
      userData: {
        email: typeof userData.email === "string" ? userData.email : undefined,
        phone: typeof userData.phone === "string" ? userData.phone : undefined,
        firstName: typeof userData.firstName === "string" ? userData.firstName : undefined,
        lastName: typeof userData.lastName === "string" ? userData.lastName : undefined,
        externalId: typeof userData.externalId === "string" ? userData.externalId : undefined,
        clientIpAddress: readClientIp(request),
        clientUserAgent: request.headers.get("user-agent") || undefined,
        fbc: (typeof body.fbc === "string" && body.fbc) || fbcFromCookie || undefined,
        fbp: (typeof body.fbp === "string" && body.fbp) || fbpFromCookie || undefined,
      },
    });

    return NextResponse.json(
      { ok: result.ok, skipped: Boolean(result.skipped) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

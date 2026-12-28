import { NextRequest, NextResponse } from "next/server";
import { resendCustomerWhatsAppCode } from "@/lib/customerStore";
import { sendWhatsAppVerificationCode } from "@/lib/wacliService";
import { sendVerificationCodeEmail } from "@/lib/voucherEmail";
import { getPostgresPool, issuePostgresCode } from "@/lib/postgres";
import { customerSessionConfigured } from "@/lib/customerSession";
import { checkIpRateLimit } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  const rate = checkIpRateLimit(request, "auth-resend-code", 5, 15 * 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Aguarde alguns minutos antes de solicitar outro código." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "private, no-store" } }
    );
  }
  if (!customerSessionConfigured()) {
    return NextResponse.json({ ok: false, error: "Verificação temporariamente indisponível." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  const identifier = body?.identifier;
  if (typeof identifier !== "string" || !identifier.trim() || identifier.length > 254) {
    return NextResponse.json({ ok: false, error: "Informe o identificador do cadastro." }, { status: 400 });
  }
  try {
    const issued = getPostgresPool() ? await issuePostgresCode(identifier) : resendCustomerWhatsAppCode(identifier);
    if (issued) {
      await Promise.allSettled([
        sendWhatsAppVerificationCode({
          phone: issued.customer.whatsapp, code: issued.newCode, customerName: issued.customer.fullName,
        }),
        sendVerificationCodeEmail({
          to: issued.customer.email, customerName: issued.customer.fullName, code: issued.newCode, purpose: "signup",
        }),
      ]);
    }
  } catch {
    // A resposta não revela se o cadastro existe.
  }
  return NextResponse.json({
    ok: true, message: "Se o cadastro estiver ativo e puder receber outro código, ele será enviado ao WhatsApp e ao e-mail cadastrados.",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

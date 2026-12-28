import { NextRequest, NextResponse } from "next/server";
import { registerCustomerProfile, CustomerAddress } from "@/lib/customerStore";
import { sendWhatsAppVerificationCode } from "@/lib/wacliService";
import { sendVerificationCodeEmail, sendWelcomeMemberEmail } from "@/lib/voucherEmail";
import { customerSessionConfigured, publicCustomer, setCustomerSession } from "@/lib/customerSession";
import { findCustomerInPostgres, getPostgresPool, saveCustomerToPostgres } from "@/lib/postgres";
import { isValidCPF } from "@/lib/cpfValidator";
import { sendMetaCapiEvent } from "@/lib/metaCapi";
import { checkIpRateLimit } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  const rate = checkIpRateLimit(request, "auth-register", 6, 15 * 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "private, no-store" } }
    );
  }
  if (!customerSessionConfigured()) {
    return NextResponse.json({ ok: false, error: "Cadastro temporariamente indisponível." }, { status: 503 });
  }
  try {
    const body = await request.json();
    const {
      fullName = "",
      country = "Brasil",
      whatsapp = "",
      cpf = "",
      email = "",
      password = "",
      address,
    } = body;

    if ([fullName, country, whatsapp, cpf, email, password].some((value) => typeof value !== "string") ||
        fullName.length > 160 || country.length > 80 || email.length > 254 || whatsapp.length > 40 || cpf.length > 25 || password.length > 256) {
      return NextResponse.json({ ok: false, error: "Confira os dados do cadastro." }, { status: 400 });
    }

    const cleanCountry = country.trim() || "Brasil";
    const isBrazil = ["brasil", "brazil", "br"].includes(cleanCountry.toLowerCase());

    // Validação dos campos obrigatórios
    if (!fullName.trim()) {
      return NextResponse.json(
        { ok: false, error: "Informe seu Nome Completo." },
        { status: 400 }
      );
    }

    const phoneDigits = whatsapp.replace(/\D/g, "");
    if (!whatsapp.trim() || phoneDigits.length < (isBrazil ? 10 : 8) || phoneDigits.length > 16) {
      return NextResponse.json(
        { ok: false, error: isBrazil ? "Informe um telefone WhatsApp válido com DDD." : "Informe um telefone internacional válido com código do país." },
        { status: 400 }
      );
    }

    const cleanDoc = isBrazil
      ? cpf.replace(/\D/g, "")
      : cpf.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 20);
    if (isBrazil ? !isValidCPF(cleanDoc) : cleanDoc.length < 5) {
      return NextResponse.json(
        { ok: false, error: isBrazil ? "Informe um CPF válido com 11 dígitos." : "Informe um número de passaporte ou documento nacional válido (mínimo 5 caracteres)." },
        { status: 400 }
      );
    }

    if (!email.trim() || !email.includes("@")) {
      return NextResponse.json(
        { ok: false, error: "Informe um endereço de e-mail válido." },
        { status: 400 }
      );
    }

    if (!address || !address.cep || !address.street || !address.city || !address.state) {
      return NextResponse.json(
        {
          ok: false,
          error: isBrazil
            ? "Endereço incompleto. Preencha CEP, Rua, Cidade e Estado."
            : "Endereço incompleto. Preencha Código Postal, Rua, Cidade e Estado/Província.",
        },
        { status: 400 }
      );
    }

    const customerAddress: CustomerAddress = {
      cep: String(address.cep).trim().slice(0, 20),
      street: String(address.street).trim().slice(0, 200),
      number: String(address.number || "S/N").trim().slice(0, 50),
      complement: address.complement ? String(address.complement).trim().slice(0, 100) : undefined,
      neighborhood: String(address.neighborhood || "").trim().slice(0, 100),
      city: String(address.city).trim().slice(0, 100),
      state: String(address.state).trim().slice(0, 20),
    };

    const db = getPostgresPool();
    if (db && (await findCustomerInPostgres(email) || (isBrazil && await findCustomerInPostgres(cleanDoc)))) {
      return NextResponse.json({ ok: false, error: "Cadastro já existente. Entre ou solicite outro código." }, { status: 409 });
    }

    const cleanPassword = password ? String(password).trim() : undefined;
    // Usuários internacionais com senha definida têm a conta ativada na hora sem depender do gateway WhatsApp brasileiro.
    const autoVerify = !isBrazil && Boolean(cleanPassword && cleanPassword.length >= 6);

    const { customer, verificationCode } = registerCustomerProfile({
      fullName: fullName.trim(),
      country: cleanCountry,
      whatsapp: whatsapp.trim(),
      cpf: cleanDoc,
      email: email.trim(),
      password: cleanPassword,
      autoVerify,
      address: customerAddress,
    });

    if (db) {
      const persisted = await saveCustomerToPostgres(customer, verificationCode);
      if (!persisted.success) {
        return NextResponse.json({ ok: false, error: "Não foi possível concluir o cadastro." }, { status: 409 });
      }
    }

    if (autoVerify) {
      sendMetaCapiEvent({
        eventName: "Lead",
        eventId:
          typeof body.metaEventId === "string" && body.metaEventId.trim()
            ? body.metaEventId.trim().slice(0, 128)
            : `lead_reg_${customer.id}`,
        eventSourceUrl: request.headers.get("referer") || undefined,
        userData: {
          email: customer.email,
          phone: customer.whatsapp,
          firstName: customer.fullName.split(/\s+/)[0],
          lastName: customer.fullName.split(/\s+/).slice(1).join(" "),
          externalId: customer.id,
          country: isBrazil ? "br" : undefined,
          clientIpAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim(),
          clientUserAgent: request.headers.get("user-agent") || undefined,
          fbc: body.metaAttribution?.fbc || request.cookies.get("_fbc")?.value,
          fbp: body.metaAttribution?.fbp || request.cookies.get("_fbp")?.value,
        },
        customData: {
          content_name: "member_registration",
          content_category: "signup",
        },
      }).catch(() => {});
      await sendWelcomeMemberEmail({
        to: customer.email,
        customerName: customer.fullName,
        memberId: customer.id,
      }).catch(() => {});
      const response = NextResponse.json(
        {
          ok: true,
          autoVerified: true,
          customerId: customer.id,
          customer: publicCustomer(customer),
          message: "Cadastro internacional concluído com sucesso! Você já está conectado.",
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
      setCustomerSession(response, customer);
      return response;
    }

    const [waResult, emailResult] = await Promise.allSettled([
      sendWhatsAppVerificationCode({
        phone: customer.whatsapp, code: verificationCode, customerName: customer.fullName,
      }),
      sendVerificationCodeEmail({
        to: customer.email, customerName: customer.fullName, code: verificationCode, purpose: "signup",
      }),
    ]);
    const waOk = waResult.status === "fulfilled" && waResult.value.success && !waResult.value.mockMode;
    const emailOk = emailResult.status === "fulfilled" && emailResult.value.sent;
    const message =
      waOk && emailOk
        ? "Enviamos seu código de 6 dígitos pelo WhatsApp e por e-mail. Confirme o código para entrar."
        : waOk
          ? "Enviamos um código para o seu WhatsApp. Confirme o código para entrar."
          : emailOk
            ? "Enviamos seu código de 6 dígitos para o seu e-mail. Confirme o código para entrar."
            : "Cadastro pendente de confirmação. Não foi possível enviar o código agora. Solicite o reenvio.";
    sendMetaCapiEvent({
      eventName: "Lead",
      eventId:
        typeof body.metaEventId === "string" && body.metaEventId.trim()
          ? body.metaEventId.trim().slice(0, 128)
          : `lead_reg_${customer.id}`,
      eventSourceUrl: request.headers.get("referer") || undefined,
      userData: {
        email: customer.email,
        phone: customer.whatsapp,
        firstName: customer.fullName.split(/\s+/)[0],
        lastName: customer.fullName.split(/\s+/).slice(1).join(" "),
        externalId: customer.id,
        country: isBrazil ? "br" : undefined,
        clientIpAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim(),
        clientUserAgent: request.headers.get("user-agent") || undefined,
        fbc: body.metaAttribution?.fbc || request.cookies.get("_fbc")?.value,
        fbp: body.metaAttribution?.fbp || request.cookies.get("_fbp")?.value,
      },
      customData: {
        content_name: "member_registration",
        content_category: "signup",
      },
    }).catch(() => {});
    return NextResponse.json({
      ok: true,
      customerId: customer.id,
      message,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Não foi possível concluir o cadastro." }, { status: 400 });
  }
}

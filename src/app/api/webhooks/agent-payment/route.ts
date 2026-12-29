import { NextRequest, NextResponse } from "next/server";
import { getPostgresPool } from "@/lib/postgres";
import {
  ensureAgentOrdersTable,
  getAgentMercadoPagoToken,
  type AgentPaymentOrderRow,
} from "@/lib/agentCheckout";
import { sendMetaCapiEvent } from "@/lib/metaCapi";

function formatDateBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function formatMoneyBr(amount: number): string {
  return Number(amount || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

async function sendWhatsAppTextViaWacli(to: string, message: string): Promise<boolean> {
  const endpoint =
    process.env.WACLI_ENDPOINT?.trim() ||
    "https://agentesia-hospede-wacli.4nvzqw.easypanel.host/send";
  const apiKey = process.env.WACLI_API_KEY?.trim() || process.env.WACLI_TOKEN?.trim() || "";
  const cleanPhone = to.replace(/\D/g, "");
  if (!cleanPhone || cleanPhone.length < 10) return false;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ to: cleanPhone, message }),
      signal: AbortSignal.timeout(25000),
    });
    return res.ok;
  } catch (err) {
    console.warn("[AgentPaymentWebhook] Falha ao enviar WhatsApp via wacli:", err);
    return false;
  }
}

async function notifyN8nPaymentConfirmed(payload: Record<string, unknown>): Promise<boolean> {
  const n8nUrl = (
    process.env.N8N_PAYMENT_CONFIRMED_WEBHOOK_URL ||
    "https://dados-n8n-3.4nvzqw.easypanel.host/webhook/pagamento-confirmado-hospede"
  ).trim();
  if (!n8nUrl) return false;
  try {
    const res = await fetch(n8nUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Webhook dedicado do Mercado Pago para pedidos gerados pelo Agente WhatsApp (HC-WA-*).
 * Sempre revalida o pagamento diretamente na API oficial do Mercado Pago (GET /v1/payments/{id})
 * antes de confirmar e avisar o cliente — nunca confia apenas no payload recebido.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const topic = String(
      request.nextUrl.searchParams.get("topic") ||
        request.nextUrl.searchParams.get("type") ||
        body?.type ||
        body?.topic ||
        ""
    )
      .trim()
      .toLowerCase();

    if (topic && topic !== "payment") {
      return NextResponse.json({ ok: true, ignored: topic });
    }

    const paymentId = String(
      request.nextUrl.searchParams.get("data.id") ||
        request.nextUrl.searchParams.get("id") ||
        body?.data?.id ||
        body?.id ||
        ""
    ).trim();

    if (!/^\d{4,32}$/.test(paymentId)) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const accessToken = getAgentMercadoPagoToken();
    if (!accessToken) {
      return NextResponse.json({ ok: false, error: "Mercado Pago não configurado." }, { status: 503 });
    }

    // Consulta oficial server-to-server na API do Mercado Pago
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!mpRes.ok) {
      return NextResponse.json({ ok: false, error: "Não foi possível consultar o pagamento no Mercado Pago." }, { status: 502 });
    }

    const payment = await mpRes.json();
    const reference = String(payment?.external_reference || "").trim();
    const mpStatus = String(payment?.status || "").trim().toLowerCase();

    if (!reference.startsWith("HC-WA-")) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const pool = getPostgresPool();
    if (!pool) {
      return NextResponse.json({ ok: false, error: "Banco indisponível." }, { status: 503 });
    }

    await ensureAgentOrdersTable();

    if (mpStatus !== "approved") {
      await pool.query(
        "UPDATE agent_payment_orders SET status = $2, mp_payment_id = $3, updated_at = NOW() WHERE reference = $1 AND status <> 'approved'",
        [reference, mpStatus || "pending", paymentId]
      );
      return NextResponse.json({ ok: true, reference, status: mpStatus });
    }

    // Trava atômica para garantir que o aviso no WhatsApp e o Purchase CAPI disparem apenas 1 vez
    const { rows } = await pool.query<AgentPaymentOrderRow>(
      `UPDATE agent_payment_orders
       SET status = 'approved', mp_payment_id = $2, whatsapp_notified_at = NOW(), updated_at = NOW()
       WHERE reference = $1 AND whatsapp_notified_at IS NULL
       RETURNING *`,
      [reference, paymentId]
    );

    const order = rows[0];
    if (!order) {
      return NextResponse.json({ ok: true, reference, alreadyNotified: true });
    }

    const clientMessage = [
      `✅ *Pagamento confirmado com sucesso!*`,
      ``,
      `Olá, *${order.guest_name}*! Recebemos a confirmação do seu pagamento no *Hóspede Club*.`,
      ``,
      `📋 *Resumo da sua reserva:*`,
      `• Código: *${order.reference}*`,
      `• Hotel: *${order.hotel_name}*`,
      `• Quarto: ${order.room_name}`,
      `• Período: ${formatDateBr(order.check_in)} a ${formatDateBr(order.check_out)}`,
      `• Valor pago: *${formatMoneyBr(Number(order.amount_brl))}*`,
      ``,
      `⏳ Nossa equipe já está confirmando a emissão junto ao hotel. O seu *voucher oficial* será encaminhado aqui pelo *WhatsApp* e no e-mail *${order.guest_email}* em um prazo de *até 30 minutos* após a confirmação do hotel.`,
      ``,
      `Qualquer dúvida, pode me chamar por aqui mesmo!`,
    ].join("\n");

    // 1. Tenta entregar pelo webhook do n8n (que envia o WhatsApp E salva na memória do agente)
    const sentViaN8n = await notifyN8nPaymentConfirmed({
      event: "payment.approved",
      reference: order.reference,
      mpPaymentId: paymentId,
      to: order.guest_phone,
      guestName: order.guest_name,
      guestEmail: order.guest_email,
      hotelName: order.hotel_name,
      roomName: order.room_name,
      checkIn: order.check_in,
      checkOut: order.check_out,
      totalAmount: Number(order.amount_brl),
      message: clientMessage,
    });

    // 2. Fallback direto via wacli se o webhook do n8n ainda não estiver ativo/publicado
    if (!sentViaN8n) {
      await sendWhatsAppTextViaWacli(order.guest_phone, clientMessage);
    }

    // 3. Avisa também o WhatsApp interno da equipe (se ADMIN_NOTIFY_WHATSAPP estiver configurado)
    const adminPhone = (process.env.ADMIN_NOTIFY_WHATSAPP || "").replace(/\D/g, "");
    if (adminPhone.length >= 10 && adminPhone !== order.guest_phone) {
      const adminAlert = [
        `💰 *NOVO PAGAMENTO APROVADO (EMITIR VOUCHER EM ATÉ 30 MIN)*`,
        `• Código: ${order.reference} (MP #${paymentId})`,
        `• Cliente: ${order.guest_name} | CPF: ${order.guest_cpf}`,
        `• WhatsApp: ${order.guest_phone} | E-mail: ${order.guest_email}`,
        `• Hotel: ${order.hotel_name} (${order.room_name})`,
        `• Período: ${formatDateBr(order.check_in)} a ${formatDateBr(order.check_out)} (${order.adults} adt, ${order.children} chd)`,
        `• Valor pago: ${formatMoneyBr(Number(order.amount_brl))}`,
      ].join("\n");
      await sendWhatsAppTextViaWacli(adminPhone, adminAlert);
    }

    // 4. Dispara Purchase na Meta CAPI com deduplicação
    sendMetaCapiEvent({
      eventName: "Purchase",
      eventId: `purchase_${order.reference}`,
      eventSourceUrl: "https://hospedeclub.com.br/",
      userData: {
        email: order.guest_email,
        phone: order.guest_phone,
        firstName: order.guest_name.split(/\s+/)[0],
        lastName: order.guest_name.split(/\s+/).slice(1).join(" "),
      },
      customData: {
        currency: "BRL",
        value: Number(order.amount_brl),
        content_type: "hotel",
        content_name: order.hotel_name,
        order_id: order.reference,
        num_items: 1,
      },
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      reference: order.reference,
      status: "approved",
      notifiedVia: sentViaN8n ? "n8n" : "wacli_direct",
    });
  } catch (err: unknown) {
    console.error("[AgentPaymentWebhook] Erro:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

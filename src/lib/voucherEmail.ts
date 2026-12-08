import "server-only";
import { renderBookingVoucher } from "./bookingVoucher";
import type { CheckoutOrder } from "./checkout";

/**
 * Envio automático do voucher PDF ao cliente final após confirmação na Hotelbeds
 * (Certificação Hotelbeds 4.1 - entrega obrigatória do voucher).
 *
 * Provedor suportado via API HTTPS: Resend (`RESEND_API_KEY` ou `EMAIL_MARKETING_API_KEY` com prefixo `re_`).
 * Nunca interrompe nem reverte uma reserva já confirmada caso o serviço de e-mail não esteja configurado.
 */
export async function sendBookingVoucherEmail(order: CheckoutOrder): Promise<{
  sent: boolean;
  reason?: string;
}> {
  if (order.state !== "confirmed" || !order.voucher) {
    return { sent: false, reason: "order_not_confirmed" };
  }

  const apiKey =
    process.env.RESEND_API_KEY?.trim() ||
    (process.env.EMAIL_MARKETING_API_KEY?.trim().startsWith("re_")
      ? process.env.EMAIL_MARKETING_API_KEY.trim()
      : "");

  if (!apiKey) {
    console.info("[Voucher Email] RESEND_API_KEY não configurada; voucher disponível para download autenticado.");
    return { sent: false, reason: "provider_not_configured" };
  }

  const from =
    process.env.VOUCHER_EMAIL_FROM?.trim() ||
    "Hóspede Club <reservas@hospedeclub.com.br>";
  const to = order.payload.booking.primaryEmail?.trim() || order.customer_email;
  if (!to) return { sent: false, reason: "missing_recipient" };

  try {
    const pdf = await renderBookingVoucher(order);
    const { booking, checkOut } = order.payload;
    const holder = `${booking.primaryFirstName} ${booking.primaryLastName}`.trim();
    const subject = `Voucher confirmado — ${booking.hotelName} (Ref. ${order.voucher})`;
    const text = [
      `Olá, ${holder}!`,
      "",
      `Sua reserva em ${booking.hotelName} foi confirmada.`,
      `Referência Hotelbeds: ${order.voucher}`,
      `Pedido Hóspede Club: ${order.id}`,
      `Check-in: ${booking.checkInDate} | Check-out: ${checkOut}`,
      "",
      "O voucher oficial de hospedagem está anexado em PDF a este e-mail.",
      "Apresente o voucher e um documento de identificação no check-in.",
      "",
      "Atendimento: contato@hospedeclub.com.br",
    ].join("\n");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        attachments: [
          {
            filename: `voucher-${order.voucher}.pdf`,
            content: pdf.toString("base64"),
          },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn(`[Voucher Email] Falha ao enviar voucher (${response.status}) para pedido ${order.id}.`);
      return { sent: false, reason: `http_${response.status}` };
    }
    return { sent: true };
  } catch (error) {
    console.warn("[Voucher Email] Exceção ao enviar voucher:", error instanceof Error ? error.message : error);
    return { sent: false, reason: "network_error" };
  }
}

import "server-only";
import { renderBookingVoucher } from "./bookingVoucher";
import type { CheckoutOrder } from "./checkout";
import { translateHotelbedsRoomName } from "./hotelbedsRoomName";

const SITE_URL = "https://hospedeclub.com.br";
const WHATSAPP_NUMBER = "5562991928457";
const DEFAULT_INSTAGRAM_URL = "https://www.instagram.com/hospedeclub/";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateBR(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : date;
}

export function buildVoucherEmailContent(order: CheckoutOrder) {
  const { booking, checkOut } = order.payload;
  const holder = `${booking.primaryFirstName} ${booking.primaryLastName}`.trim();
  const roomName = translateHotelbedsRoomName(booking.roomName);
  const checkInBR = formatDateBR(booking.checkInDate);
  const checkOutBR = formatDateBR(checkOut);
  const reference = order.voucher || order.id;

  const whatsappMessage = `Quero tirar uma dúvida sobre a minha reserva (Ref. ${reference})`;
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
  const instagramUrl = process.env.HOSPEDE_INSTAGRAM_URL?.trim() || DEFAULT_INSTAGRAM_URL;

  const subject = `Voucher confirmado — ${booking.hotelName} (Ref. ${reference})`;

  const text = [
    `Olá, ${holder}!`,
    "",
    `Sua reserva em ${booking.hotelName} foi confirmada.`,
    `Quarto: ${roomName}`,
    `Referência Hotelbeds: ${reference}`,
    `Pedido Hóspede Club: ${order.id}`,
    `Check-in: ${checkInBR} | Check-out: ${checkOutBR}`,
    "",
    "O voucher oficial de hospedagem está anexado em PDF a este e-mail.",
    "Apresente o voucher e um documento de identificação no check-in.",
    "",
    `Falar no WhatsApp (Quero tirar uma dúvida sobre a minha reserva): ${whatsappUrl}`,
    `Instagram Hóspede Club: ${instagramUrl}`,
    "Atendimento: contato@hospedeclub.com.br",
  ].join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#182026;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF7F2;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E5DEC9;border-radius:16px;overflow:hidden;">
          <!-- Cabeçalho -->
          <tr>
            <td style="padding:26px 28px 20px;border-bottom:1px solid #EFE8DB;background-color:#FFFFFF;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:14px;">
                    <img src="${SITE_URL}/voucher-logo.png" alt="Hóspede Club" width="44" height="44" style="display:block;border-radius:10px;border:0;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:0.06em;color:#182026;line-height:1.1;">HÓSPEDE CLUB</div>
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.16em;color:#9A6D28;margin-top:3px;font-weight:600;">Voucher Oficial de Hospedagem</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Saudação e resumo -->
          <tr>
            <td style="padding:26px 28px 8px;">
              <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#182026;">
                Olá, <strong>${escapeHtml(holder)}</strong>!
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#465058;">
                Sua reserva em <strong style="color:#182026;">${escapeHtml(booking.hotelName)}</strong> foi confirmada com sucesso. O voucher oficial está anexado em <strong>PDF</strong> neste e-mail.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF7F2;border:1px solid #E5DEC9;border-radius:12px;">
                <tr>
                  <td style="padding:16px 18px;font-size:13px;line-height:1.65;color:#182026;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.14em;color:#0F5257;font-weight:700;margin-bottom:8px;">Detalhes da reserva</div>
                    <div><strong>Hotel:</strong> ${escapeHtml(booking.hotelName)}</div>
                    <div><strong>Quarto:</strong> ${escapeHtml(roomName)}</div>
                    <div><strong>Check-in:</strong> ${escapeHtml(checkInBR)} &nbsp;|&nbsp; <strong>Check-out:</strong> ${escapeHtml(checkOutBR)}</div>
                    <div><strong>Referência Hotelbeds:</strong> ${escapeHtml(reference)}</div>
                    <div style="font-size:12px;color:#5C646B;margin-top:4px;"><strong>Pedido Hóspede Club:</strong> ${escapeHtml(order.id)}</div>
                  </td>
                </tr>
              </table>

              <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#465058;">
                Apresente o voucher em PDF e um documento oficial com foto no momento do check-in.
              </p>
            </td>
          </tr>

          <!-- Botões de contato: WhatsApp e Instagram -->
          <tr>
            <td style="padding:22px 28px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="padding-bottom:12px;">
                    <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;background-color:#1DA851;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:13px 22px;border-radius:12px;line-height:1.2;">
                      <img src="${SITE_URL}/email-whatsapp-icon.png" alt="" width="18" height="18" style="vertical-align:middle;margin-right:8px;border:0;display:inline-block;" />
                      <span style="vertical-align:middle;">Quero tirar uma dúvida sobre a minha reserva</span>
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;background-color:#C13584;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:11px 22px;border-radius:12px;line-height:1.2;">
                      <img src="${SITE_URL}/email-instagram-icon.png" alt="" width="17" height="17" style="vertical-align:middle;margin-right:8px;border:0;display:inline-block;" />
                      <span style="vertical-align:middle;">Siga a Hóspede Club no Instagram</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Rodapé -->
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #EFE8DB;background-color:#FAF7F2;font-size:12px;line-height:1.6;color:#5C646B;text-align:center;">
              <div>Atendimento: <a href="mailto:contato@hospedeclub.com.br" style="color:#82591F;text-decoration:underline;">contato@hospedeclub.com.br</a> &nbsp;·&nbsp; <a href="${SITE_URL}" style="color:#82591F;text-decoration:underline;">hospedeclub.com.br</a></div>
              <div style="margin-top:4px;font-size:11px;color:#7A828A;">Hóspede Club — Hospedagens e Hotéis com Condições Exclusivas</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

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
    const { subject, text, html } = buildVoucherEmailContent(order);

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
        html,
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

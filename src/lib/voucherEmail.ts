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

function getResendConfig() {
  const apiKey =
    process.env.RESEND_API_KEY?.trim() ||
    (process.env.EMAIL_MARKETING_API_KEY?.trim().startsWith("re_")
      ? process.env.EMAIL_MARKETING_API_KEY.trim()
      : "");
  const from =
    process.env.VOUCHER_EMAIL_FROM?.trim() ||
    "Hóspede Club <reservas@hospedeclub.com.br>";
  return { apiKey, from };
}

function emailSocialButtonsHtml(whatsappMessage: string) {
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
  const instagramUrl = process.env.HOSPEDE_INSTAGRAM_URL?.trim() || DEFAULT_INSTAGRAM_URL;
  return {
    whatsappUrl,
    instagramUrl,
    html: `
          <tr>
            <td style="padding:20px 28px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="padding-bottom:12px;">
                    <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;background-color:#1DA851;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:13px 22px;border-radius:12px;line-height:1.2;">
                      <img src="${SITE_URL}/email-whatsapp-icon.png" alt="" width="18" height="18" style="vertical-align:middle;margin-right:8px;border:0;display:inline-block;" />
                      <span style="vertical-align:middle;">Falar com atendimento no WhatsApp</span>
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
          </tr>`,
  };
}

async function sendResendEmail(payload: {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: string }[];
}): Promise<{ sent: boolean; reason?: string }> {
  const { apiKey, from } = getResendConfig();
  if (!apiKey) {
    return { sent: false, reason: "provider_not_configured" };
  }
  const to = payload.to.trim();
  if (!to) return { sent: false, reason: "missing_recipient" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        ...(payload.attachments?.length ? { attachments: payload.attachments } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn(`[Resend Email] Falha HTTP ${response.status} ao enviar "${payload.subject}".`);
      return { sent: false, reason: `http_${response.status}` };
    }
    return { sent: true };
  } catch (error) {
    console.warn("[Resend Email] Exceção ao enviar:", error instanceof Error ? error.message : error);
    return { sent: false, reason: "network_error" };
  }
}

export async function sendVerificationCodeEmail(params: {
  to: string;
  customerName: string;
  code: string;
  purpose?: "signup" | "password-reset";
}): Promise<{ sent: boolean; reason?: string }> {
  const isReset = params.purpose === "password-reset";
  const firstName = (params.customerName || "Membro").trim().split(/\s+/)[0];
  const subject = isReset
    ? `Código de recuperação de senha: ${params.code} — Hóspede Club`
    : `Seu código de acesso Hóspede Club: ${params.code}`;
  const subtitle = isReset ? "Recuperação de Senha" : "Confirmação de Cadastro";
  const intro = isReset
    ? "Recebemos uma solicitação para redefinir a senha da sua conta no Hóspede Club. Use o código abaixo para continuar:"
    : "Falta apenas um passo para ativar sua conta gratuita no Hóspede Club. Digite o código de 6 dígitos abaixo no site:";
  const social = emailSocialButtonsHtml("Olá! Preciso de ajuda com o código de acesso no Hóspede Club.");

  const text = [
    `Olá, ${firstName}!`,
    "",
    intro,
    "",
    `CÓDIGO: ${params.code}`,
    "",
    "Este código é válido por 15 minutos. Se você não solicitou este código, ignore esta mensagem.",
    "",
    `WhatsApp de atendimento: ${social.whatsappUrl}`,
    `Instagram: ${social.instagramUrl}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#182026;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF7F2;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E5DEC9;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #EFE8DB;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img src="${SITE_URL}/voucher-logo.png" alt="Hóspede Club" width="40" height="40" style="display:block;border-radius:10px;border:0;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;letter-spacing:0.06em;color:#182026;">HÓSPEDE CLUB</div>
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.15em;color:#9A6D28;font-weight:600;margin-top:2px;">${escapeHtml(subtitle)}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 8px;">
              <p style="margin:0 0 10px;font-size:15px;color:#182026;">Olá, <strong>${escapeHtml(firstName)}</strong>!</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#465058;">${escapeHtml(intro)}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF7F2;border:1px solid #E5DEC9;border-radius:12px;">
                <tr>
                  <td align="center" style="padding:20px;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.16em;color:#9A6D28;font-weight:600;margin-bottom:6px;">Código de verificação</div>
                    <div style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#0F5257;">${escapeHtml(params.code)}</div>
                    <div style="font-size:11px;color:#5C646B;margin-top:8px;">Válido por 15 minutos</div>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#5C646B;">
                Se você não solicitou este código, basta ignorar este e-mail.
              </p>
            </td>
          </tr>
          ${social.html}
          <tr>
            <td style="padding:16px 28px;border-top:1px solid #EFE8DB;background-color:#FAF7F2;font-size:11px;color:#5C646B;text-align:center;">
              Hóspede Club · <a href="mailto:contato@hospedeclub.com.br" style="color:#82591F;text-decoration:underline;">contato@hospedeclub.com.br</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendResendEmail({ to: params.to, subject, text, html });
}

export async function sendWelcomeMemberEmail(params: {
  to: string;
  customerName: string;
  memberId?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const firstName = (params.customerName || "Membro").trim().split(/\s+/)[0];
  const subject = "Bem-vindo(a) ao Hóspede Club — Sua conta de membro está ativa!";
  const social = emailSocialButtonsHtml("Olá! Acabei de criar minha conta no Hóspede Club e tenho uma dúvida.");

  const text = [
    `Olá, ${firstName}!`,
    "",
    "Seja bem-vindo(a) ao Hóspede Club! Sua conta gratuita de membro já está ativa e pronta para reservar hotéis com condições exclusivas.",
    params.memberId ? `Código de membro: ${params.memberId}` : "",
    "",
    `Acesse o site: ${SITE_URL}`,
    `WhatsApp de atendimento: ${social.whatsappUrl}`,
    `Instagram: ${social.instagramUrl}`,
  ].filter(Boolean).join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#182026;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF7F2;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E5DEC9;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #EFE8DB;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img src="${SITE_URL}/voucher-logo.png" alt="Hóspede Club" width="40" height="40" style="display:block;border-radius:10px;border:0;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;letter-spacing:0.06em;color:#182026;">HÓSPEDE CLUB</div>
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.15em;color:#9A6D28;font-weight:600;margin-top:2px;">Boas-vindas ao Clube</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 10px;">
              <p style="margin:0 0 12px;font-size:16px;color:#182026;">Olá, <strong>${escapeHtml(firstName)}</strong>!</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#465058;">
                Sua conta gratuita de membro no <strong>Hóspede Club</strong> foi ativada com sucesso. Agora você já pode pesquisar hospedagens e concluir suas reservas com emissão de voucher oficial.
              </p>
              ${params.memberId ? `<p style="margin:0 0 18px;font-size:12px;color:#5C646B;">Código de membro: <strong style="color:#182026;">${escapeHtml(params.memberId)}</strong></p>` : ""}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 4px;">
                <tr>
                  <td>
                    <a href="${SITE_URL}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;background-color:#B8863B;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:12px 22px;border-radius:12px;">
                      Explorar hotéis no Hóspede Club
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${social.html}
          <tr>
            <td style="padding:16px 28px;border-top:1px solid #EFE8DB;background-color:#FAF7F2;font-size:11px;color:#5C646B;text-align:center;">
              Hóspede Club · <a href="mailto:contato@hospedeclub.com.br" style="color:#82591F;text-decoration:underline;">contato@hospedeclub.com.br</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendResendEmail({ to: params.to, subject, text, html });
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

  const { apiKey } = getResendConfig();
  if (!apiKey) {
    console.info("[Voucher Email] RESEND_API_KEY não configurada; voucher disponível para download autenticado.");
    return { sent: false, reason: "provider_not_configured" };
  }

  const to = order.payload.booking.primaryEmail?.trim() || order.customer_email;
  if (!to) return { sent: false, reason: "missing_recipient" };

  try {
    const pdf = await renderBookingVoucher(order);
    const { subject, text, html } = buildVoucherEmailContent(order);
    return sendResendEmail({
      to,
      subject,
      text,
      html,
      attachments: [
        {
          filename: `voucher-${order.voucher}.pdf`,
          content: pdf.toString("base64"),
        },
      ],
    });
  } catch (error) {
    console.warn("[Voucher Email] Exceção ao gerar/enviar voucher:", error instanceof Error ? error.message : error);
    return { sent: false, reason: "network_error" };
  }
}

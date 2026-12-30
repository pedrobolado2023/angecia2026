const express = require("express");
const crypto = require("crypto");
const { spawn, exec, execFile } = require("child_process");
const { promisify } = require("util");
const fs = require("fs");
const os = require("os");
const path = require("path");
const QRCode = require("qrcode");

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 3001;
const API_SECRET = process.env.WACLI_API_KEY || process.env.WACLI_TOKEN || "";
const STORE_DIR = process.env.WACLI_STORE_DIR || "/data/store";
const N8N_WEBHOOK_URL = (process.env.N8N_WEBHOOK_URL || "").trim();

let currentQrCode = null;
let currentRawQr = null;
let qrTimestamp = 0;
let authStatus = "initializing"; // "unauthenticated", "waiting_scan", "connected"
let linkedJid = null;
let activeAuthProc = null;

// Garante que o diretório persistente existe
if (!fs.existsSync(STORE_DIR)) {
  fs.mkdirSync(STORE_DIR, { recursive: true });
}

// Mata processo de autenticação ativo se existir
function killActiveAuth() {
  if (activeAuthProc) {
    try {
      activeAuthProc.kill("SIGTERM");
    } catch {
      // ignore
    }
    activeAuthProc = null;
  }
}

// Inicia processo de autenticação para extrair o QR Code
function triggerAuth(force = false) {
  if (authStatus === "connected" && !force) return;
  if (activeAuthProc && !force) return;

  killActiveAuth();
  console.log("[WACLI GATEWAY] Executando 'wacli auth --qr-format text'...");

  try {
    activeAuthProc = spawn("wacli", ["auth", "--qr-format", "text"], {
      env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
    });

    const handleData = async (data) => {
      const text = data.toString().trim();
      console.log(`[WACLI AUTH STDOUT/STDERR] ${text.slice(0, 80)}`);

      // Se o wacli enviar o código bruto do QR (geralmente formato '2@...'):
      if (text.length > 15 && !text.includes("error") && !text.includes("Error")) {
        currentRawQr = text;
        try {
          currentQrCode = await QRCode.toDataURL(text, {
            errorCorrectionLevel: "M",
            margin: 2,
            width: 280,
          });
          qrTimestamp = Date.now();
          authStatus = "waiting_scan";
          console.log("[WACLI GATEWAY] Novo QR Code capturado e convertido com sucesso!");
        } catch (err) {
          console.error("[WACLI GATEWAY] Erro ao converter QR para imagem:", err);
        }
      }
    };

    activeAuthProc.stdout.on("data", handleData);
    activeAuthProc.stderr.on("data", handleData);

    activeAuthProc.on("close", (code) => {
      console.log(`[WACLI AUTH] Processo finalizado com código ${code}`);
      activeAuthProc = null;
      checkAuthStatus();
    });

    activeAuthProc.on("error", (err) => {
      console.error("[WACLI AUTH ERROR]", err);
      activeAuthProc = null;
    });
  } catch (e) {
    console.error("[WACLI TRIGGER AUTH ERROR]", e);
    activeAuthProc = null;
  }
}

// Verifica status real diretamente via wacli doctor
async function checkAuthStatus() {
  try {
    const { stdout, stderr } = await execAsync("wacli doctor", {
      env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
      timeout: 8000,
    }).catch((e) => ({ stdout: "", stderr: e.message }));

    const doc = (stdout || stderr || "").trim();
    if (doc.includes("AUTHENTICATED     true") || doc.includes("AUTHENTICATED: true")) {
      authStatus = "connected";
      currentQrCode = null;
      killActiveAuth();
      if (!isSendingMessage) {
        startWebhookListener();
      }

      const jidMatch = doc.match(/LINKED_JID\s+([^\s]+)/);
      if (jidMatch) {
        linkedJid = jidMatch[1];
      }
      return { isAuthenticated: true, doc, linkedJid };
    }

    authStatus = "waiting_scan";
    linkedJid = null;
    return { isAuthenticated: false, doc, linkedJid: null };
  } catch {
    return { isAuthenticated: false, doc: "", linkedJid: null };
  }
}

function safeTokenEqual(supplied, expected) {
  if (typeof supplied !== "string" || typeof expected !== "string" || !expected) return false;
  const left = crypto.createHmac("sha256", "wacli-auth").update(supplied).digest();
  const right = crypto.createHmac("sha256", "wacli-auth").update(expected).digest();
  return crypto.timingSafeEqual(left, right);
}

// Middleware de validação do Bearer Token (API)
function authMiddleware(req, res, next) {
  if (!API_SECRET) return res.status(503).json({ error: "Gateway sem credencial de envio configurada." });
  const authHeader = String(req.headers.authorization || "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !safeTokenEqual(match[1].trim(), API_SECRET)) {
    return res.status(401).json({ error: "Unauthorized. Token WACLI inválido." });
  }
  next();
}

// Middleware para rotas administrativas (/qr, /api/qr, /pair, /reset, /status):
// aceita Bearer Token OU HTTP Basic Auth (usuário qualquer, senha = WACLI_API_KEY)
function adminUiAuthMiddleware(req, res, next) {
  if (!API_SECRET) return res.status(503).send("Gateway sem WACLI_API_KEY configurada.");
  const authHeader = String(req.headers.authorization || "");

  const bearer = authHeader.match(/^Bearer\s+(.+)$/i);
  if (bearer && safeTokenEqual(bearer[1].trim(), API_SECRET)) {
    return next();
  }

  const basic = authHeader.match(/^Basic\s+(.+)$/i);
  if (basic) {
    try {
      const decoded = Buffer.from(basic[1].trim(), "base64").toString("utf8");
      const sep = decoded.indexOf(":");
      const password = sep >= 0 ? decoded.slice(sep + 1) : decoded;
      if (safeTokenEqual(password, API_SECRET)) {
        return next();
      }
    } catch {
      // ignore invalid base64
    }
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="Hospede Club WACLI Admin"');
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(401).send("Acesso restrito. Informe qualquer usuário e a WACLI_API_KEY como senha.");
}

// Endpoint opcional para baixar mídia (áudio/imagem) em base64 sob demanda
app.post("/media/base64", authMiddleware, async (req, res) => {
  const { chat, id, messageType, mimeType } = req.body || {};
  if (typeof chat !== "string" || !chat.trim() || typeof id !== "string" || !id.trim()) {
    return res.status(400).json({ error: "Parâmetros 'chat' e 'id' são obrigatórios." });
  }
  try {
    const inferredType =
      typeof messageType === "string" && messageType.trim()
        ? messageType.trim()
        : String(mimeType || "").startsWith("audio/")
        ? "audioMessage"
        : "imageMessage";
    const media = await downloadMediaAsBase64(chat.trim(), id.trim(), inferredType, mimeType);
    if (!media) {
      return res.status(404).json({ ok: false, error: "Mídia não encontrada ou indisponível." });
    }
    return res.json({ ok: true, ...media });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Falha ao baixar mídia." });
  }
});

// Quebra mensagens longas em balões menores e naturais para WhatsApp
function splitMessageHumanized(rawText, { forceSplit = false, maxChunk = 400, maxParts = 5 } = {}) {
  const text = rawText.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  // Mensagens curtas (ex: códigos OTP do site) seguem em 1 único envio imediato
  if (!forceSplit && text.length <= maxChunk) {
    return [text];
  }

  // Separa primeiro por parágrafos (linha em branco)
  const rawParagraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Se algum parágrafo ainda for muito longo e tiver quebras simples (ex: lista), quebra por linha
  // Nunca quebra URLs ou códigos Pix Copia e Cola no meio
  const blocks = [];
  for (const para of rawParagraphs) {
    const looksLikeSingleToken = !/\s/.test(para) || /^000201\S{40,}/.test(para);
    if (para.length > maxChunk * 1.4 && para.includes("\n") && !looksLikeSingleToken) {
      const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
      blocks.push(...lines);
    } else {
      blocks.push(para);
    }
  }

  // Agrupa blocos consecutivos curtos até maxChunk
  const chunks = [];
  let current = "";
  for (const block of blocks) {
    if (!current) {
      current = block;
    } else if (current.length + 2 + block.length <= maxChunk) {
      current = `${current}\n\n${block}`;
    } else {
      chunks.push(current);
      current = block;
    }
  }
  if (current) chunks.push(current);

  // Limita a quantidade máxima de balões para evitar spam / rate limit
  if (chunks.length > maxParts) {
    const head = chunks.slice(0, maxParts - 1);
    const tail = chunks.slice(maxParts - 1).join("\n\n");
    return [...head, tail];
  }

  return chunks;
}

// Envia presença de chat ("digitando...", "gravando áudio..." ou "pausado") via wacli v0.26
function buildPresenceArgs(target, state = "typing") {
  const cleanState = String(state || "typing").trim().toLowerCase();
  if (cleanState === "paused" || cleanState === "stop") {
    return ["presence", "paused", "--to", target];
  }
  if (cleanState === "recording" || cleanState === "audio") {
    return ["presence", "typing", "--to", target, "--media", "audio"];
  }
  return ["presence", "typing", "--to", target];
}

async function sendChatPresence(target, state = "typing") {
  const args = buildPresenceArgs(target, state);
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await execFileAsync("wacli", args, {
        env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
        timeout: 12000,
      });
      return String(res.stdout || res.stderr || "").trim();
    } catch (err) {
      lastErr = err;
      const d = String(err?.stderr || err?.stdout || "");
      if (/locked/i.test(d) && attempt === 1) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      break;
    }
  }
  throw lastErr;
}

// Endpoint de Presença ("digitando..." / "gravando áudio..." / "paused")
// IMPORTANTE: mantém 'wacli sync --follow' vivo para que a presença delegue pela conexão online ativa!
// Se parar o sync antes, o wacli roda em modo avulso e envia "unavailable" 50ms depois ao desconectar,
// apagando instantaneamente o "digitando..." no celular do cliente.
app.post(["/typing", "/presence"], authMiddleware, async (req, res) => {
  const { to, state } = req.body || {};
  if (typeof to !== "string" || !to.trim()) {
    return res.status(400).json({ error: "Parâmetro 'to' é obrigatório." });
  }

  const cleanPhone = to.replace(/\D/g, "");
  if (cleanPhone.length < 10 || cleanPhone.length > 15) {
    return res.status(400).json({ error: "Número de WhatsApp inválido." });
  }
  const target = `${cleanPhone}@s.whatsapp.net`;
  const cleanState = String(state || "typing").trim().toLowerCase();

  // Aguarda apenas se algum envio de mensagem ou download de mídia estiver usando o store neste exato segundo
  while (isSendingMessage) {
    await new Promise((r) => setTimeout(r, 150));
  }

  // Garante que sync --follow esteja ativo para manter a sessão online (available)
  if (!syncFollowProc && authStatus === "connected" && N8N_WEBHOOK_URL) {
    startSyncFollow();
    await new Promise((r) => setTimeout(r, 1200));
  }

  // 1) Tenta delegar diretamente para o 'wacli sync --follow' ativo (NÃO derruba o sync!)
  if (syncFollowProc) {
    try {
      const { stdout, stderr } = await execFileAsync("wacli", buildPresenceArgs(target, cleanState), {
        env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
        timeout: 12000,
      });
      const detail = String(stdout || stderr || "").trim();
      console.log(`[WACLI PRESENCE] Delegado ao sync: '${cleanState}' -> ${cleanPhone} ${detail ? `(${detail.slice(0, 120)})` : ""}`);
      return res.json({
        success: true,
        delegatedToSync: true,
        to: cleanPhone,
        state: cleanState,
        detail: detail.slice(0, 200),
      });
    } catch (err) {
      const msg = String(err?.stderr || err?.stdout || err?.message || "");
      console.warn(`[WACLI PRESENCE WARN] Delegação ao sync falhou para ${cleanPhone}:`, msg.slice(0, 200));
      if (!/locked/i.test(msg)) {
        return res.status(500).json({
          success: false,
          delegatedToSync: false,
          error: msg.slice(0, 200) || "Falha ao atualizar status de digitação.",
        });
      }
    }
  }

  // 2) Fallback caso o sync não esteja rodando ou não aceite delegação
  isSendingMessage = true;
  const hadSyncFollow = Boolean(syncFollowProc) || Boolean(N8N_WEBHOOK_URL);
  await stopSyncFollowAndWait();

  try {
    const detail = await sendChatPresence(target, cleanState);
    console.log(`[WACLI PRESENCE] Fallback standalone '${cleanState}' -> ${cleanPhone}`);
    return res.json({
      success: true,
      delegatedToSync: false,
      to: cleanPhone,
      state: cleanState,
      detail: detail.slice(0, 200),
    });
  } catch (err) {
    const details = String(err?.stderr || err?.stdout || err?.message || "");
    console.warn(`[WACLI PRESENCE WARN] Falha no fallback '${cleanState}' para ${cleanPhone}:`, details.slice(0, 200));
    return res.status(500).json({
      success: false,
      delegatedToSync: false,
      error: details.slice(0, 200) || "Falha ao atualizar status de digitação.",
    });
  } finally {
    isSendingMessage = false;
    if (hadSyncFollow && N8N_WEBHOOK_URL && authStatus === "connected") {
      startSyncFollow();
    }
  }
});

// Endpoint de Envio de Mensagens
app.post("/send", authMiddleware, async (req, res) => {
  const { to, message, split } = req.body;
  if (typeof to !== "string" || typeof message !== "string" || !message.trim() || message.length > 4096) {
    return res.status(400).json({ error: "Parâmetros 'to' e 'message' são obrigatórios." });
  }

  const cleanPhone = to.replace(/\D/g, "");
  if (cleanPhone.length < 10 || cleanPhone.length > 15) {
    return res.status(400).json({ error: "Número de WhatsApp inválido." });
  }
  const target = `${cleanPhone}@s.whatsapp.net`;

  const parts = splitMessageHumanized(message, {
    forceSplit: split === true,
    maxChunk: 400,
    maxParts: 5,
  });

  // Serializa envios para evitar corridas entre múltiplos /send simultâneos
  while (isSendingMessage) {
    await new Promise((r) => setTimeout(r, 200));
  }
  isSendingMessage = true;

  const hadSyncFollow = Boolean(syncFollowProc) || Boolean(N8N_WEBHOOK_URL);
  // IMPORTANTE: NÃO derruba sync --follow por padrão! O wacli v0.26+ delega 'send text' e 'presence typing'
  // diretamente pela conexão online do sync --follow, mantendo o WhatsApp online e o "digitando..." visível.
  // Só paramos o sync se realmente ocorrer erro de lock.
  let stoppedSyncForFallback = false;

  try {
    let sentCount = 0;
    for (let i = 0; i < parts.length; i++) {
      let sent = false;
      let lastPartErr = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          await execFileAsync(
            "wacli", ["send", "text", "--to", target, "--message", parts[i]],
            {
              env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
              timeout: 25000,
            }
          );
          sent = true;
          break;
        } catch (err) {
          lastPartErr = err;
          const d = String(err?.stderr || err?.stdout || "");
          if (/locked/i.test(d) && attempt === 1) {
            console.warn(`[WACLI SEND] Store locked na delegação, usando fallback parando sync...`);
            await stopSyncFollowAndWait();
            stoppedSyncForFallback = true;
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          break;
        }
      }

      if (!sent) {
        console.error(`[WACLI SEND ERROR] Falha na parte ${i + 1}/${parts.length} para ${cleanPhone}:`, String(lastPartErr?.stderr || lastPartErr?.stdout || lastPartErr?.message || "").slice(0, 200));
        throw lastPartErr;
      }

      sentCount++;
      if (parts.length > 1) {
        console.log(`[WACLI SEND] Parte ${i + 1}/${parts.length} enviada para ${cleanPhone}.`);
      }

      // Pausa humanizada com efeito "digitando..." entre balões quando houver mais de 1 parte
      if (i < parts.length - 1) {
        if (!stoppedSyncForFallback && syncFollowProc) {
          await sendChatPresence(target, "typing").catch(() => {});
        }
        const delayMs = Math.min(2000, Math.max(1100, parts[i + 1].length * 5));
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    return res.json({
      success: true,
      delegatedToSync: !stoppedSyncForFallback && Boolean(syncFollowProc),
      messageId: `WACLI-${Date.now()}`,
      partsSent: sentCount,
    });
  } catch (err) {
    const details = String(err?.stderr || err?.stdout || "");
    const selfNumber = /linked account itself|self-messages/i.test(details);
    console.error("[WACLI SEND ERROR]", selfNumber ? "Destino é o próprio número do gateway." : `Falha no envio: ${details.slice(0, 200)}`);
    return res.status(500).json({
      success: false,
      error: selfNumber ? "linked account itself" : "Falha no envio por WhatsApp.",
    });
  } finally {
    isSendingMessage = false;
    if ((stoppedSyncForFallback || (!syncFollowProc && hadSyncFollow)) && N8N_WEBHOOK_URL && authStatus === "connected") {
      startSyncFollow();
    }
  }
});

// Endpoint JSON para polling dinâmico do QR Code no Frontend (protegido)
app.get("/api/qr", adminUiAuthMiddleware, async (req, res) => {
  const force = req.query.force === "true" || req.query.force === "1";
  const authInfo = await checkAuthStatus();

  if (authInfo.isAuthenticated) {
    return res.json({
      authenticated: true,
      linkedJid: authInfo.linkedJid,
      status: "connected",
      qr: null,
    });
  }

  // Se o QR estiver ausente ou expirado (> 45s) ou forçado:
  const isExpired = !currentQrCode || Date.now() - qrTimestamp > 45000;
  if ((isExpired || force) && !activeAuthProc) {
    triggerAuth(true);
  }

  return res.json({
    authenticated: false,
    linkedJid: null,
    status: authStatus,
    qr: currentQrCode,
    timestamp: qrTimestamp,
  });
});

// Endpoint de Pareamento via Código de Telefone (8 dígitos no celular) (protegido)
app.post("/pair", adminUiAuthMiddleware, async (req, res) => {
  const rawPhone = String(req.body?.phone || "").replace(/\D/g, "");
  if (!rawPhone || rawPhone.length < 10 || rawPhone.length > 15) {
    return res.status(400).json({
      error: "Informe um telefone válido com DDD (ex: 62993473656 ou 5562993473656)",
    });
  }

  killActiveAuth();

  const formattedPhone = rawPhone.startsWith("55") ? `+${rawPhone}` : `+55${rawPhone}`;

  try {
    console.log(`[WACLI PAIR] Solicitando pareamento por código para ${formattedPhone}...`);
    const { stdout, stderr } = await execFileAsync(
      "wacli",
      ["auth", "--phone", formattedPhone],
      {
        env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
        timeout: 30000,
      }
    );

    const output = (stdout || stderr || "").trim();
    console.log(`[WACLI PAIR RESPOSTA] ${output}`);
    return res.json({ success: true, code: output });
  } catch (err) {
    console.error("[WACLI PAIR ERROR]", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint de Reset / Logout / Limpeza de Sessão (protegido)
app.get("/reset", adminUiAuthMiddleware, async (req, res) => {
  killActiveAuth();
  currentQrCode = null;
  authStatus = "initializing";

  try {
    await execFileAsync("wacli", ["auth", "logout"], {
      env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
      timeout: 10000,
    }).catch(() => {});
  } catch {
    // ignore
  }

  triggerAuth(true);
  res.redirect("/qr");
});

// Endpoint de Diagnóstico e Saúde (protegido)
app.get("/status", adminUiAuthMiddleware, async (req, res) => {
  try {
    const authInfo = await checkAuthStatus();
    const versionCheck = await execAsync("wacli --version", {
      env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
    }).catch((e) => ({ stdout: "", stderr: e.message }));

    res.json({
      status: authStatus,
      authenticated: authInfo.isAuthenticated,
      linkedJid: authInfo.linkedJid,
      storeDir: STORE_DIR,
      wacliVersion: (versionCheck.stdout || versionCheck.stderr || "").trim(),
      doctor: authInfo.doc,
      hasQr: Boolean(currentQrCode),
      qrAgeSeconds: qrTimestamp ? Math.floor((Date.now() - qrTimestamp) / 1000) : null,
    });
  } catch (e) {
    res.json({ status: authStatus, error: e.message });
  }
});

// Tela Web Simples & Elegante para Escanear o QR Code no Celular (protegida)
app.get("/qr", adminUiAuthMiddleware, async (req, res) => {
  const authInfo = await checkAuthStatus();
  if (!authInfo.isAuthenticated && !currentQrCode && !activeAuthProc) {
    triggerAuth();
  }

  res.send(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Conectar WhatsApp • Hóspede Club</title>
      <style>
        * { box-sizing: border-box; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          background: #0B0F13;
          color: #E6EDF3;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100vh;
          margin: 0;
          padding: 20px 16px;
        }
        .card {
          background: #141C24;
          border: 1px solid #23313F;
          border-radius: 24px;
          padding: 36px 28px;
          max-width: 460px;
          width: 100%;
          text-align: center;
          box-shadow: 0 24px 60px rgba(0,0,0,0.6);
        }
        h1 {
          font-size: 22px;
          color: #D4AF37;
          margin: 14px 0 8px 0;
          letter-spacing: -0.02em;
        }
        p {
          font-size: 13px;
          color: #8B98A5;
          margin: 0 0 24px 0;
          line-height: 1.6;
        }
        .qr-wrapper {
          background: #FFFFFF;
          padding: 16px;
          border-radius: 18px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 20px;
          box-shadow: 0 8px 30px rgba(0,0,0,0.35);
          min-width: 280px;
          min-height: 280px;
          position: relative;
        }
        .qr-wrapper img {
          display: block;
          width: 280px;
          height: 280px;
          border-radius: 8px;
        }
        .status-badge {
          display: inline-block;
          padding: 6px 16px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        .connected { background: #123524; color: #4ADE80; border: 1px solid #1C5438; }
        .waiting { background: #3B2A10; color: #FBBF24; border: 1px solid #5C4119; }
        .btn-group {
          display: flex;
          gap: 10px;
          justify-content: center;
          margin-top: 6px;
        }
        .btn {
          display: inline-block;
          background: #B8863B;
          color: #FFFFFF;
          padding: 11px 22px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          border: none;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn:hover { background: #9A6D28; transform: translateY(-1px); }
        .btn-outline {
          background: transparent;
          border: 1px solid #334455;
          color: #8B98A5;
        }
        .btn-outline:hover {
          background: #1C2733;
          color: #FFF;
          border-color: #556677;
        }
        .pair-section {
          margin-top: 28px;
          padding-top: 24px;
          border-top: 1px solid #23313F;
          text-align: left;
        }
        .pair-section h2 {
          font-size: 12px;
          color: #D4AF37;
          margin: 0 0 6px 0;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .spinner {
          border: 3px solid #E2D9C8;
          border-top: 3px solid #B8863B;
          border-radius: 50%;
          width: 32px;
          height: 32px;
          animation: spin 1s linear infinite;
          margin-bottom: 12px;
        }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      </style>
    </head>
    <body>
      <div class="card">
        <span id="statusBadge" class="status-badge ${authInfo.isAuthenticated ? 'connected' : 'waiting'}">
          ${authInfo.isAuthenticated ? '✓ WhatsApp Conectado' : 'Aguardando Leitura do QR'}
        </span>
        
        <h1>Hóspede Club • WACLI</h1>
        <p id="statusDesc">
          ${authInfo.isAuthenticated 
            ? 'Seu WhatsApp (' + (authInfo.linkedJid ? '+' + authInfo.linkedJid.replace('@s.whatsapp.net', '') : 'Conectado') + ') está autenticado e pronto para disparar confirmações de reservas e códigos VIP!' 
            : 'No seu WhatsApp, toque em <strong>Configurações &rarr; Aparelhos Conectados &rarr; Conectar um Aparelho</strong> e aponte a câmera:'}
        </p>

        <div class="qr-wrapper" id="qrContainer">
          ${
            authInfo.isAuthenticated
              ? `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;color:#4ADE80;padding:24px;">
                   <svg width="68" height="68" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                   <span style="font-weight:700;margin-top:14px;font-size:16px;color:#FFFFFF;">Sessão Ativa & Pronta</span>
                   <span style="font-size:12px;color:#8B98A5;margin-top:4px;">Disparos automáticos operacionais</span>
                 </div>`
              : currentQrCode
              ? `<img id="qrImg" src="${currentQrCode}" alt="QR Code WhatsApp WACLI">`
              : `<div id="loadingQr" style="display:flex;flex-direction:column;align-items:center;justify-content:center;color:#8B98A5;font-size:12px;">
                   <div class="spinner"></div>
                   <span>Gerando novo QR Code...</span>
                 </div>`
          }
        </div>

        <div class="btn-group">
          <button type="button" onclick="refreshQr(true)" class="btn">🔄 Atualizar QR Code</button>
          <a href="/reset" class="btn btn-outline" onclick="return confirm('Deseja realmente desconectar e reiniciar a sessão do WhatsApp?');">Desconectar</a>
        </div>

        <div class="pair-section" id="pairSection" style="${authInfo.isAuthenticated ? 'display:none;' : ''}">
          <h2>Alternativa: Conectar com Número de Telefone</h2>
          <p style="font-size:11px;color:#8B98A5;margin:0 0 12px 0;">Se a câmera não ler, digite o número do WhatsApp da agência para gerar um código de 8 dígitos:</p>
          <form onsubmit="event.preventDefault(); pairPhone();" style="display:flex;gap:8px;">
            <input id="phoneInput" type="text" placeholder="Ex: 62993473656" style="flex:1;background:#0B0F12;border:1px solid #334455;color:#FFF;padding:10px 12px;border-radius:10px;font-size:12px;outline:none;">
            <button type="submit" id="pairBtn" class="btn" style="padding:10px 16px;font-size:12px;">Gerar Código</button>
          </form>
          <div id="pairResult" style="margin-top:12px;"></div>
        </div>
      </div>

      <script>
        // Polling contínuo automático a cada 2.5 segundos
        let isConnected = ${authInfo.isAuthenticated ? 'true' : 'false'};

        async function checkStatus() {
          if (isConnected) return;
          try {
            const res = await fetch('/api/qr');
            const data = await res.json();

            if (data.authenticated) {
              isConnected = true;
              document.getElementById('statusBadge').className = 'status-badge connected';
              document.getElementById('statusBadge').innerText = '✓ WhatsApp Conectado';
              document.getElementById('statusDesc').innerHTML = 'Seu WhatsApp (' + (data.linkedJid ? '+' + data.linkedJid.replace('@s.whatsapp.net', '') : 'Conectado') + ') foi autenticado com sucesso!';
              document.getElementById('qrContainer').innerHTML = 
                '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;color:#4ADE80;padding:24px;">' +
                '<svg width="68" height="68" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>' +
                '<span style="font-weight:700;margin-top:14px;font-size:16px;color:#FFFFFF;">Sessão Ativa & Pronta</span>' +
                '<span style="font-size:12px;color:#8B98A5;margin-top:4px;">Disparos automáticos operacionais</span>' +
                '</div>';
              document.getElementById('pairSection').style.display = 'none';
              return;
            }

            if (data.qr) {
              const container = document.getElementById('qrContainer');
              let img = document.getElementById('qrImg');
              if (!img) {
                container.innerHTML = '<img id="qrImg" src="' + data.qr + '" alt="QR Code WhatsApp WACLI">';
              } else if (img.src !== data.qr) {
                img.src = data.qr;
              }
            }
          } catch (e) {
            console.warn('Erro ao checar status:', e);
          }
        }

        async function refreshQr(force) {
          const container = document.getElementById('qrContainer');
          container.innerHTML = 
            '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;color:#8B98A5;font-size:12px;">' +
            '<div class="spinner"></div>' +
            '<span>Solicitando novo QR Code ao WhatsApp...</span>' +
            '</div>';
          try {
            await fetch('/api/qr?force=' + (force ? 'true' : 'false'));
            setTimeout(checkStatus, 1500);
          } catch(e) {
            console.error(e);
          }
        }

        async function pairPhone() {
          const phone = document.getElementById('phoneInput').value;
          const resDiv = document.getElementById('pairResult');
          const btn = document.getElementById('pairBtn');
          if (!phone) return;

          btn.disabled = true;
          btn.innerText = 'Aguarde...';
          resDiv.innerHTML = '<span style="font-size:12px;color:#FBBF24;">Solicitando código de pareamento...</span>';

          try {
            const res = await fetch('/pair', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ phone })
            });
            const data = await res.json();
            if (data.success) {
              resDiv.innerHTML = 
                '<div style="background:#1B2631;border:1px solid #B8863B;border-radius:12px;padding:14px;text-align:center;">' +
                '<span style="font-size:11px;color:#8B98A5;text-transform:uppercase;letter-spacing:0.06em;">Código de Pareamento</span><br>' +
                '<strong style="font-size:24px;letter-spacing:4px;color:#FBBF24;display:inline-block;margin:8px 0;">' + data.code + '</strong><br>' +
                '<span style="font-size:11px;color:#E6EDF3;">No seu celular: toque na notificação do WhatsApp ou vá em <strong>Aparelhos Conectados &rarr; Conectar com número de telefone</strong> e digite o código acima.</span>' +
                '</div>';
            } else {
              resDiv.innerHTML = '<span style="font-size:12px;color:#F87171;">Erro: ' + (data.error || 'Falha ao solicitar código') + '</span>';
            }
          } catch(e) {
            resDiv.innerHTML = '<span style="font-size:12px;color:#F87171;">Erro de conexão: ' + e.message + '</span>';
          } finally {
            btn.disabled = false;
            btn.innerText = 'Gerar Código';
          }
        }

        setInterval(checkStatus, 2500);
      </script>
    </body>
    </html>
  `);
});

// =====================================================================
// LISTENER DE MENSAGENS RECEBIDAS -> WEBHOOK N8N (OPCIONAL VIA N8N_WEBHOOK_URL)
// =====================================================================
let syncFollowProc = null;
let syncFollowRestartTimer = null;
let isSendingMessage = false;
let messagePollerInterval = null;
let isPollingMessages = false;
let initialSeedDone = false;
let loggedSampleMessage = false;
const seenMessageIds = new Set();

function clearSyncRestartTimer() {
  if (syncFollowRestartTimer) {
    clearTimeout(syncFollowRestartTimer);
    syncFollowRestartTimer = null;
  }
}

async function stopSyncFollowAndWait(timeoutMs = 2000) {
  clearSyncRestartTimer();
  const proc = syncFollowProc;
  if (!proc) return;
  syncFollowProc = null;
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    proc.once("close", () => {
      clearTimeout(timer);
      finish();
    });
    try {
      proc.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      finish();
    }
  });
}

function startSyncFollow() {
  if (!N8N_WEBHOOK_URL || syncFollowProc || isSendingMessage) return;
  clearSyncRestartTimer();
  try {
    console.log("[WACLI WEBHOOK] Iniciando 'wacli sync --follow' para receber mensagens...");
    const proc = spawn("wacli", ["sync", "--follow"], {
      env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
    });
    syncFollowProc = proc;
    proc.stderr.on("data", (data) => {
      const txt = data.toString().trim();
      if (txt) console.log(`[WACLI SYNC] ${txt.slice(0, 200)}`);
    });
    proc.on("close", (code) => {
      console.log(`[WACLI WEBHOOK] 'wacli sync --follow' encerrou (code=${code}).`);
      if (syncFollowProc === proc) {
        syncFollowProc = null;
      }
      if (!isSendingMessage && authStatus === "connected" && N8N_WEBHOOK_URL) {
        clearSyncRestartTimer();
        syncFollowRestartTimer = setTimeout(startSyncFollow, 5000);
      }
    });
    proc.on("error", (err) => {
      console.error("[WACLI WEBHOOK] Erro no sync --follow:", err.message);
      if (syncFollowProc === proc) {
        syncFollowProc = null;
      }
    });
  } catch (err) {
    console.error("[WACLI WEBHOOK] Falha ao iniciar sync --follow:", err.message);
  }
}

function detectMessageType(m) {
  const rawType = String(
    m.MediaType ||
      m.mediaType ||
      m.Media?.Type ||
      m.Media?.MediaType ||
      m.MessageType ||
      m.messageType ||
      m.Type ||
      m.type ||
      ""
  ).toLowerCase();
  const rawMime = String(
    m.MimeType || m.mimeType || m.Media?.MimeType || m.Media?.Mimetype || ""
  ).toLowerCase();

  if (rawType.includes("sticker") || rawMime.includes("webp")) {
    // Figurinha normalmente vem como image/webp com tipo sticker
    if (rawType.includes("sticker")) return "stickerMessage";
  }
  if (rawType.includes("audio") || rawType.includes("ptt") || rawType.includes("voice") || rawMime.startsWith("audio/")) {
    return "audioMessage";
  }
  if (rawType.includes("image") || rawType.includes("photo") || rawMime.startsWith("image/")) {
    return "imageMessage";
  }
  if (rawType.includes("video") || rawMime.startsWith("video/")) {
    return "videoMessage";
  }
  return "conversation";
}

function guessMediaMeta(messageType, rawMime) {
  const cleanMime = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (messageType === "audioMessage") {
    const mime = cleanMime.startsWith("audio/") ? cleanMime : "audio/ogg";
    const ext = mime.includes("mpeg") || mime.includes("mp3")
      ? "mp3"
      : mime.includes("mp4") || mime.includes("m4a")
      ? "m4a"
      : mime.includes("wav")
      ? "wav"
      : "ogg";
    return { mimeType: mime, fileName: `audio.${ext}` };
  }
  if (messageType === "imageMessage") {
    const mime = cleanMime.startsWith("image/") ? cleanMime : "image/jpeg";
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    return { mimeType: mime, fileName: `image.${ext}` };
  }
  return { mimeType: cleanMime || null, fileName: null };
}

async function downloadMediaAsBase64(chatJid, msgId, messageType, fallbackMime) {
  const safeId = String(msgId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `wacli-media-${safeId}-`));
  const meta = guessMediaMeta(messageType, fallbackMime);
  const targetFile = path.join(tmpDir, meta.fileName || "media.bin");

  // Serializa com /send e sync --follow para evitar lock no /data/store
  while (isSendingMessage) {
    await new Promise((r) => setTimeout(r, 250));
  }
  isSendingMessage = true;
  const hadSyncFollow = Boolean(syncFollowProc) || Boolean(N8N_WEBHOOK_URL);
  await stopSyncFollowAndWait();

  try {
    await execFileAsync(
      "wacli",
      ["media", "download", "--chat", chatJid, "--id", msgId, "--output", targetFile],
      {
        env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
        timeout: 25000,
      }
    );

    let filePath = targetFile;
    if (!fs.existsSync(filePath)) {
      const entries = fs.readdirSync(tmpDir);
      if (entries.length === 0) return null;
      filePath = path.join(tmpDir, entries[0]);
    }

    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0 || stat.size > 10 * 1024 * 1024) {
      console.warn(`[WACLI MEDIA] Arquivo inválido ou grande demais (${stat.size} bytes) para ${msgId}.`);
      return null;
    }

    const buf = fs.readFileSync(filePath);
    return {
      base64: buf.toString("base64"),
      mimeType: meta.mimeType,
      fileName: path.basename(filePath),
      size: stat.size,
    };
  } catch (err) {
    const details = String(err?.stderr || err?.stdout || err?.message || "");
    console.error(`[WACLI MEDIA ERROR] Falha ao baixar mídia ${msgId}:`, details.slice(0, 200));
    return null;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    isSendingMessage = false;
    if (hadSyncFollow && N8N_WEBHOOK_URL && authStatus === "connected") {
      startSyncFollow();
    }
  }
}

async function pollAndForwardMessages() {
  if (!N8N_WEBHOOK_URL || authStatus !== "connected" || isPollingMessages || isSendingMessage) return;
  isPollingMessages = true;
  try {
    const { stdout } = await execFileAsync(
      "wacli",
      ["messages", "list", "--limit", "15", "--json"],
      {
        env: { ...process.env, WACLI_STORE_DIR: STORE_DIR },
        timeout: 10000,
      }
    );
    const parsed = JSON.parse(stdout || "[]");
    const messages = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.data)
      ? parsed.data
      : Array.isArray(parsed?.data?.messages)
      ? parsed.data.messages
      : Array.isArray(parsed?.messages)
      ? parsed.messages
      : [];

    if (!loggedSampleMessage && messages.length > 0) {
      loggedSampleMessage = true;
      console.log("[WACLI WEBHOOK] Exemplo de mensagem (chaves):", Object.keys(messages[0] || {}).join(", "));
    }

    if (!initialSeedDone) {
      for (const m of messages) {
        const id = m.id || m.ID || m.MsgID || m.key?.id;
        if (id) seenMessageIds.add(String(id));
      }
      initialSeedDone = true;
      console.log(`[WACLI WEBHOOK] Seed inicial concluído (${seenMessageIds.size} mensagens ignoradas).`);
      return;
    }

    // Processa do mais antigo para o mais novo
    for (const m of [...messages].reverse()) {
      const id = String(m.id || m.ID || m.MsgID || m.key?.id || "");
      if (!id || seenMessageIds.has(id)) continue;
      seenMessageIds.add(id);
      if (seenMessageIds.size > 500) {
        const first = seenMessageIds.values().next().value;
        if (first) seenMessageIds.delete(first);
      }

      const fromMe = Boolean(m.fromMe ?? m.FromMe ?? m.key?.fromMe ?? false);
      if (fromMe) continue;

      const rawFrom = String(
        m.Chat || m.chat || m.ChatJID || m.chatJid || m.chat_jid || m.From || m.from || m.key?.remoteJid || ""
      );
      if (!rawFrom || rawFrom.endsWith("@g.us") || rawFrom === "status@broadcast") continue;

      const messageType = detectMessageType(m);
      const rawMime = String(m.MimeType || m.mimeType || m.Media?.MimeType || m.Media?.Mimetype || "");
      const text = String(
        m.Text || m.text || m.Body || m.body || m.Caption || m.caption || m.Media?.Caption || ""
      ).trim();

      // Ignora somente se for texto vazio sem mídia
      if (!text && messageType === "conversation") continue;

      const senderCandidate = String(m.SenderJID || m.senderJid || m.Sender || m.sender || rawFrom);
      const numberSource = senderCandidate.includes("@s.whatsapp.net") ? senderCandidate : rawFrom;
      const number = numberSource.replace(/@.*/, "").replace(/\D/g, "");
      if (!number) continue;

      let mediaBase64 = null;
      let mimeType = null;
      let fileName = null;
      if (messageType === "audioMessage" || messageType === "imageMessage") {
        const media = await downloadMediaAsBase64(rawFrom, id, messageType, rawMime);
        if (media) {
          mediaBase64 = media.base64;
          mimeType = media.mimeType;
          fileName = media.fileName;
        } else if (!text) {
          console.warn(`[WACLI WEBHOOK] Pulando ${messageType} ${id} sem base64 e sem legenda.`);
          continue;
        }
      }

      const payload = {
        event: "message.received",
        id,
        from: rawFrom,
        number,
        pushName: m.ChatName || m.chatName || m.pushName || m.PushName || m.senderName || "",
        messageType,
        text,
        mimeType,
        fileName,
        mediaBase64,
        timestamp: m.Timestamp || m.timestamp || new Date().toISOString(),
      };

      console.log(`[WACLI WEBHOOK] Encaminhando ${messageType} ${id} de ${number} para N8N...`);
      fetch(N8N_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      })
        .then(async (res) => {
          if (!res.ok) {
            const body = await res.text().catch(() => "");
            console.error(`[WACLI WEBHOOK] N8N retornou HTTP ${res.status}: ${body.slice(0, 200)}`);
          } else {
            console.log(`[WACLI WEBHOOK] Mensagem ${id} entregue ao N8N (HTTP ${res.status}).`);
          }
        })
        .catch((err) => {
          console.error("[WACLI WEBHOOK] Erro ao enviar para N8N:", err.message);
        });
    }
  } catch (err) {
    console.error("[WACLI WEBHOOK] Erro no polling de mensagens:", err?.message || err);
  } finally {
    isPollingMessages = false;
  }
}

function startWebhookListener() {
  if (!N8N_WEBHOOK_URL) return;
  startSyncFollow();
  if (!messagePollerInterval) {
    messagePollerInterval = setInterval(pollAndForwardMessages, 4000);
  }
}

// Inicialização do Servidor HTTP
app.listen(PORT, () => {
  console.log(`[WACLI GATEWAY] Servidor ativo e ouvindo requisições na porta ${PORT}`);
  checkAuthStatus().then((info) => {
    if (info.isAuthenticated) {
      console.log(`[WACLI GATEWAY] Sessão autenticada ativa detectada para: ${info.linkedJid}`);
      startWebhookListener();
    } else {
      console.log("[WACLI GATEWAY] Sessão não autenticada. Gerando QR Code inicial...");
      triggerAuth();
    }
  });
});

import { getPostgresPool } from "@/lib/postgres";

export interface WhatsappWidgetConfig {
  enabled: boolean;
  showBubble: boolean;
  phoneNumber: string;
  bubbleText: string;
  prefilledMessage: string;
  updatedAt: string;
}

export const DEFAULT_WHATSAPP_WIDGET_CONFIG: WhatsappWidgetConfig = {
  enabled: true,
  showBubble: true,
  phoneNumber: "",
  bubbleText: "Você pode fazer a reserva também pelo WhatsApp!",
  prefilledMessage: "Olá! Gostaria de ajuda para fazer uma reserva no Hóspede Club.",
  updatedAt: new Date(0).toISOString(),
};

let memoryWidgetConfig: WhatsappWidgetConfig = { ...DEFAULT_WHATSAPP_WIDGET_CONFIG };
let tableEnsured = false;

async function ensureSettingsTable(): Promise<void> {
  if (tableEnsured) return;
  const pool = getPostgresPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  tableEnsured = true;
}

export function sanitizeWhatsappWidgetConfig(
  input: Partial<WhatsappWidgetConfig>
): WhatsappWidgetConfig {
  const digits =
    typeof input.phoneNumber === "string"
      ? input.phoneNumber.replace(/\D/g, "").slice(0, 15)
      : "";

  const bubbleText =
    typeof input.bubbleText === "string"
      ? input.bubbleText.trim().slice(0, 140)
      : DEFAULT_WHATSAPP_WIDGET_CONFIG.bubbleText;

  const prefilledMessage =
    typeof input.prefilledMessage === "string"
      ? input.prefilledMessage.trim().slice(0, 300)
      : DEFAULT_WHATSAPP_WIDGET_CONFIG.prefilledMessage;

  return {
    enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    showBubble: input.showBubble === undefined ? true : Boolean(input.showBubble),
    phoneNumber: digits,
    bubbleText: bubbleText || DEFAULT_WHATSAPP_WIDGET_CONFIG.bubbleText,
    prefilledMessage,
    updatedAt:
      typeof input.updatedAt === "string" && input.updatedAt
        ? input.updatedAt
        : new Date().toISOString(),
  };
}

export async function getWhatsappWidgetConfig(): Promise<WhatsappWidgetConfig> {
  if (!process.env.DATABASE_URL) {
    return memoryWidgetConfig;
  }

  try {
    await ensureSettingsTable();
    const pool = getPostgresPool();
    if (!pool) return memoryWidgetConfig;
    const result = await pool.query<{ value: Partial<WhatsappWidgetConfig>; updated_at: Date }>(
      "SELECT value, updated_at FROM site_settings WHERE key = 'whatsapp_widget' LIMIT 1"
    );
    if (result.rows.length === 0) {
      return DEFAULT_WHATSAPP_WIDGET_CONFIG;
    }
    const row = result.rows[0];
    return sanitizeWhatsappWidgetConfig({
      ...row.value,
      updatedAt:
        row.value?.updatedAt || row.updated_at?.toISOString() || new Date().toISOString(),
    });
  } catch (err) {
    console.error("[WhatsappWidget] Erro ao ler configuração:", err);
    return memoryWidgetConfig;
  }
}

export async function saveWhatsappWidgetConfig(
  input: Partial<WhatsappWidgetConfig>
): Promise<WhatsappWidgetConfig> {
  const next = sanitizeWhatsappWidgetConfig({
    ...input,
    updatedAt: new Date().toISOString(),
  });

  memoryWidgetConfig = next;

  if (!process.env.DATABASE_URL) {
    return next;
  }

  await ensureSettingsTable();
  const pool = getPostgresPool();
  if (!pool) return next;
  await pool.query(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('whatsapp_widget', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
     SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(next)]
  );

  return next;
}

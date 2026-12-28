import { getPostgresPool } from "@/lib/postgres";
import { sanitizePopupHtml } from "@/lib/htmlSanitizer";

export type SitePopupMode = "off" | "custom_html" | "black_friday";

export interface SitePopupConfig {
  enabled: boolean;
  mode: SitePopupMode;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
  autoCloseSeconds: number;
  htmlContent: string;
  updatedAt: string;
}

const DEFAULT_POPUP_CONFIG: SitePopupConfig = {
  enabled: false,
  mode: "off",
  title: "Campanha Sazonal",
  startsAt: null,
  endsAt: null,
  autoCloseSeconds: 0,
  htmlContent: "",
  updatedAt: new Date(0).toISOString(),
};

let memoryPopupConfig: SitePopupConfig = { ...DEFAULT_POPUP_CONFIG };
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

function normalizeDateInput(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function sanitizeSitePopupConfig(input: Partial<SitePopupConfig>): SitePopupConfig {
  const mode: SitePopupMode =
    input.mode === "custom_html" || input.mode === "black_friday" || input.mode === "off"
      ? input.mode
      : "off";

  const autoCloseRaw = Number(input.autoCloseSeconds ?? 0);
  const autoCloseSeconds = Number.isFinite(autoCloseRaw)
    ? Math.max(0, Math.min(300, Math.round(autoCloseRaw)))
    : 0;

  return {
    enabled: Boolean(input.enabled) && mode !== "off",
    mode,
    title: typeof input.title === "string" ? input.title.trim().slice(0, 120) : "Campanha Sazonal",
    startsAt: normalizeDateInput(input.startsAt),
    endsAt: normalizeDateInput(input.endsAt),
    autoCloseSeconds,
    htmlContent: typeof input.htmlContent === "string" ? sanitizePopupHtml(input.htmlContent) : "",
    updatedAt: typeof input.updatedAt === "string" && input.updatedAt ? input.updatedAt : new Date().toISOString(),
  };
}

export function isSitePopupActiveNow(config: SitePopupConfig, now: Date = new Date()): boolean {
  if (!config.enabled || config.mode === "off") return false;
  if (config.mode === "custom_html" && !config.htmlContent.trim()) return false;

  const nowMs = now.getTime();
  if (config.startsAt) {
    const startMs = new Date(config.startsAt).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (config.endsAt) {
    const endMs = new Date(config.endsAt).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export async function getSitePopupConfig(): Promise<SitePopupConfig> {
  if (!process.env.DATABASE_URL) {
    return memoryPopupConfig;
  }

  try {
    await ensureSettingsTable();
    const pool = getPostgresPool();
    if (!pool) return memoryPopupConfig;
    const result = await pool.query<{ value: Partial<SitePopupConfig>; updated_at: Date }>(
      "SELECT value, updated_at FROM site_settings WHERE key = 'home_popup' LIMIT 1"
    );
    if (result.rows.length === 0) {
      return DEFAULT_POPUP_CONFIG;
    }
    const row = result.rows[0];
    return sanitizeSitePopupConfig({
      ...row.value,
      updatedAt: row.value?.updatedAt || row.updated_at?.toISOString() || new Date().toISOString(),
    });
  } catch (err) {
    console.error("[SitePopup] Erro ao ler configuração:", err);
    return memoryPopupConfig;
  }
}

export async function saveSitePopupConfig(input: Partial<SitePopupConfig>): Promise<SitePopupConfig> {
  const next = sanitizeSitePopupConfig({
    ...input,
    updatedAt: new Date().toISOString(),
  });

  memoryPopupConfig = next;

  if (!process.env.DATABASE_URL) {
    return next;
  }

  await ensureSettingsTable();
  const pool = getPostgresPool();
  if (!pool) return next;
  await pool.query(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('home_popup', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
     SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(next)]
  );

  return next;
}

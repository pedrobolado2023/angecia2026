import { getPostgresPool } from "@/lib/postgres";

export type SiteDisplayMode = "landing" | "ota";

export interface SiteModeConfig {
  mode: SiteDisplayMode;
  updatedAt: string;
}

const DEFAULT_MODE: SiteDisplayMode =
  (process.env.NEXT_PUBLIC_SITE_MODE || process.env.SITE_MODE || "").trim().toLowerCase() === "ota"
    ? "ota"
    : "landing";

let memoryModeConfig: SiteModeConfig = {
  mode: DEFAULT_MODE,
  updatedAt: new Date(0).toISOString(),
};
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

export function sanitizeSiteMode(input: unknown): SiteDisplayMode {
  return input === "ota" ? "ota" : "landing";
}

export async function getSiteModeConfig(): Promise<SiteModeConfig> {
  if (!process.env.DATABASE_URL) {
    return memoryModeConfig;
  }

  try {
    await ensureSettingsTable();
    const pool = getPostgresPool();
    if (!pool) return memoryModeConfig;
    const result = await pool.query<{ value: { mode?: string; updatedAt?: string }; updated_at: Date }>(
      "SELECT value, updated_at FROM site_settings WHERE key = 'site_display_mode' LIMIT 1"
    );
    if (result.rows.length === 0) {
      return memoryModeConfig;
    }
    const row = result.rows[0];
    return {
      mode: sanitizeSiteMode(row.value?.mode),
      updatedAt: row.value?.updatedAt || row.updated_at?.toISOString() || new Date().toISOString(),
    };
  } catch (err) {
    console.error("[SiteMode] Erro ao ler modo do site:", err);
    return memoryModeConfig;
  }
}

export async function saveSiteModeConfig(modeInput: unknown): Promise<SiteModeConfig> {
  const next: SiteModeConfig = {
    mode: sanitizeSiteMode(modeInput),
    updatedAt: new Date().toISOString(),
  };
  memoryModeConfig = next;

  if (!process.env.DATABASE_URL) {
    return next;
  }

  await ensureSettingsTable();
  const pool = getPostgresPool();
  if (!pool) return next;
  await pool.query(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('site_display_mode', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
     SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(next)]
  );
  return next;
}

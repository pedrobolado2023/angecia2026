import { getPostgresPool } from "@/lib/postgres";

export interface AgentPaymentOrderRow {
  reference: string;
  guest_name: string;
  guest_cpf: string;
  guest_email: string;
  guest_phone: string;
  hotel_name: string;
  room_name: string;
  board_name: string | null;
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  amount_brl: number;
  payment_method: string;
  mp_preference_id: string | null;
  mp_payment_id: string | null;
  status: string;
  whatsapp_notified_at: string | null;
  created_at: string;
  updated_at: string;
}

let agentOrdersTableEnsured = false;

export async function ensureAgentOrdersTable(): Promise<void> {
  if (agentOrdersTableEnsured) return;
  const pool = getPostgresPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agent_payment_orders (
      reference TEXT PRIMARY KEY,
      guest_name TEXT NOT NULL,
      guest_cpf TEXT NOT NULL,
      guest_email TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      hotel_name TEXT NOT NULL,
      room_name TEXT NOT NULL,
      board_name TEXT,
      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,
      adults INTEGER NOT NULL DEFAULT 2,
      children INTEGER NOT NULL DEFAULT 0,
      amount_brl NUMERIC(12, 2) NOT NULL,
      payment_method TEXT NOT NULL,
      mp_preference_id TEXT,
      mp_payment_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      whatsapp_notified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_agent_payment_orders_phone_created
      ON agent_payment_orders (guest_phone, created_at DESC);
  `);
  agentOrdersTableEnsured = true;
}

export function getAgentMercadoPagoToken(): string {
  const mode = (process.env.CHECKOUT_MODE || "").trim().toLowerCase();
  if (mode === "test") {
    return (
      process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim() ||
      process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
      process.env.MP_ACCESS_TOKEN?.trim() ||
      ""
    );
  }
  return (
    process.env.MERCADOPAGO_PROD_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ||
    process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim() ||
    process.env.MP_ACCESS_TOKEN?.trim() ||
    ""
  );
}

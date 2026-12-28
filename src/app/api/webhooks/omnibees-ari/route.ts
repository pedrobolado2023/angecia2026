import { NextResponse } from "next/server";

// Webhook Omnibees ARI desativado (canal não utilizado).
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Webhook Omnibees desativado." },
    { status: 410, headers: { "Cache-Control": "private, no-store" } }
  );
}

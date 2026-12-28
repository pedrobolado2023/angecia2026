import { NextResponse } from "next/server";

const headers = { "Cache-Control": "private, no-store" };

// Integração Omnibees desativada (canal não utilizado).
export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Integração Omnibees desativada." },
    { status: 410, headers }
  );
}

export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Integração Omnibees desativada." },
    { status: 410, headers }
  );
}

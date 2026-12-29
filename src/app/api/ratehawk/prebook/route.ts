import { NextRequest, NextResponse } from "next/server";
import { authenticatedCustomer } from "@/lib/customerSession";
import { authenticatedAdmin } from "@/lib/adminSession";
import { prebookRateHawkRate } from "@/lib/ratehawk";

export async function POST(request: NextRequest) {
  const isAdmin = await authenticatedAdmin(request, { mutation: true, allowMachine: true });
  const customer = isAdmin ? null : await authenticatedCustomer(request);
  if (!isAdmin && !customer) {
    return NextResponse.json(
      { ok: false, error: "Entre na sua conta para validar a tarifa." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const body = await request.json().catch(() => null);
  const bookHash = typeof body?.bookHash === "string" ? body.bookHash.trim() : "";
  if (!bookHash || bookHash.length > 512) {
    return NextResponse.json(
      { ok: false, error: "Parâmetro 'bookHash' obrigatório." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const res = await prebookRateHawkRate(bookHash);
  return NextResponse.json(res, {
    status: res.ok ? 200 : res.status || 502,
    headers: { "Cache-Control": "private, no-store" },
  });
}

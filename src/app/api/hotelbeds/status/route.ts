import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin } from "@/lib/adminSession";
import { checkHotelbedsStatus } from "@/lib/hotelbeds";

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const result = await checkHotelbedsStatus();
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}


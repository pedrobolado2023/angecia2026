import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin, adminHeaders } from "@/lib/adminSession";
import { checkRateHawkStatus } from "@/lib/ratehawk";

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  const status = await checkRateHawkStatus();
  return NextResponse.json(status, { headers: adminHeaders });
}

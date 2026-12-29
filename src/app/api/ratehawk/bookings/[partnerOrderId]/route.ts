import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin, adminHeaders } from "@/lib/adminSession";
import { cancelRateHawkBooking, checkRateHawkBookingStatus } from "@/lib/ratehawk";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ partnerOrderId: string }> }
) {
  if (!(await authenticatedAdmin(request, { allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  const { partnerOrderId } = await context.params;
  if (!partnerOrderId || partnerOrderId.length > 128) {
    return NextResponse.json({ ok: false, error: "partnerOrderId inválido." }, { status: 400, headers: adminHeaders });
  }
  const res = await checkRateHawkBookingStatus(partnerOrderId);
  return NextResponse.json(res, { status: res.ok ? 200 : 400, headers: adminHeaders });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ partnerOrderId: string }> }
) {
  if (!(await authenticatedAdmin(request, { mutation: true, allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  const { partnerOrderId } = await context.params;
  if (!partnerOrderId || partnerOrderId.length > 128) {
    return NextResponse.json({ ok: false, error: "partnerOrderId inválido." }, { status: 400, headers: adminHeaders });
  }
  const res = await cancelRateHawkBooking(partnerOrderId);
  return NextResponse.json(res, { status: res.ok ? 200 : 400, headers: adminHeaders });
}

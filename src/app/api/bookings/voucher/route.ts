import { NextRequest, NextResponse } from "next/server";
import { renderBookingVoucher } from "@/lib/bookingVoucher";
import { authenticatedCustomer } from "@/lib/customerSession";
import { checkoutDb, getCheckoutOrder, isOrderId, refreshVoucherDetails } from "@/lib/checkout";
import { sendBookingVoucherEmail } from "@/lib/voucherEmail";

const headers = { "Cache-Control": "private, no-store" };

async function loadActiveConfirmedOrder(orderId: string | null, customer: NonNullable<Awaited<ReturnType<typeof authenticatedCustomer>>>) {
  if (!isOrderId(orderId)) return { error: NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers }) };
  const order = await getCheckoutOrder(orderId, customer);
  if (!order?.voucher || order.state !== "confirmed" || order.payment?.status !== "approved") {
    return { error: NextResponse.json({ error: "Voucher indisponível." }, { status: 404, headers }) };
  }
  const updated = await refreshVoucherDetails(order).catch(() => order);
  const db = await checkoutDb();
  const cancelled = await db.query(
    "SELECT 1 FROM bookings WHERE booking_code = $1 AND owner_member_code = $2 AND reservation_status = 'CANCELLED'",
    [order.id, customer.id]
  );
  if (cancelled.rowCount) {
    return { error: NextResponse.json({ error: "A reserva está cancelada." }, { status: 409, headers }) };
  }
  return { order: updated };
}

export async function GET(request: NextRequest) {
  const customer = await authenticatedCustomer(request);
  if (!customer) return NextResponse.json({ error: "Entre na sua conta." }, { status: 401, headers });
  const orderId = request.nextUrl.searchParams.get("orderId");

  try {
    const loaded = await loadActiveConfirmedOrder(orderId, customer);
    if (loaded.error) return loaded.error;
    const pdf = await renderBookingVoucher(loaded.order);
    return new NextResponse(new Uint8Array(pdf), { headers: {
      ...headers, "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="voucher-${orderId}.pdf"`,
    } });
  } catch {
    return NextResponse.json({ error: "Não foi possível gerar o voucher no momento." }, { status: 503, headers });
  }
}

export async function POST(request: NextRequest) {
  const customer = await authenticatedCustomer(request);
  if (!customer) return NextResponse.json({ error: "Entre na sua conta." }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : null;

  try {
    const loaded = await loadActiveConfirmedOrder(orderId, customer);
    if (loaded.error) return loaded.error;
    const result = await sendBookingVoucherEmail(loaded.order);
    if (!result.sent) {
      return NextResponse.json(
        { ok: false, error: "Não foi possível enviar o e-mail agora. Confira a configuração do provedor de e-mail.", reason: result.reason },
        { status: 502, headers }
      );
    }
    return NextResponse.json(
      { ok: true, email: loaded.order.payload.booking.primaryEmail || loaded.order.customer_email },
      { headers }
    );
  } catch {
    return NextResponse.json({ error: "Não foi possível enviar o voucher por e-mail no momento." }, { status: 503, headers });
  }
}

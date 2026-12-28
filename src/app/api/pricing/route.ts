import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin, adminHeaders } from "@/lib/adminSession";
import { calculateVellutoPricing } from "@/lib/pricingEngine";

export async function POST(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { mutation: true, allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  try {
    const body = await request.json();
    const netRate = Number(body.netRate);
    const barRate = body.barRate ? Number(body.barRate) : undefined;
    const customMarkup = body.markup ? Number(body.markup) : 0.15;

    const pricing = calculateVellutoPricing(netRate, barRate, customMarkup);
    return NextResponse.json(
      {
        status: "APPROVED_BY_AGENT_02",
        timestamp: new Date().toISOString(),
        pricing,
      },
      { headers: adminHeaders }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro no motor de precificação.";
    return NextResponse.json(
      {
        status: "BLOCKED_BY_FINOPS_GUARDRAIL",
        error: message,
      },
      { status: 400, headers: adminHeaders }
    );
  }
}

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  const { searchParams } = new URL(request.url);
  const netRate = Number(searchParams.get("netRate") || "1630");
  const barRate = Number(searchParams.get("barRate") || "2400");

  try {
    const pricing = calculateVellutoPricing(netRate, barRate, 0.15);
    return NextResponse.json(
      {
        status: "APPROVED_BY_AGENT_02",
        pricing,
      },
      { headers: adminHeaders }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro de validação financeira.";
    return NextResponse.json({ status: "BLOCKED", error: message }, { status: 400, headers: adminHeaders });
  }
}

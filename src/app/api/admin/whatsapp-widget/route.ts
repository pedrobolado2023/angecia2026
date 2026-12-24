import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin } from "@/lib/adminSession";
import { getWhatsappWidgetConfig, saveWhatsappWidgetConfig } from "@/lib/whatsappWidget";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request))) {
    return NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 401, headers });
  }
  const config = await getWhatsappWidgetConfig();
  return NextResponse.json({ config }, { headers });
}

export async function PUT(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { mutation: true }))) {
    return NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 401, headers });
  }

  try {
    const body = await request.json();
    const saved = await saveWhatsappWidgetConfig(body ?? {});
    return NextResponse.json({ ok: true, config: saved }, { headers });
  } catch (err) {
    console.error("[Admin WhatsappWidget] Erro ao salvar:", err);
    return NextResponse.json(
      { error: "Não foi possível salvar a configuração do botão de WhatsApp." },
      { status: 500, headers }
    );
  }
}

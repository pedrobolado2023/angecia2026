import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin } from "@/lib/adminSession";
import { getSitePopupConfig, saveSitePopupConfig } from "@/lib/sitePopup";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request))) {
    return NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 401, headers });
  }
  const config = await getSitePopupConfig();
  return NextResponse.json({ config }, { headers });
}

export async function PUT(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { mutation: true }))) {
    return NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 401, headers });
  }

  try {
    const body = await request.json();
    const saved = await saveSitePopupConfig(body ?? {});
    return NextResponse.json({ ok: true, config: saved }, { headers });
  } catch (err) {
    console.error("[Admin SitePopup] Erro ao salvar:", err);
    return NextResponse.json({ error: "Não foi possível salvar a configuração da pop-up." }, { status: 500, headers });
  }
}

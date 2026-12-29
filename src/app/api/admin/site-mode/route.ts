import { NextRequest, NextResponse } from "next/server";
import { authenticatedAdmin, adminHeaders } from "@/lib/adminSession";
import { getSiteModeConfig, saveSiteModeConfig } from "@/lib/siteMode";

export async function GET(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  const config = await getSiteModeConfig();
  return NextResponse.json({ ok: true, config }, { headers: adminHeaders });
}

export async function PUT(request: NextRequest) {
  if (!(await authenticatedAdmin(request, { mutation: true, allowMachine: true }))) {
    return NextResponse.json(
      { ok: false, error: "Acesso administrativo necessário." },
      { status: 401, headers: adminHeaders }
    );
  }
  try {
    const body = await request.json().catch(() => ({}));
    const saved = await saveSiteModeConfig(body?.mode);
    return NextResponse.json({ ok: true, config: saved }, { headers: adminHeaders });
  } catch (err) {
    console.error("[Admin SiteMode] Erro ao salvar:", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível alterar o modo do site." },
      { status: 500, headers: adminHeaders }
    );
  }
}

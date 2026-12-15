import { NextResponse } from "next/server";
import { getSitePopupConfig, isSitePopupActiveNow } from "@/lib/sitePopup";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getSitePopupConfig();
  const active = isSitePopupActiveNow(config);

  return NextResponse.json(
    {
      active,
      popup: active
        ? {
            mode: config.mode,
            title: config.title,
            autoCloseSeconds: config.autoCloseSeconds,
            htmlContent: config.htmlContent,
            updatedAt: config.updatedAt,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

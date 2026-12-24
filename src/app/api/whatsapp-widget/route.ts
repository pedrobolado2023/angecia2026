import { NextResponse } from "next/server";
import { getWhatsappWidgetConfig } from "@/lib/whatsappWidget";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getWhatsappWidgetConfig();

  return NextResponse.json(
    {
      config: {
        enabled: config.enabled,
        showBubble: config.showBubble,
        phoneNumber: config.phoneNumber,
        bubbleText: config.bubbleText,
        prefilledMessage: config.prefilledMessage,
        updatedAt: config.updatedAt,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

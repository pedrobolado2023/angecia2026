import React from "react";
import { getSiteModeConfig } from "@/lib/siteMode";
import { HospedeClubLandingPage } from "@/components/HospedeClubLandingPage";
import HospedeClubBookingApp from "@/components/HospedeClubBookingApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { mode } = await getSiteModeConfig();

  if (mode === "ota") {
    return <HospedeClubBookingApp />;
  }

  return <HospedeClubLandingPage />;
}

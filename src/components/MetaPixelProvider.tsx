"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { captureMetaAttribution, createMetaEventId } from "@/lib/metaTracking";

const BUILD_META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();

function MetaPixelRouteTracker({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstMountRef = useRef<boolean>(true);
  const lastTrackedRef = useRef<string>("");

  useEffect(() => {
    // Sempre captura UTMs e fbclid no primeiro acesso (mesmo antes do Pixel inicializar)
    captureMetaAttribution();

    if (!pixelId) return;

    const query = searchParams?.toString() || "";
    const urlKey = query ? `${pathname}?${query}` : pathname || "/";

    // O PageView inicial é disparado pelo script base (após fbq('init')).
    // Nas trocas de rota seguintes, dispara PageView manualmente aqui.
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      lastTrackedRef.current = urlKey;
      return;
    }

    if (lastTrackedRef.current === urlKey) return;
    lastTrackedRef.current = urlKey;

    if (typeof window !== "undefined" && typeof window.fbq === "function") {
      const eventId = createMetaEventId("pv");
      window.fbq("track", "PageView", {}, { eventID: eventId });
    }
  }, [pathname, searchParams, pixelId]);

  return null;
}

export function MetaPixelProvider() {
  const [pixelId, setPixelId] = useState<string>(BUILD_META_PIXEL_ID);

  useEffect(() => {
    if (BUILD_META_PIXEL_ID) return;
    let active = true;
    fetch("/api/tracking/meta", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && typeof data?.pixelId === "string" && /^\d{5,30}$/.test(data.pixelId)) {
          setPixelId(data.pixelId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const safePixelId = /^\d{5,30}$/.test(pixelId) ? pixelId : "";

  return (
    <>
      {safePixelId && (
        <>
          <Script
            id="meta-pixel-base"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
                !function(f,b,e,v,n,t,s)
                {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
                n.callMethod.apply(n,arguments):n.queue.push(arguments)};
                if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
                n.queue=[];t=b.createElement(e);t.async=!0;
                t.src=v;s=b.getElementsByTagName(e)[0];
                s.parentNode.insertBefore(t,s)}(window, document,'script',
                'https://connect.facebook.net/en_US/fbevents.js');
                fbq('init', '${safePixelId}');
                fbq('track', 'PageView');
              `,
            }}
          />
          <noscript>
            <img
              height="1"
              width="1"
              style={{ display: "none" }}
              alt=""
              src={`https://www.facebook.com/tr?id=${safePixelId}&ev=PageView&noscript=1`}
            />
          </noscript>
        </>
      )}
      <Suspense fallback={null}>
        <MetaPixelRouteTracker pixelId={safePixelId} />
      </Suspense>
    </>
  );
}

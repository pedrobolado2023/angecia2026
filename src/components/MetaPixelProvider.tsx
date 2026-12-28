"use client";

import React, { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { captureMetaAttribution, createMetaEventId } from "@/lib/metaTracking";

const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();

function MetaPixelRouteTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstMountRef = useRef<boolean>(true);
  const lastTrackedRef = useRef<string>("");

  useEffect(() => {
    // Sempre captura UTMs e fbclid no primeiro acesso (mesmo se o Pixel ainda estiver desligado)
    captureMetaAttribution();

    if (!META_PIXEL_ID) return;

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
  }, [pathname, searchParams]);

  return null;
}

export function MetaPixelProvider() {
  return (
    <>
      {META_PIXEL_ID && (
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
                fbq('init', '${META_PIXEL_ID}');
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
              src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
            />
          </noscript>
        </>
      )}
      <Suspense fallback={null}>
        <MetaPixelRouteTracker />
      </Suspense>
    </>
  );
}

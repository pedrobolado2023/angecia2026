"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { trackMetaEvent } from "@/lib/metaTracking";

interface WhatsappWidgetPublicConfig {
  enabled: boolean;
  showBubble: boolean;
  phoneNumber: string;
  bubbleText: string;
  prefilledMessage: string;
  updatedAt: string;
}

const DEFAULT_CONFIG: WhatsappWidgetPublicConfig = {
  enabled: true,
  showBubble: true,
  phoneNumber: "",
  bubbleText: "Você pode fazer a reserva também pelo WhatsApp!",
  prefilledMessage: "Olá! Gostaria de ajuda para fazer uma reserva no Hóspede Club.",
  updatedAt: "",
};

export function WhatsAppIcon({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.004 2.667c-7.362 0-13.337 5.975-13.337 13.337 0 2.352.614 4.648 1.78 6.672L2.667 29.333l6.82-1.789a13.28 13.28 0 0 0 6.517 1.703h.006c7.36 0 13.334-5.975 13.334-13.337 0-3.562-1.387-6.911-3.905-9.43a13.24 13.24 0 0 0-9.435-3.813zm0 24.337h-.005a11.06 11.06 0 0 1-5.637-1.542l-.404-.24-4.047 1.061 1.08-3.946-.263-.418a11.033 11.033 0 0 1-1.693-5.915c0-6.115 4.974-11.09 11.093-11.09 2.963 0 5.747 1.154 7.84 3.25a11.016 11.016 0 0 1 3.246 7.843c0 6.116-4.975 11.065-11.21 11.065zm6.082-8.282c-.333-.167-1.972-.973-2.278-1.084-.306-.111-.528-.167-.75.167-.222.333-.861 1.084-1.056 1.306-.195.222-.389.25-.722.083-.333-.167-1.407-.519-2.681-1.655-.991-.884-1.66-1.976-1.855-2.309-.195-.333-.021-.513.146-.679.15-.149.333-.389.5-.583.167-.195.222-.333.333-.556.111-.222.056-.417-.028-.583-.083-.167-.75-1.806-1.028-2.473-.271-.649-.546-.561-.75-.571a12.7 12.7 0 0 0-.639-.011c-.222 0-.583.083-.889.417-.306.333-1.167 1.14-1.167 2.78s1.195 3.224 1.361 3.446c.167.222 2.352 3.591 5.698 5.035.796.344 1.418.549 1.902.703.8.254 1.528.218 2.103.132.641-.096 1.972-.806 2.25-1.584.278-.778.278-1.445.195-1.584-.083-.139-.306-.222-.639-.389z" />
    </svg>
  );
}

export function FloatingWhatsAppWidget() {
  const pathname = usePathname();
  const [config, setConfig] = useState<WhatsappWidgetPublicConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [unconfiguredNotice, setUnconfiguredNotice] = useState(false);

  useEffect(() => {
    if (pathname?.startsWith("/privado")) return;
    let active = true;

    try {
      if (sessionStorage.getItem("hc_wa_bubble_dismissed") === "1") {
        setBubbleDismissed(true);
      }
    } catch {
      // ignore storage errors
    }

    async function load() {
      try {
        const res = await fetch("/api/whatsapp-widget", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data?.config) return;
        setConfig({
          enabled: Boolean(data.config.enabled),
          showBubble: Boolean(data.config.showBubble),
          phoneNumber: String(data.config.phoneNumber || ""),
          bubbleText: String(
            data.config.bubbleText || DEFAULT_CONFIG.bubbleText
          ),
          prefilledMessage: String(
            data.config.prefilledMessage || DEFAULT_CONFIG.prefilledMessage
          ),
          updatedAt: String(data.config.updatedAt || ""),
        });
      } catch {
        // fallback silencioso mantém o widget padrão
      } finally {
        if (active) setLoaded(true);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [pathname]);

  if (pathname?.startsWith("/privado")) return null;
  if (!loaded || !config.enabled) return null;

  const cleanPhone = config.phoneNumber.replace(/\D/g, "");
  const hasPhone = cleanPhone.length >= 10;
  const waHref = hasPhone
    ? `https://wa.me/${cleanPhone}${
        config.prefilledMessage
          ? `?text=${encodeURIComponent(config.prefilledMessage)}`
          : ""
      }`
    : undefined;

  const handleDismissBubble = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBubbleDismissed(true);
    try {
      sessionStorage.setItem("hc_wa_bubble_dismissed", "1");
    } catch {
      // ignore
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (!hasPhone) {
      e.preventDefault();
      setUnconfiguredNotice(true);
      setTimeout(() => setUnconfiguredNotice(false), 3500);
      return;
    }
    trackMetaEvent(
      "Lead",
      {
        content_name: "whatsapp_widget",
        content_category: "whatsapp",
      },
      { mirrorCapi: true }
    );
  };

  return (
    <div
      className="fixed right-3 sm:right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-40 flex items-end gap-2 sm:gap-2.5 max-w-[calc(100vw-1.5rem)] pointer-events-none"
      aria-live="polite"
    >
      {/* Aviso discreto caso o admin ainda não tenha preenchido o número */}
      {unconfiguredNotice && (
        <div className="pointer-events-auto mb-1 bg-[#182026] text-white text-[11px] leading-snug px-3 py-2 rounded-xl shadow-lg max-w-[210px]">
          Atendimento via WhatsApp será ativado em breve.
        </div>
      )}

      {/* Caixinha compacta de convite */}
      {!unconfiguredNotice && config.showBubble && !bubbleDismissed && config.bubbleText && (
        <div className="pointer-events-auto relative mb-1.5 flex items-start gap-1.5 bg-white border border-[#E5DEC9] text-[#182026] px-3 py-2 rounded-2xl rounded-br-sm shadow-[0_8px_24px_rgba(24,32,38,0.12)] max-w-[195px] sm:max-w-[225px]">
          <a
            href={waHref || "#whatsapp"}
            target={hasPhone ? "_blank" : undefined}
            rel={hasPhone ? "noopener noreferrer" : undefined}
            onClick={handleClick}
            className="text-[11px] sm:text-xs leading-snug font-medium text-[#182026] hover:text-[#0F5257] transition-colors pr-1"
          >
            {config.bubbleText}
          </a>
          <button
            type="button"
            onClick={handleDismissBubble}
            aria-label="Fechar aviso do WhatsApp"
            className="shrink-0 -mr-1 -mt-0.5 p-0.5 rounded-full text-[#5C646B] hover:text-[#182026] hover:bg-[#F3EDE2] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Botão flutuante redondo oficial do WhatsApp */}
      <a
        href={waHref || "#whatsapp"}
        target={hasPhone ? "_blank" : undefined}
        rel={hasPhone ? "noopener noreferrer" : undefined}
        onClick={handleClick}
        aria-label="Fazer reserva pelo WhatsApp"
        title="Fazer reserva pelo WhatsApp"
        className="pointer-events-auto shrink-0 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#25D366] hover:bg-[#20BD5A] text-white shadow-[0_10px_25px_rgba(37,211,102,0.4)] flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-[#25D366]/35"
      >
        <WhatsAppIcon className="w-7 h-7 sm:w-8 sm:h-8" />
      </a>
    </div>
  );
}

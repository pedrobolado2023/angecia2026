"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Clock } from "lucide-react";
import { sanitizePopupHtml } from "@/lib/htmlSanitizer";

interface SitePopupModalProps {
  isOpen: boolean;
  title?: string;
  htmlContent: string;
  autoCloseSeconds?: number;
  onClose: () => void;
}

export function SitePopupModal({
  isOpen,
  title,
  htmlContent,
  autoCloseSeconds = 0,
  onClose,
}: SitePopupModalProps) {
  const [timeLeft, setTimeLeft] = useState<number>(autoCloseSeconds);

  useEffect(() => {
    if (!isOpen) return;
    if (!autoCloseSeconds || autoCloseSeconds <= 0) {
      setTimeLeft(0);
      return;
    }

    setTimeLeft(autoCloseSeconds);
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, autoCloseSeconds, onClose]);

  const safeHtml = useMemo(() => sanitizePopupHtml(htmlContent), [htmlContent]);

  if (!isOpen || !safeHtml) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-300"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Aviso promocional"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0F171A] border border-[#C69C46]/40 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] text-white">
        <div className="sticky top-0 z-10 flex items-center justify-end gap-2 p-3 bg-gradient-to-b from-[#0F171A] to-transparent">
          {autoCloseSeconds > 0 && timeLeft > 0 && (
            <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-[11px] font-medium text-[#E5DEC9]">
              <Clock className="w-3.5 h-3.5 text-[#E8C574]" />
              <span>Fecha em {timeLeft}s</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-black/50 hover:bg-white/15 border border-white/15 text-white/80 hover:text-white transition-colors cursor-pointer"
            aria-label="Fechar pop-up"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="px-6 pb-6 pt-1"
          onClick={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest("a, button")) {
              onClose();
            }
          }}
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </div>
    </div>
  );
}

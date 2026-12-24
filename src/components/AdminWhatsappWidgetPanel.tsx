"use client";

import React, { useEffect, useState } from "react";
import { Save, CheckCircle2, AlertCircle, RefreshCw, MessageCircle, ExternalLink } from "lucide-react";
import { WhatsAppIcon } from "@/components/FloatingWhatsAppWidget";

interface WhatsappWidgetForm {
  enabled: boolean;
  showBubble: boolean;
  phoneNumber: string;
  bubbleText: string;
  prefilledMessage: string;
}

export function AdminWhatsappWidgetPanel() {
  const [form, setForm] = useState<WhatsappWidgetForm>({
    enabled: true,
    showBubble: true,
    phoneNumber: "",
    bubbleText: "Você pode fazer a reserva também pelo WhatsApp!",
    prefilledMessage: "Olá! Gostaria de ajuda para fazer uma reserva no Hóspede Club.",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/admin/whatsapp-widget", { cache: "no-store" });
        if (!res.ok) throw new Error("Falha ao carregar configuração do WhatsApp.");
        const data = await res.json();
        if (!active || !data?.config) return;
        setForm({
          enabled: Boolean(data.config.enabled),
          showBubble: Boolean(data.config.showBubble),
          phoneNumber: String(data.config.phoneNumber || ""),
          bubbleText: String(data.config.bubbleText || "Você pode fazer a reserva também pelo WhatsApp!"),
          prefilledMessage: String(data.config.prefilledMessage || ""),
        });
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            text: err instanceof Error ? err.message : "Erro ao carregar configuração.",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const cleanPhone = form.phoneNumber.replace(/\D/g, "");
  const previewLink =
    cleanPhone.length >= 10
      ? `https://wa.me/${cleanPhone}${
          form.prefilledMessage.trim()
            ? `?text=${encodeURIComponent(form.prefilledMessage.trim())}`
            : ""
        }`
      : "";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/whatsapp-widget", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          phoneNumber: cleanPhone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Não foi possível salvar.");
      }
      setForm({
        enabled: Boolean(data.config.enabled),
        showBubble: Boolean(data.config.showBubble),
        phoneNumber: String(data.config.phoneNumber || ""),
        bubbleText: String(data.config.bubbleText || ""),
        prefilledMessage: String(data.config.prefilledMessage || ""),
      });
      setFeedback({
        type: "success",
        text: "Configuração do botão de WhatsApp salva e já publicada em todo o site!",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao salvar configuração.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 sm:p-10 flex items-center gap-3 text-sm text-[#5C646B]">
        <RefreshCw className="w-4 h-4 animate-spin text-[#B8863B]" />
        <span>Carregando configurações do botão de WhatsApp...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8">
      <div className="bg-white border border-[#E5DEC9] rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 sm:px-7 py-5 border-b border-[#EFE9DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#25D366]/15 text-[#1CA64E] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#182026]">
                Botão Flutuante de WhatsApp
              </h2>
              <p className="text-xs text-[#5C646B]">
                Exibido no canto inferior direito em todas as páginas do site, acompanhando o scroll.
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
              form.enabled
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-zinc-100 text-zinc-600 border border-zinc-200"
            }`}
          >
            {form.enabled ? "Ativo no site" : "Oculto"}
          </span>
        </div>

        <form onSubmit={handleSave} className="p-5 sm:p-7 space-y-6">
          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF7F2] border border-[#E5DEC9] cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#182026]">Exibir botão no site</p>
                <p className="text-[11px] text-[#5C646B]">Ativa ou oculta o ícone flutuante.</p>
              </div>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#0F5257] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF7F2] border border-[#E5DEC9] cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#182026]">Exibir caixinha de texto</p>
                <p className="text-[11px] text-[#5C646B]">Mostra o convite ao lado do ícone.</p>
              </div>
              <input
                type="checkbox"
                checked={form.showBubble}
                onChange={(e) => setForm((prev) => ({ ...prev, showBubble: e.target.checked }))}
                className="w-4 h-4 accent-[#0F5257] cursor-pointer"
              />
            </label>
          </div>

          {/* Número */}
          <div>
            <label
              htmlFor="wa-widget-phone"
              className="block text-xs font-semibold text-[#182026] mb-1.5"
            >
              Número do WhatsApp (com DDI e DDD)
            </label>
            <input
              id="wa-widget-phone"
              type="text"
              inputMode="numeric"
              value={form.phoneNumber}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  phoneNumber: e.target.value.replace(/\D/g, "").slice(0, 15),
                }))
              }
              placeholder="Ex: 5562993473656"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E2D9C8] text-sm text-[#182026] focus:outline-none focus:border-[#B8863B]"
            />
            <p className="text-[11px] text-[#5C646B] mt-1">
              Apenas números, começando por <strong>55</strong> (Brasil) + DDD + número.
            </p>
          </div>

          {/* Texto da caixinha */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wa-widget-bubble"
                className="block text-xs font-semibold text-[#182026]"
              >
                Texto da caixinha de convite
              </label>
              <span className="text-[11px] text-[#5C646B]">
                {form.bubbleText.length}/140
              </span>
            </div>
            <input
              id="wa-widget-bubble"
              type="text"
              maxLength={140}
              value={form.bubbleText}
              onChange={(e) => setForm((prev) => ({ ...prev, bubbleText: e.target.value }))}
              placeholder="Você pode fazer a reserva também pelo WhatsApp!"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E2D9C8] text-sm text-[#182026] focus:outline-none focus:border-[#B8863B]"
            />
            <p className="text-[11px] text-[#5C646B] mt-1">
              Prefira frases curtas para manter a caixinha discreta no celular.
            </p>
          </div>

          {/* Mensagem inicial pré-preenchida */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wa-widget-prefilled"
                className="block text-xs font-semibold text-[#182026]"
              >
                Mensagem inicial ao abrir o WhatsApp (opcional)
              </label>
              <span className="text-[11px] text-[#5C646B]">
                {form.prefilledMessage.length}/300
              </span>
            </div>
            <textarea
              id="wa-widget-prefilled"
              rows={2}
              maxLength={300}
              value={form.prefilledMessage}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, prefilledMessage: e.target.value }))
              }
              placeholder="Olá! Gostaria de ajuda para fazer uma reserva no Hóspede Club."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E2D9C8] text-sm text-[#182026] focus:outline-none focus:border-[#B8863B] resize-none"
            />
          </div>

          {/* Prévia ao vivo */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#F6F2EA] border border-dashed border-[#D8CCB7]">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[#7A541C] mb-3">
              Prévia visual no site
            </p>
            <div className="flex items-end justify-end gap-2.5 min-h-[64px]">
              {form.showBubble && form.bubbleText.trim() && (
                <div className="mb-1.5 bg-white border border-[#E5DEC9] text-[#182026] px-3 py-2 rounded-2xl rounded-br-sm shadow-sm max-w-[225px] text-xs leading-snug font-medium">
                  {form.bubbleText}
                </div>
              )}
              <div className="shrink-0 w-13 h-13 rounded-full bg-[#25D366] text-white shadow-[0_8px_20px_rgba(37,211,102,0.35)] flex items-center justify-center">
                <WhatsAppIcon className="w-7 h-7" />
              </div>
            </div>
            {previewLink && (
              <div className="mt-3 pt-3 border-t border-[#E5DEC9] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#5C646B] truncate max-w-[460px]">
                  Link gerado: <code className="text-[#182026]">{previewLink}</code>
                </span>
                <a
                  href={previewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0F5257] hover:underline"
                >
                  Testar link <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-medium ${
                feedback.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#182026] hover:bg-[#0F5257] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? "Salvando..." : "Salvar Alterações"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

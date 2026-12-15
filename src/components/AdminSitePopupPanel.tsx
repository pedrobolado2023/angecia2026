"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, Save, Eye, Calendar, Code2, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { SitePopupModal } from "@/components/SitePopupModal";

type PopupMode = "off" | "custom_html" | "black_friday";

interface PopupFormState {
  enabled: boolean;
  mode: PopupMode;
  title: string;
  startsAt: string;
  endsAt: string;
  autoCloseSeconds: number;
  htmlContent: string;
}

const DEFAULT_HTML_TEMPLATE = `<div style="text-align:center; padding: 12px 4px;">
  <span style="display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(198,156,70,0.18); color:#E8C574; font-size:11px; font-weight:700; letter-spacing:1px; text-transform:uppercase; margin-bottom:12px;">
    Especial Feriado &amp; Férias
  </span>
  <h2 style="font-size:26px; font-weight:700; color:#FFFFFF; margin:0 0 10px 0;">
    Tarifas Exclusivas para Membros
  </h2>
  <p style="font-size:14px; color:#D6D0C4; line-height:1.6; max-width:460px; margin:0 auto 20px auto;">
    Aproveite descontos especiais em hotéis selecionados no Rio de Janeiro, Búzios, Gramado e Nordeste.
  </p>
  <a href="/#buscar" style="display:inline-block; background:#C69C46; color:#0F171A; font-weight:700; font-size:14px; padding:12px 24px; border-radius:12px; text-decoration:none;">
    Buscar Hospedagens
  </a>
</div>`;

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminSitePopupPanel() {
  const [form, setForm] = useState<PopupFormState>({
    enabled: false,
    mode: "off",
    title: "Campanha Sazonal",
    startsAt: "",
    endsAt: "",
    autoCloseSeconds: 0,
    htmlContent: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/admin/site-popup", { cache: "no-store" });
        if (!res.ok) throw new Error("Falha ao carregar configuração.");
        const data = await res.json();
        if (!active || !data?.config) return;
        setForm({
          enabled: Boolean(data.config.enabled),
          mode: data.config.mode || "off",
          title: data.config.title || "Campanha Sazonal",
          startsAt: toDatetimeLocalValue(data.config.startsAt),
          endsAt: toDatetimeLocalValue(data.config.endsAt),
          autoCloseSeconds: Number(data.config.autoCloseSeconds || 0),
          htmlContent: data.config.htmlContent || "",
        });
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            text: err instanceof Error ? err.message : "Erro ao carregar configuração da pop-up.",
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        enabled: form.mode !== "off" && form.enabled,
        mode: form.mode,
        title: form.title,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        autoCloseSeconds: Number(form.autoCloseSeconds || 0),
        htmlContent: form.htmlContent,
      };

      const res = await fetch("/api/admin/site-popup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Não foi possível salvar.");
      }
      setFeedback({
        type: "success",
        text: "Configuração da pop-up salva com sucesso! Já está valendo no site.",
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
      <div className="max-w-5xl mx-auto p-6">
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-8 flex items-center gap-3 text-sm text-[#6B5B45]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#B8863B]" />
          <span>Carregando configuração da pop-up do site...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-8">
      <div className="bg-white rounded-2xl border border-[#E5DEC9] shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-[#EFE9D9] bg-[#FAF7F2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#B8863B]/15 text-[#9A6D28] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#182026]">
                Pop-up Promocional de Abertura
              </h2>
              <p className="text-xs text-[#6B5B45]">
                Ative, agende o período e edite o HTML da pop-up exibida ao abrir o site.
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              form.enabled && form.mode !== "off"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-stone-100 text-stone-600 border border-stone-200"
            }`}
          >
            {form.enabled && form.mode !== "off" ? "Ativa (respeitando período)" : "Desativada"}
          </span>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          {feedback && (
            <div
              className={`flex items-center gap-2.5 p-3.5 rounded-xl text-sm border ${
                feedback.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-red-50 text-red-800 border-red-200"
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A3F32] mb-1.5">
                Modo da Pop-up
              </label>
              <select
                value={form.mode}
                onChange={(e) => {
                  const nextMode = e.target.value as PopupMode;
                  setForm((prev) => ({
                    ...prev,
                    mode: nextMode,
                    enabled: nextMode !== "off" ? true : false,
                  }));
                }}
                className="w-full rounded-xl border border-[#DFD6C3] bg-white px-3 py-2.5 text-sm text-[#182026] focus:outline-none focus:ring-2 focus:ring-[#B8863B]/40"
              >
                <option value="off">Desativada (não exibir nada)</option>
                <option value="custom_html">HTML Personalizado (Feriado / Evento / Férias)</option>
                <option value="black_friday">Black Friday Padrão</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A3F32] mb-1.5">
                Nome da Campanha (interno)
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ex: Férias de Julho / Natal"
                className="w-full rounded-xl border border-[#DFD6C3] bg-white px-3 py-2.5 text-sm text-[#182026] focus:outline-none focus:ring-2 focus:ring-[#B8863B]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A3F32] mb-1.5">
                Fechar sozinho após (segundos)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={form.autoCloseSeconds}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, autoCloseSeconds: Number(e.target.value || 0) }))
                }
                placeholder="0 = só fecha no X"
                className="w-full rounded-xl border border-[#DFD6C3] bg-white px-3 py-2.5 text-sm text-[#182026] focus:outline-none focus:ring-2 focus:ring-[#B8863B]/40"
              />
              <span className="text-[11px] text-[#8B7B65]">0 = usuário fecha manualmente</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-[#FAF7F2] border border-[#EFE9D9]">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A3F32] mb-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#B8863B]" />
                <span>Início da exibição (opcional)</span>
              </label>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm((prev) => ({ ...prev, startsAt: e.target.value }))}
                className="w-full rounded-xl border border-[#DFD6C3] bg-white px-3 py-2 text-sm text-[#182026]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A3F32] mb-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#B8863B]" />
                <span>Fim da exibição (opcional)</span>
              </label>
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm((prev) => ({ ...prev, endsAt: e.target.value }))}
                className="w-full rounded-xl border border-[#DFD6C3] bg-white px-3 py-2 text-sm text-[#182026]"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4A3F32]">
                <Code2 className="w-3.5 h-3.5 text-[#B8863B]" />
                <span>HTML da Pop-up Personalizada</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    mode: "custom_html",
                    enabled: true,
                    htmlContent: DEFAULT_HTML_TEMPLATE,
                  }))
                }
                className="text-xs font-medium text-[#9A6D28] hover:underline cursor-pointer"
              >
                Inserir modelo pronto de feriado/férias
              </button>
            </div>
            <textarea
              rows={10}
              value={form.htmlContent}
              onChange={(e) => setForm((prev) => ({ ...prev, htmlContent: e.target.value }))}
              placeholder="Cole aqui o código HTML da sua pop-up..."
              className="w-full rounded-xl border border-[#DFD6C3] bg-[#141A1F] text-[#F5EFE6] font-mono text-xs p-4 focus:outline-none focus:ring-2 focus:ring-[#B8863B]/50"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={!form.htmlContent.trim()}
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DFD6C3] bg-white hover:bg-[#FAF7F2] text-sm font-medium text-[#182026] disabled:opacity-40 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-[#B8863B]" />
              <span>Pré-visualizar HTML</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B8863B] hover:bg-[#9A6D28] text-white text-sm font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Salvando..." : "Salvar Pop-up"}</span>
            </button>
          </div>
        </form>
      </div>

      <SitePopupModal
        isOpen={previewOpen}
        title={form.title}
        htmlContent={form.htmlContent}
        autoCloseSeconds={0}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}

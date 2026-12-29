"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Minus,
  Plus,
  Users,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/FloatingWhatsAppWidget";
import { SitePopupModal } from "@/components/SitePopupModal";
import { BlackFridayModal } from "@/components/BlackFridayModal";
import { trackMetaEvent } from "@/lib/metaTracking";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=2000&q=85";

const EDITORIAL_TOP_DESTINATIONS = [
  {
    id: "rio",
    name: "Rio de Janeiro",
    region: "Copacabana, Ipanema & Barra",
    aspect: "aspect-[3/4]",
    image:
      "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?auto=format&fit=crop&w=1000&q=85",
  },
  {
    id: "gramado",
    name: "Gramado",
    region: "Serra Gaúcha",
    aspect: "aspect-[3/4]",
    image:
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=85",
  },
  {
    id: "buzios",
    name: "Búzios",
    region: "Península & Praias",
    aspect: "aspect-[4/3]",
    image:
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1000&q=85",
  },
];

const EDITORIAL_MORE_DESTINATIONS = [
  {
    id: "sao-paulo",
    name: "São Paulo",
    region: "Jardins, Faria Lima & Paulista",
    image:
      "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=85",
  },
  {
    id: "maceio",
    name: "Maceió & Maragogi",
    region: "Litoral de Alagoas",
    image:
      "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1000&q=85",
  },
  {
    id: "florianopolis",
    name: "Florianópolis",
    region: "Jurerê & Norte da Ilha",
    image:
      "https://images.unsplash.com/photo-1573052905904-34ad8c27f0cc?auto=format&fit=crop&w=1000&q=85",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "Conte como será sua viagem",
    description:
      "Informe no WhatsApp o destino ou o nome do hotel, as datas e a quantidade de hóspedes. Você pode enviar texto, áudio ou até o print de uma cotação.",
    detail: "Texto · Áudio · Print de outro site",
  },
  {
    number: "02",
    title: "Receba a curadoria sob medida",
    description:
      "Nosso concierge busca as melhores opções 4 e 5 estrelas com tarifa fechada de clube, café da manhã e regras claras de cancelamento.",
    detail: "Hotéis 4 e 5 estrelas · Tarifa privada",
  },
  {
    number: "03",
    title: "Pague com segurança e viaje",
    description:
      "Ao escolher sua hospedagem, enviamos um link seguro do Mercado Pago para Pix ou cartão em até 12x. O voucher chega no WhatsApp e e-mail em até 30 min.",
    detail: "Mercado Pago · Pix ou 12x · Voucher em até 30 min",
  },
];

const FAQ_ITEMS = [
  {
    q: "Como funciona o orçamento pelo WhatsApp?",
    a: "Você informa destino (ou o nome do hotel desejado), datas de check-in e check-out, quantidade de hóspedes e preferência de estrelas. Nosso concierge prepara as melhores opções 4 e 5 estrelas com tarifas privadas direto no seu WhatsApp.",
  },
  {
    q: "Posso pedir orçamento de um hotel específico ou mandar um print?",
    a: "Sim. Você pode digitar o nome do hotel, gravar um áudio explicando o que procura ou enviar um print de uma cotação que viu em outro site para compararmos com a nossa tarifa fechada.",
  },
  {
    q: "Quais são as formas de pagamento?",
    a: "Assim que você escolher a acomodação, enviamos um link seguro do Mercado Pago para pagamento via Pix ou cartão de crédito em até 12x. Nunca pedimos número de cartão ou senha pelo WhatsApp.",
  },
  {
    q: "Em quanto tempo recebo o voucher da minha reserva?",
    a: "Após a confirmação do pagamento e do hotel, seu voucher oficial é encaminhado pelo WhatsApp e por e-mail em um prazo de até 30 minutos.",
  },
  {
    q: "Como funciona a política de cancelamento?",
    a: "Em cada orçamento informamos de forma transparente se a tarifa conta com cancelamento gratuito (e até qual data) ou se é promocional não reembolsável. Você também pode consultar todas as regras na página de Política de Cancelamento.",
  },
];

function formatDateBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function getTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function HospedeClubLandingPage() {
  const today = getTodayIso();
  const [destination, setDestination] = useState("");
  const [checkIn, setCheckIn] = useState(() => addDaysIso(today, 15));
  const [checkOut, setCheckOut] = useState(() => addDaysIso(today, 18));
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [stars, setStars] = useState<"4 ou 5 estrelas" | "5 estrelas" | "4 estrelas">("4 ou 5 estrelas");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [waNumber, setWaNumber] = useState<string>("");
  const [waNotice, setWaNotice] = useState<string | null>(null);

  const [sitePopupData, setSitePopupData] = useState<{
    mode: "custom_html" | "black_friday";
    title: string;
    autoCloseSeconds: number;
    htmlContent: string;
    updatedAt: string;
  } | null>(null);
  const [isCustomPopupOpen, setIsCustomPopupOpen] = useState(false);
  const [isBlackFridayModalOpen, setIsBlackFridayModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/whatsapp-widget", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.config) return;
        setWaNumber(String(data.config.phoneNumber || "").replace(/\D/g, ""));
      })
      .catch(() => {});

    fetch("/api/site-popup", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.active || !data?.popup) return;
        const dismissKey = `hospede_popup_dismissed_${data.popup.updatedAt || "default"}`;
        if (typeof window !== "undefined" && sessionStorage.getItem(dismissKey)) return;
        setSitePopupData(data.popup);
        setTimeout(() => {
          if (!active) return;
          if (data.popup.mode === "black_friday") {
            setIsBlackFridayModalOpen(true);
          } else if (data.popup.mode === "custom_html") {
            setIsCustomPopupOpen(true);
          }
        }, 600);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const dismissPopup = () => {
    setIsCustomPopupOpen(false);
    setIsBlackFridayModalOpen(false);
    if (sitePopupData?.updatedAt) {
      try {
        sessionStorage.setItem(`hospede_popup_dismissed_${sitePopupData.updatedAt}`, "1");
      } catch {
        // ignore
      }
    }
  };

  const openWhatsAppWithMessage = (message: string, sourceLabel: string) => {
    trackMetaEvent(
      "Lead",
      {
        content_name: sourceLabel,
        content_category: "whatsapp_quote",
        destination: destination.trim() || "geral",
      },
      { mirrorCapi: true }
    );

    if (!waNumber || waNumber.length < 10) {
      setWaNotice(
        "Configure o número de WhatsApp em /privado → Botão WhatsApp para ativar o redirecionamento."
      );
      setTimeout(() => setWaNotice(null), 5000);
      return;
    }

    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const destLabel = destination.trim() || "Ainda estou definindo o destino";
    const guestsLabel =
      children > 0
        ? `${adults} ${adults === 1 ? "adulto" : "adultos"} e ${children} ${children === 1 ? "criança" : "crianças"}`
        : `${adults} ${adults === 1 ? "adulto" : "adultos"}`;

    const msg = [
      "Olá! Gostaria de solicitar um orçamento exclusivo pelo *Hóspede Club*:",
      `• Destino ou Hotel: ${destLabel}`,
      `• Check-in: ${formatDateBr(checkIn) || checkIn}`,
      `• Check-out: ${formatDateBr(checkOut) || checkOut}`,
      `• Hóspedes: ${guestsLabel}`,
      `• Categoria desejada: ${stars}`,
    ].join("\n");

    openWhatsAppWithMessage(msg, "landing_quote_form");
  };

  const handleDestinationClick = (cityName: string) => {
    setDestination(cityName);
    const msg = `Olá! Vi ${cityName} no site do Hóspede Club e gostaria de um orçamento para hotéis 4 ou 5 estrelas. Pode me ajudar?`;
    openWhatsAppWithMessage(msg, `landing_destination_${cityName.toLowerCase()}`);
  };

  const handleDirectWhatsApp = (sourceLabel: string) => {
    const msg =
      "Olá! Vim pelo site do Hóspede Club e gostaria de solicitar um orçamento para hospedagem 4 ou 5 estrelas.";
    openWhatsAppWithMessage(msg, sourceLabel);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF] text-[#161513] font-sans">
      {/* =====================================================================
          HERO EDITORIAL FULL-BLEED (PROPOSTA 1 — FASANO / AMAN)
      ===================================================================== */}
      <section className="relative min-h-[640px] lg:min-h-[86vh] flex flex-col justify-between overflow-hidden bg-[#141917]">
        {/* Fotografia arquitetônica em tela cheia */}
        <img
          src={HERO_IMAGE}
          alt="Piscina de borda infinita em hotel de alto padrão"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
        />
        {/* Gradiente editorial focado na leitura à esquerda e na barra inferior, preservando a luz do mar */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B151B]/75 via-[#0B151B]/35 to-[#0B151B]/10" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B151B]/45 via-transparent to-[#0B151B]/75" />

        {/* Cabeçalho minimalista integrado ao hero */}
        <header className="relative z-20 w-full border-b border-white/15">
          <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 h-20 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="font-serif text-lg sm:text-[21px] tracking-[0.22em] uppercase text-white font-medium"
            >
              Hóspede Club
            </Link>

            <nav className="hidden md:flex items-center gap-10 text-[13px] tracking-[0.06em] text-white/85">
              <a href="#curadoria" className="hover:text-white transition-colors">
                Curadoria
              </a>
              <a href="#como-funciona" className="hover:text-white transition-colors">
                Como funciona
              </a>
              <a href="#duvidas" className="hover:text-white transition-colors">
                Dúvidas
              </a>
            </nav>

            <button
              type="button"
              onClick={() => handleDirectWhatsApp("landing_header_cta")}
              className="inline-flex items-center gap-2 border border-white/55 bg-white/5 backdrop-blur-xs hover:bg-white hover:text-[#161513] text-white text-xs sm:text-[13px] font-medium tracking-[0.04em] px-4 sm:px-5 py-2.5 rounded-[2px] transition-colors cursor-pointer"
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>Falar no WhatsApp</span>
            </button>
          </div>
        </header>

        {/* Chamada editorial + Barra arquitetônica de orçamento */}
        <div className="relative z-10 w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-16 sm:pt-24 pb-10 sm:pb-14">
          <div className="max-w-5xl mb-10 sm:mb-14">
            <h1 className="font-serif text-[38px] sm:text-5xl lg:text-[62px] xl:text-[68px] font-medium text-white leading-[1.06] tracking-[-0.015em] drop-shadow-[0_2px_18px_rgba(0,0,0,0.28)]">
              <span className="block">Viva o extraordinário.</span>
              <span className="block sm:whitespace-nowrap">Reserve com o Hóspede Club.</span>
            </h1>
            <p className="mt-5 text-[15px] sm:text-[18px] text-white/95 font-normal leading-relaxed max-w-xl drop-shadow-[0_1px_10px_rgba(0,0,0,0.3)]">
              Hotéis 4 e 5 estrelas com descontos de até 25%.
              <br />
              Chame no WhatsApp e garanta sua tarifa.
            </p>
          </div>

          {/* Barra única arquitetônica de orçamento */}
          <form
            onSubmit={handleQuoteSubmit}
            className="bg-white rounded-[2px] shadow-[0_24px_60px_-20px_rgba(10,14,12,0.55)] border border-white/70"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#E6E1D7]">
              {/* Destino ou Hotel */}
              <div className="md:col-span-3 px-5 py-4 flex flex-col justify-center">
                <label
                  htmlFor="hc-destination"
                  className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7469] mb-1"
                >
                  Destino ou hotel
                </label>
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-[#7A7469] shrink-0 stroke-[1.75]" />
                  <input
                    id="hc-destination"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Rio de Janeiro, Gramado, Hilton..."
                    className="w-full text-[14px] text-[#161513] placeholder:text-[#9E988C] bg-transparent outline-none font-medium"
                  />
                </div>
              </div>

              {/* Check-in e Check-out */}
              <div className="md:col-span-4 px-5 py-4 grid grid-cols-2 gap-3">
                <div className="flex flex-col justify-center min-w-0">
                  <label
                    htmlFor="hc-checkin"
                    className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7469] mb-1"
                  >
                    Check-in
                  </label>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="w-3.5 h-3.5 text-[#7A7469] shrink-0 hidden sm:block stroke-[1.75]" />
                    <input
                      id="hc-checkin"
                      type="date"
                      min={today}
                      value={checkIn}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckIn(next);
                        if (next && checkOut <= next) {
                          setCheckOut(addDaysIso(next, 2));
                        }
                      }}
                      className="w-full text-[13px] sm:text-[14px] text-[#161513] bg-transparent outline-none font-medium"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-center min-w-0 pl-3 border-l border-[#EFECE5]">
                  <label
                    htmlFor="hc-checkout"
                    className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7469] mb-1"
                  >
                    Check-out
                  </label>
                  <input
                    id="hc-checkout"
                    type="date"
                    min={checkIn || today}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full text-[13px] sm:text-[14px] text-[#161513] bg-transparent outline-none font-medium"
                  />
                </div>
              </div>

              {/* Hóspedes e Categoria */}
              <div className="md:col-span-2 px-5 py-4 flex flex-col justify-center">
                <label
                  htmlFor="hc-guests"
                  className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A7469] mb-1"
                >
                  Hóspedes
                </label>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#7A7469] shrink-0 stroke-[1.75]" />
                  <select
                    id="hc-guests"
                    value={`${adults}-${children}`}
                    onChange={(e) => {
                      const [a, c] = e.target.value.split("-").map(Number);
                      setAdults(a || 2);
                      setChildren(c || 0);
                    }}
                    className="w-full text-[14px] text-[#161513] bg-transparent outline-none font-medium cursor-pointer"
                  >
                    <option value="1-0">1 adulto</option>
                    <option value="2-0">2 adultos</option>
                    <option value="2-1">2 adt · 1 cr</option>
                    <option value="2-2">2 adt · 2 cr</option>
                    <option value="3-0">3 adultos</option>
                    <option value="4-0">4 adultos</option>
                  </select>
                </div>
              </div>

              {/* Botão CTA principal */}
              <div className="md:col-span-3 p-2 flex items-stretch">
                <button
                  type="submit"
                  className="w-full bg-[#1B2620] hover:bg-[#111814] text-white text-[13.5px] font-medium tracking-[0.02em] px-5 py-3.5 rounded-[2px] transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Pedir orçamento no WhatsApp</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Micro-opção de estrelas sutil na base em desktop/mobile */}
            <div className="px-5 py-2.5 bg-[#FAF8F4] border-t border-[#ECE7DD] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B655B]">
              <div className="flex items-center gap-4">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A8377]">
                  Preferência:
                </span>
                {(["4 ou 5 estrelas", "5 estrelas", "4 estrelas"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setStars(opt)}
                    className={`transition-colors cursor-pointer ${
                      stars === opt
                        ? "text-[#161513] font-semibold underline underline-offset-4 decoration-[#1B2620]"
                        : "text-[#7A7469] hover:text-[#161513]"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <span className="hidden sm:inline text-[12px] text-[#7A7469]">
                Atendimento humano · Pix ou até 12x no Mercado Pago · Voucher em até 30 min
              </span>
            </div>
          </form>

          {waNotice && (
            <div className="mt-3 px-4 py-2.5 bg-[#161513]/90 text-white text-xs rounded-[2px]">
              {waNotice}
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          CURADORIA EXCLUSIVA — GALERIA EDITORIAL ASSIMÉTRICA
      ===================================================================== */}
      <section id="curadoria" className="py-20 sm:py-28 bg-[#F6F4EF]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7A7469]">
                Curadoria exclusiva
              </p>
              <h2 className="mt-3 font-serif text-3xl sm:text-5xl font-medium text-[#161513] tracking-[-0.015em]">
                Destinos e hotéis selecionados
              </h2>
            </div>
            <p className="text-[15px] text-[#5E5950] max-w-md leading-relaxed">
              Trabalhamos sob demanda em todo o Brasil. Clique em um destino para abrir uma cotação personalizada no WhatsApp.
            </p>
          </div>

          {/* Linha 1 — Layout editorial assimétrico (2 retratos altos + 1 horizontal) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10 items-start">
            {EDITORIAL_TOP_DESTINATIONS.map((dest, idx) => (
              <button
                key={dest.id}
                type="button"
                onClick={() => handleDestinationClick(dest.name)}
                className={`group text-left cursor-pointer ${
                  idx < 2 ? "md:col-span-4" : "md:col-span-4 md:mt-16"
                }`}
              >
                <div className={`w-full overflow-hidden bg-[#E9E4DA] ${dest.aspect}`}>
                  <img
                    src={dest.image}
                    alt={dest.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
                  />
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-2xl sm:text-[26px] font-medium text-[#161513] group-hover:text-[#1B2620]">
                      {dest.name}
                    </h3>
                    <p className="text-[13px] text-[#726C62] mt-0.5">{dest.region}</p>
                  </div>
                  <span className="text-[12px] font-medium text-[#1B2620] opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 shrink-0">
                    Cotar <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Linha 2 — Mais destinos em grade limpa 3 colunas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10 mt-12 sm:mt-16 pt-12 sm:pt-14 border-t border-[#E3DDD2]">
            {EDITORIAL_MORE_DESTINATIONS.map((dest) => (
              <button
                key={dest.id}
                type="button"
                onClick={() => handleDestinationClick(dest.name)}
                className="group text-left cursor-pointer"
              >
                <div className="w-full aspect-[4/3] overflow-hidden bg-[#E9E4DA]">
                  <img
                    src={dest.image}
                    alt={dest.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
                  />
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-2xl font-medium text-[#161513]">
                      {dest.name}
                    </h3>
                    <p className="text-[13px] text-[#726C62] mt-0.5">{dest.region}</p>
                  </div>
                  <span className="text-[12px] font-medium text-[#1B2620] opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 shrink-0">
                    Cotar <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          COMO FUNCIONA — BLOCO DESTACADO DE ALTO CONTRASTE E TIPOGRAFIA FORTE
      ===================================================================== */}
      <section
        id="como-funciona"
        className="py-24 sm:py-32 bg-[#141917] text-[#F6F4EF] border-y border-white/10"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          {/* Cabeçalho da seção */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end pb-14 border-b border-white/12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D4C3A3]">
                Como funciona
              </p>
              <h2 className="mt-4 font-serif text-4xl sm:text-5xl lg:text-[56px] font-medium text-white leading-[1.06] tracking-[-0.015em]">
                Do pedido ao voucher, em três etapas simples.
              </h2>
            </div>
            <div className="lg:col-span-5 lg:pb-1">
              <p className="text-[15px] sm:text-base text-[#C4BFB5] leading-relaxed">
                Sem formulários intermináveis nem tarifas infladas. Todo o atendimento acontece no seu WhatsApp com total transparência do orçamento até o check-in.
              </p>
            </div>
          </div>

          {/* 3 Etapas destacadas com tipografia limpa e legível */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 mt-14">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.number}
                className="group flex flex-col justify-between bg-white/[0.035] hover:bg-white/[0.06] border border-white/12 hover:border-[#D4C3A3]/45 p-8 sm:p-10 rounded-[2px] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-5xl sm:text-[60px] leading-none font-medium text-[#D4C3A3] tabular-price">
                      {step.number}
                    </span>
                    <span className="h-[1px] w-12 bg-white/20 group-hover:w-16 group-hover:bg-[#D4C3A3]/60 transition-all" />
                  </div>

                  <h3 className="mt-8 font-sans text-[21px] sm:text-[23px] font-semibold tracking-[-0.02em] text-white leading-snug">
                    {step.title}
                  </h3>

                  <p className="mt-4 font-sans text-[15px] sm:text-[15.5px] leading-[1.7] text-[#D5D1C8] font-normal">
                    {step.description}
                  </p>
                </div>

                <div className="mt-8 pt-5 border-t border-white/10">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4C3A3]">
                    {step.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* CTA direto no fechamento da seção */}
          <div className="mt-14 flex flex-col sm:flex-row sm:items-center justify-between gap-6 pt-10 border-t border-white/10">
            <p className="text-[15px] text-[#C4BFB5]">
              Já tem um hotel ou período em mente? Nosso concierge responde em minutos.
            </p>
            <button
              type="button"
              onClick={() => handleDirectWhatsApp("landing_how_it_works_cta")}
              className="inline-flex items-center justify-center gap-2.5 bg-[#F6F4EF] hover:bg-white text-[#141917] text-[14px] font-semibold tracking-[0.01em] px-7 py-4 rounded-[2px] transition-colors cursor-pointer shrink-0"
            >
              <WhatsAppIcon className="w-4 h-4 text-[#1B2620]" />
              <span>Solicitar orçamento no WhatsApp</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          CONCIERGE REAL + TRANSPARÊNCIA NA TARIFA
      ===================================================================== */}
      <section className="py-24 sm:py-32 bg-[#F6F4EF]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Prévia minimalista de conversa no WhatsApp */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="w-full max-w-[360px] bg-[#161513] rounded-[36px] p-3 shadow-[0_30px_70px_-25px_rgba(22,21,19,0.35)]">
                <div className="bg-[#EFEAE2] rounded-[28px] overflow-hidden">
                  {/* Topbar do WhatsApp */}
                  <div className="bg-[#1B2620] text-white px-5 py-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#D4C3A3]/20 border border-[#D4C3A3]/40 flex items-center justify-center font-serif text-sm font-semibold text-[#F6F4EF]">
                      HC
                    </div>
                    <div>
                      <p className="text-[13px] font-semibold leading-tight">
                        Hóspede Club Concierge
                      </p>
                      <p className="text-[11px] text-white/70">Atendimento privado</p>
                    </div>
                  </div>

                  {/* Mensagens */}
                  <div className="p-4 space-y-3 text-[13px] leading-relaxed">
                    <div className="ml-auto max-w-[85%] bg-[#DCF2E4] text-[#161513] px-3.5 py-2.5 rounded-2xl rounded-tr-sm shadow-2xs">
                      Olá! Quero orçamento para um hotel 5 estrelas no Rio, de 13 a 16 de janeiro, 2 adultos.
                    </div>

                    <div className="max-w-[92%] bg-white text-[#161513] px-3.5 py-3 rounded-2xl rounded-tl-sm shadow-2xs space-y-2">
                      <p className="font-semibold text-[#161513]">
                        Opções selecionadas com tarifa privada:
                      </p>
                      <div className="border-l-2 border-[#1B2620] pl-2.5 space-y-1 text-[12.5px]">
                        <p className="font-medium">Hotel Nacional Rio · 5 estrelas</p>
                        <p className="text-[#5E5950]">Luxury Double · Café da manhã</p>
                        <p className="font-semibold text-[#1B2620] tabular-price">
                          R$ 2.681,88 total (3 diárias)
                        </p>
                      </div>
                      <p className="text-[12px] text-[#5E5950]">
                        Deseja fechar pelo link do Mercado Pago (Pix ou até 12x)? O voucher chega em até 30 min.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Texto editorial + Quadro de transparência */}
            <div className="lg:col-span-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7A7469]">
                Atendimento privado
              </p>
              <h2 className="mt-3 font-serif text-4xl sm:text-5xl font-medium text-[#161513] leading-[1.08] tracking-[-0.015em]">
                Sem buscas infinitas.
                <br />
                Apenas as melhores tarifas.
              </h2>
              <p className="mt-5 text-[15.5px] text-[#555047] leading-[1.7] max-w-xl">
                Curadoria humana para quem valoriza tempo e privacidade. Você não precisa comparar dezenas de abas: analisamos a disponibilidade real nos melhores hotéis 4 e 5 estrelas e entregamos as condições mais competitivas direto no seu WhatsApp.
              </p>

              {/* Quadro limpo de transparência de tarifa (sem cara de card genérico) */}
              <div className="mt-10 border-t border-[#DCD6CA]">
                <div className="py-4 border-b border-[#DCD6CA] flex items-center justify-between text-[15px]">
                  <span className="text-[#5E5950]">Tarifa pública média (sites convencionais)</span>
                  <span className="text-[#7A7469] line-through tabular-price font-medium">
                    R$ 2.400 / diária
                  </span>
                </div>
                <div className="py-4 border-b border-[#DCD6CA] flex items-center justify-between text-[15px]">
                  <span className="font-semibold text-[#161513]">Tarifa fechada Hóspede Club</span>
                  <span className="font-semibold text-[#161513] tabular-price text-lg">
                    R$ 1.800 / diária
                  </span>
                </div>
                <div className="py-4 border-b border-[#DCD6CA] flex items-center justify-between text-[14px]">
                  <span className="text-[#5E5950]">Exemplo comparativo de economia real</span>
                  <span className="px-3 py-1 bg-[#E4ECE6] text-[#143D2B] font-semibold text-xs tracking-[0.02em] rounded-[2px]">
                    Descontos de até 25%
                  </span>
                </div>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleDirectWhatsApp("landing_concierge_cta")}
                  className="inline-flex items-center gap-2.5 bg-[#1B2620] hover:bg-[#101713] text-white text-[14px] font-medium px-7 py-4 rounded-[2px] transition-colors cursor-pointer"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>Falar com concierge</span>
                </button>
                <span className="text-[13px] text-[#6E685E]">
                  Orçamento gratuito e sem compromisso
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          DÚVIDAS FREQUENTES — ACORDEÃO EDITORIAL LIMPO
      ===================================================================== */}
      <section id="duvidas" className="py-20 sm:py-28 bg-[#EFECE5] border-t border-[#E2DCD0]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7A7469]">
                Dúvidas frequentes
              </p>
              <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-medium text-[#161513] leading-tight">
                Tudo o que você precisa saber antes de reservar.
              </h2>
              <p className="mt-4 text-[14.5px] text-[#5E5950] leading-relaxed">
                Ficou com alguma pergunta específica sobre um hotel ou data? Fale diretamente com a nossa equipe.
              </p>
              <button
                type="button"
                onClick={() => handleDirectWhatsApp("landing_faq_cta")}
                className="mt-6 inline-flex items-center gap-2 text-[13px] font-semibold text-[#1B2620] underline underline-offset-4 hover:text-[#161513] cursor-pointer"
              >
                <span>Tirar dúvida no WhatsApp</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-8 border-t border-[#D6CFC2]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="border-b border-[#D6CFC2]">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-6 flex items-center justify-between gap-6 text-left cursor-pointer group"
                    >
                      <span className="font-sans text-[16px] sm:text-[17px] font-semibold text-[#161513] group-hover:text-[#1B2620] transition-colors">
                        {item.q}
                      </span>
                      <span className="text-[#5E5950] shrink-0">
                        {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="pb-6 pr-8 text-[15px] text-[#555047] leading-[1.7]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          RODAPÉ EDITORIAL FOSCO
      ===================================================================== */}
      <footer className="bg-[#111412] text-[#B7B2A8] py-14 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex flex-col items-center text-center gap-6">
          <Link
            href="/"
            className="font-serif text-xl tracking-[0.26em] uppercase text-white font-medium"
          >
            Hóspede Club
          </Link>

          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[13px] text-[#A8A398]">
            <a href="#curadoria" className="hover:text-white transition-colors">
              Curadoria
            </a>
            <a href="#como-funciona" className="hover:text-white transition-colors">
              Como funciona
            </a>
            <Link href="/cancelamento" className="hover:text-white transition-colors">
              Cancelamento
            </Link>
            <Link href="/privacidade" className="hover:text-white transition-colors">
              Privacidade
            </Link>
            <Link href="/termos" className="hover:text-white transition-colors">
              Termos
            </Link>
          </div>

          <p className="text-xs text-[#7C776E]">
            © {new Date().getFullYear()} Hóspede Club. Todos os direitos reservados. Curadoria de hospedagens no Brasil.
          </p>
        </div>
      </footer>

      {/* Popups configuráveis via /privado */}
      {isCustomPopupOpen && sitePopupData?.mode === "custom_html" && (
        <SitePopupModal
          isOpen={true}
          title={sitePopupData.title}
          htmlContent={sitePopupData.htmlContent}
          autoCloseSeconds={sitePopupData.autoCloseSeconds}
          onClose={dismissPopup}
        />
      )}
      {isBlackFridayModalOpen && sitePopupData?.mode === "black_friday" && (
        <BlackFridayModal
          isOpen={true}
          onClose={dismissPopup}
          onSelectDestination={(_cityId, cityName) => {
            dismissPopup();
            handleDestinationClick(cityName);
          }}
        />
      )}
    </div>
  );
}

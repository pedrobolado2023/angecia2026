"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Headphones,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  ArrowRight,
  Mic,
  Image as ImageIcon,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/FloatingWhatsAppWidget";
import { SitePopupModal } from "@/components/SitePopupModal";
import { BlackFridayModal } from "@/components/BlackFridayModal";
import { trackMetaEvent } from "@/lib/metaTracking";

const FEATURED_DESTINATIONS = [
  {
    id: "rio",
    name: "Rio de Janeiro",
    region: "Copacabana, Ipanema & Barra",
    badge: "5 Estrelas & Frente-Mar",
    highlight: "Curadoria nos melhores hotéis da orla e da Barra da Tijuca.",
    image:
      "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "gramado",
    name: "Gramado & Canela",
    region: "Serra Gaúcha",
    badge: "Charme & Conforto",
    highlight: "Hotéis boutique e resorts completos para casais e famílias.",
    image:
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "sao-paulo",
    name: "São Paulo",
    region: "Jardins, Faria Lima & Paulista",
    badge: "Executivo & Luxo",
    highlight: "Localização estratégica para viagens corporativas e lazer.",
    image:
      "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "maceio",
    name: "Maceió & Maragogi",
    region: "Litoral de Alagoas",
    badge: "Resorts & Praias",
    highlight: "Resorts pé na areia com tarifas exclusivas de clube.",
    image:
      "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "buzios",
    name: "Búzios & Angra",
    region: "Costa Verde & Região dos Lagos",
    badge: "Exclusivo & Boutique",
    highlight: "Pousadas de alto padrão e resorts à beira-mar.",
    image:
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "florianopolis",
    name: "Florianópolis",
    region: "Jurerê & Norte da Ilha",
    badge: "4 e 5 Estrelas",
    highlight: "Hospedagens selecionadas perto das melhores praias da ilha.",
    image:
      "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=900&q=80",
  },
];

const FAQ_ITEMS = [
  {
    q: "Como funciona o orçamento pelo WhatsApp?",
    a: "Você informa destino (ou o nome do hotel desejado), datas de check-in e check-out, quantidade de hóspedes e preferência de estrelas. Nosso concierge prepara as melhores opções 4 e 5 estrelas com tarifas de membro direto no seu WhatsApp.",
  },
  {
    q: "Posso pedir orçamento de um hotel específico ou mandar um print?",
    a: "Sim! Você pode digitar o nome do hotel, mandar um áudio contando o que precisa ou até enviar um print de uma cotação que viu em outro site para compararmos com a nossa tarifa fechada.",
  },
  {
    q: "Quais são as formas de pagamento?",
    a: "Assim que você escolher a acomodação, enviamos um link de pagamento seguro pelo Mercado Pago para você pagar via Pix ou Cartão de Crédito em até 12x. Nunca pedimos número de cartão ou senha na conversa.",
  },
  {
    q: "Em quanto tempo recebo o voucher da minha reserva?",
    a: "Após a confirmação do pagamento e do hotel, seu voucher oficial é encaminhado pelo WhatsApp e por e-mail em um prazo de até 30 minutos.",
  },
  {
    q: "Como funciona a política de cancelamento?",
    a: "Em cada orçamento informamos claramente se a tarifa possui cancelamento gratuito (e até qual data) ou se é tarifa promocional não reembolsável. Você também pode consultar as regras completas na página de Política de Cancelamento.",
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
      setWaNotice("Configure o número de WhatsApp em /privado → Botão WhatsApp para ativar o redirecionamento.");
      setTimeout(() => setWaNotice(null), 5000);
      return;
    }

    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const destLabel = destination.trim() || "Ainda estou decidindo o destino";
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
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#182026]">
      {/* Barra superior institucional */}
      <div className="bg-[#182026] text-[#F3EDE2] text-[11px] sm:text-xs py-2 px-4 text-center">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <span>Clube de Hospedagens 4 e 5 Estrelas • Orçamento personalizado direto no WhatsApp</span>
        </span>
      </div>

      {/* Cabeçalho */}
      <header className="sticky top-0 z-30 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#E5DEC9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Hóspede Club"
              className="w-9 h-9 rounded-full border border-[#B8863B]/40 shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-editorial text-lg sm:text-xl tracking-wide text-[#182026] leading-none truncate">
                HÓSPEDE CLUB
              </span>
              <span className="block text-[9px] uppercase tracking-[0.22em] text-[#7A541C] font-semibold mt-0.5 truncate">
                Hospedagens com Desconto
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#5C646B]">
            <a href="#como-funciona" className="hover:text-[#182026] transition-colors">
              Como Funciona
            </a>
            <a href="#destinos" className="hover:text-[#182026] transition-colors">
              Destinos
            </a>
            <a href="#vantagens" className="hover:text-[#182026] transition-colors">
              Diferenciais
            </a>
            <a href="#duvidas" className="hover:text-[#182026] transition-colors">
              Dúvidas
            </a>
          </nav>

          <button
            type="button"
            onClick={() => handleDirectWhatsApp("landing_header_cta")}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Orçamento no WhatsApp</span>
            <span className="sm:hidden">Orçamento</span>
          </button>
        </div>
      </header>

      {/* Hero + Formulário de Orçamento */}
      <section className="relative overflow-hidden border-b border-[#E5DEC9]">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1600&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#FAF7F2]/85 via-[#FAF7F2]/92 to-[#FAF7F2] pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Copy principal */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E5DEC9] text-[11px] font-semibold text-[#7A541C] shadow-2xs">
              <Star className="w-3.5 h-3.5 fill-[#B8863B] text-[#B8863B]" />
              <span>Curadoria exclusiva em hotéis 4 e 5 estrelas</span>
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[54px] text-[#182026] leading-[1.08]">
              A arte de se hospedar no{" "}
              <span className="italic text-[#9A6D28]">extraordinário</span> — direto pelo WhatsApp.
            </h1>

            <p className="text-sm sm:text-base text-[#4B535A] leading-relaxed max-w-xl">
              No <strong>Hóspede Club</strong>, você recebe orçamentos sob medida nos melhores hotéis e resorts 4 e 5 estrelas com tarifas negociadas de clube, pagamento seguro via <strong>Pix ou Cartão em até 12x</strong> e <strong>voucher oficial em até 30 minutos</strong> após a confirmação do hotel.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleDirectWhatsApp("landing_hero_primary_cta")}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-[#182026] hover:bg-[#0F5257] text-white text-sm font-semibold shadow-md transition-colors cursor-pointer"
              >
                <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
                <span>Falar com Concierge agora</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#como-funciona"
                className="inline-flex items-center gap-1.5 px-4 py-3.5 rounded-2xl bg-white hover:bg-[#F3EDE2] border border-[#E2D9C8] text-xs sm:text-sm font-semibold text-[#182026] transition-colors"
              >
                Ver como funciona
              </a>
            </div>

            {/* Selos rápidos */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 text-xs text-[#4B535A]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0F5257] shrink-0" />
                <span>Atendimento ágil no WhatsApp</span>
              </div>
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#0F5257] shrink-0" />
                <span>Pix ou Cartão até 12x</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0F5257] shrink-0" />
                <span>Voucher em até 30 min</span>
              </div>
            </div>
          </div>

          {/* Card de Solicitação de Orçamento */}
          <div className="lg:col-span-6">
            <div className="bg-white border border-[#E5DEC9] rounded-3xl p-5 sm:p-7 shadow-[0_20px_50px_rgba(24,32,38,0.08)]">
              <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-[#F0EAE1]">
                <div>
                  <span className="block text-[10px] uppercase tracking-[0.2em] text-[#7A541C] font-semibold">
                    Orçamento Personalizado
                  </span>
                  <h2 className="font-editorial text-2xl sm:text-3xl text-[#182026] mt-0.5">
                    Monte sua cotação em segundos
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#25D366]/15 text-[#1CA64E] flex items-center justify-center shrink-0">
                  <WhatsAppIcon className="w-5 h-5" />
                </div>
              </div>

              <form onSubmit={handleQuoteSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="quote-destination"
                    className="block text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                  >
                    Destino ou Hotel desejado
                  </label>
                  <div className="flex items-center gap-2 bg-[#FAF7F2] px-3.5 py-2.5 rounded-xl border border-[#E2D9C8] focus-within:border-[#B8863B] focus-within:bg-white transition">
                    <MapPin className="w-4 h-4 text-[#B8863B] shrink-0" />
                    <input
                      id="quote-destination"
                      type="text"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="Ex: Rio de Janeiro, Gramado ou Hilton Barra..."
                      className="w-full bg-transparent text-sm text-[#182026] placeholder:text-[#5C646B] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0 overflow-hidden">
                    <label
                      htmlFor="quote-checkin"
                      className="flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#B8863B]" />
                      <span>Check-in (Entrada)</span>
                    </label>
                    <input
                      id="quote-checkin"
                      type="date"
                      value={checkIn}
                      min={today}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckIn(next);
                        if (next && checkOut <= next) {
                          setCheckOut(addDaysIso(next, 1));
                        }
                      }}
                      className="w-full min-w-0 max-w-full bg-[#FAF7F2] text-[#182026] text-xs sm:text-sm px-3 py-2.5 rounded-xl border border-[#E2D9C8] focus:outline-none focus:border-[#B8863B] font-medium"
                    />
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <label
                      htmlFor="quote-checkout"
                      className="flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#B8863B]" />
                      <span>Check-out (Saída)</span>
                    </label>
                    <input
                      id="quote-checkout"
                      type="date"
                      value={checkOut}
                      min={addDaysIso(checkIn || today, 1)}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="w-full min-w-0 max-w-full bg-[#FAF7F2] text-[#182026] text-xs sm:text-sm px-3 py-2.5 rounded-xl border border-[#E2D9C8] focus:outline-none focus:border-[#B8863B] font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="quote-adults"
                      className="block text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                    >
                      Adultos
                    </label>
                    <div className="flex items-center gap-1.5 bg-[#FAF7F2] px-3 py-2.5 rounded-xl border border-[#E2D9C8]">
                      <Users className="w-3.5 h-3.5 text-[#B8863B] shrink-0" />
                      <select
                        id="quote-adults"
                        value={adults}
                        onChange={(e) => setAdults(Number(e.target.value))}
                        className="w-full bg-transparent text-xs sm:text-sm font-medium text-[#182026] focus:outline-none cursor-pointer"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? "Adulto" : "Adultos"}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="quote-children"
                      className="block text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                    >
                      Crianças
                    </label>
                    <select
                      id="quote-children"
                      value={children}
                      onChange={(e) => setChildren(Number(e.target.value))}
                      className="w-full bg-[#FAF7F2] text-xs sm:text-sm font-medium text-[#182026] px-3 py-2.5 rounded-xl border border-[#E2D9C8] focus:outline-none focus:border-[#B8863B] cursor-pointer"
                    >
                      {[0, 1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? "Nenhuma" : `${n} ${n === 1 ? "Criança" : "Crianças"}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <label
                      htmlFor="quote-stars"
                      className="block text-[10px] uppercase tracking-[0.18em] text-[#7A541C] font-semibold mb-1.5"
                    >
                      Categoria
                    </label>
                    <select
                      id="quote-stars"
                      value={stars}
                      onChange={(e) => setStars(e.target.value as typeof stars)}
                      className="w-full bg-[#FAF7F2] text-xs sm:text-sm font-medium text-[#182026] px-3 py-2.5 rounded-xl border border-[#E2D9C8] focus:outline-none focus:border-[#B8863B] cursor-pointer"
                    >
                      <option value="4 ou 5 estrelas">4 ou 5 estrelas</option>
                      <option value="5 estrelas">Somente 5 estrelas</option>
                      <option value="4 estrelas">Somente 4 estrelas</option>
                    </select>
                  </div>
                </div>

                {waNotice && (
                  <div className="text-xs bg-amber-50 text-amber-900 border border-amber-200 rounded-xl px-3.5 py-2.5">
                    {waNotice}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#B8863B] hover:bg-[#9A6D28] text-white text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <WhatsAppIcon className="w-5 h-5" />
                  <span>Solicitar Orçamento no WhatsApp</span>
                </button>

                <p className="text-[11px] text-center text-[#5C646B]">
                  Você também pode enviar <strong>áudio</strong> ou um <strong>print do hotel</strong> direto no WhatsApp.
                </p>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Como Funciona */}
      <section id="como-funciona" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <span className="text-[11px] uppercase tracking-[0.22em] text-[#7A541C] font-semibold">
            Simples, Rápido e Seguro
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#182026] mt-2">
            Como funciona sua reserva no Hóspede Club
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {[
            {
              step: "01",
              title: "Conte o que você procura",
              desc: "Envie destino ou hotel, datas e quantidade de hóspedes pelo WhatsApp — aceita texto, áudio ou até um print.",
              icon: Headphones,
            },
            {
              step: "02",
              title: "Receba opções 4 e 5 estrelas",
              desc: "Montamos um orçamento objetivo com as acomodações mais vantajosas, regime de alimentação e regras de cancelamento.",
              icon: Star,
            },
            {
              step: "03",
              title: "Pague com segurança e receba o voucher",
              desc: "Pague pelo link oficial do Mercado Pago (Pix ou Cartão até 12x) e receba seu voucher no WhatsApp e e-mail em até 30 minutos após confirmação.",
              icon: ShieldCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-white border border-[#E5DEC9] rounded-2xl p-6 shadow-2xs flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#FAF7F2] border border-[#E5DEC9] text-[#7A541C] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-editorial text-2xl text-[#B8863B]/70">{item.step}</span>
                </div>
                <h3 className="font-editorial text-2xl text-[#182026]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#5C646B] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Destinos em Destaque */}
      <section id="destinos" className="bg-white border-y border-[#E5DEC9] py-14 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#7A541C] font-semibold">
                Curadoria Nacional &amp; Internacional
              </span>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#182026] mt-1.5">
                Destinos mais procurados pelos membros
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleDirectWhatsApp("landing_destinations_all")}
              className="self-start sm:self-auto inline-flex items-center gap-2 text-xs font-semibold text-[#0F5257] hover:underline cursor-pointer"
            >
              <span>Cotar outro destino no Brasil ou exterior</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {FEATURED_DESTINATIONS.map((dest) => (
              <div
                key={dest.id}
                className="group bg-[#FAF7F2] border border-[#E5DEC9] rounded-2xl overflow-hidden shadow-2xs hover:shadow-md transition-shadow flex flex-col"
              >
                <div className="relative h-48 overflow-hidden bg-[#EAE3D5]">
                  <img
                    src={dest.image}
                    alt={dest.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#182026]/80 backdrop-blur-xs text-[10px] font-semibold text-[#F3EDE2]">
                    {dest.badge}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A541C]">
                      {dest.region}
                    </p>
                    <h3 className="font-editorial text-2xl text-[#182026] mt-0.5">{dest.name}</h3>
                    <p className="text-xs text-[#5C646B] mt-1.5 leading-relaxed">{dest.highlight}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDestinationClick(dest.name)}
                    className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#182026] hover:text-white border border-[#E2D9C8] text-xs font-semibold text-[#182026] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                    <span>Cotar {dest.name}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Diferenciais */}
      <section id="vantagens" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="bg-[#182026] text-[#FAF7F2] rounded-3xl p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#D4AF37] font-semibold">
              Experiência Concierge
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl text-white leading-tight">
              Atendimento inteligente por texto, áudio ou print do hotel
            </h2>
            <p className="text-sm text-[#D5CFC2] leading-relaxed">
              Sem perder horas comparando dezenas de abas. Envie exatamente o que você precisa no WhatsApp — nosso atendimento entende sua mensagem de voz ou foto de outro orçamento e retorna com opções 4 e 5 estrelas selecionadas para o seu perfil.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-[#F3EDE2]">
              <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                <Mic className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Pode mandar áudio explicando sua viagem</span>
              </div>
              <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                <ImageIcon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Pode mandar print de hotel para cotarmos</span>
              </div>
              <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Link oficial Mercado Pago (Pix ou até 12x)</span>
              </div>
              <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Voucher enviado em até 30 min após confirmação</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white/5 border border-white/10 rounded-2xl p-6 space-y-4">
            <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] font-semibold">
              Pronto para viajar melhor?
            </p>
            <p className="font-editorial text-2xl text-white">
              Peça seu orçamento gratuito agora mesmo pelo WhatsApp.
            </p>
            <button
              type="button"
              onClick={() => handleDirectWhatsApp("landing_concierge_cta")}
              className="w-full py-3.5 px-5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <WhatsAppIcon className="w-5 h-5" />
              <span>Iniciar Atendimento no WhatsApp</span>
            </button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="duvidas" className="max-w-4xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24 w-full">
        <div className="text-center mb-8 sm:mb-10">
          <span className="text-[11px] uppercase tracking-[0.22em] text-[#7A541C] font-semibold">
            Transparência Total
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl text-[#182026] mt-1.5">
            Perguntas frequentes
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="bg-white border border-[#E5DEC9] rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[#182026]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#7A541C] shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#5C646B] leading-relaxed border-t border-[#F3EDE2] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Rodapé */}
      <footer className="mt-auto bg-[#182026] text-[#D5CFC2] border-t border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Hóspede Club" className="w-7 h-7 rounded-full" />
            <div>
              <p className="font-semibold text-white">Hóspede Club</p>
              <p className="text-[11px] text-[#A8A295]">
                Curadoria de hotéis 4 e 5 estrelas com atendimento via WhatsApp.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/termos" className="hover:text-white transition-colors">
              Termos de Uso
            </Link>
            <Link href="/privacidade" className="hover:text-white transition-colors">
              Privacidade
            </Link>
            <Link href="/cancelamento" className="hover:text-white transition-colors">
              Cancelamento
            </Link>
          </div>
        </div>
      </footer>

      {/* Pop-ups gerenciadas pelo /privado */}
      {sitePopupData?.mode === "custom_html" && (
        <SitePopupModal
          isOpen={isCustomPopupOpen}
          title={sitePopupData.title}
          htmlContent={sitePopupData.htmlContent}
          autoCloseSeconds={sitePopupData.autoCloseSeconds}
          onClose={dismissPopup}
        />
      )}
      {sitePopupData?.mode === "black_friday" && (
        <BlackFridayModal
          isOpen={isBlackFridayModalOpen}
          onClose={dismissPopup}
          onSelectDestination={(cityId) => {
            dismissPopup();
            handleDestinationClick(cityId);
          }}
        />
      )}
    </div>
  );
}

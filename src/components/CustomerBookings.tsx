"use client";

import { useEffect, useState } from "react";

type CustomerBooking = {
  id: string;
  reference?: string;
  status: string;
  hotelName: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  amount: number;
  canDownload: boolean;
};

const statuses: Record<string, string> = {
  confirmed: "Confirmada", cancelled: "Cancelada", paying: "Pagamento em processamento",
  pending: "Aguardando pagamento", confirming: "Confirmando hospedagem",
  review: "Em verificação", rejected: "Pagamento não concluído",
};

function date(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("/") : value;
}

export function CustomerBookings() {
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState("");
  const [cancelling, setCancelling] = useState("");
  const [cancelPreview, setCancelPreview] = useState<Record<string, { amount?: number; currency?: string }>>({});
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`/api/bookings/history?page=${page}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Falha ao carregar as reservas.");
        setBookings(data.bookings);
        setHasMore(data.hasMore);
      })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, revision]);

  async function refresh(booking: CustomerBooking) {
    setRefreshing(booking.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/hotelbeds/bookings/${encodeURIComponent(booking.reference!)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("Não foi possível atualizar o status agora. Tente mais tarde.");
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha ao atualizar reserva.");
    } finally {
      setRefreshing("");
    }
  }

  async function simulateCancellation(booking: CustomerBooking) {
    if (!booking.reference) return;
    setCancelling(booking.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/hotelbeds/bookings/${encodeURIComponent(booking.reference)}?cancellationFlag=SIMULATION`,
        { method: "DELETE", cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Não foi possível simular o cancelamento desta reserva.");
      }
      setCancelPreview((prev) => ({
        ...prev,
        [booking.id]: {
          amount: typeof data.cancellationAmount === "number" ? data.cancellationAmount : Number(data.cancellationAmount ?? 0),
          currency: data.booking?.currency || "",
        },
      }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha ao simular cancelamento.");
    } finally {
      setCancelling("");
    }
  }

  async function confirmCancellation(booking: CustomerBooking) {
    if (!booking.reference) return;
    setCancelling(booking.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/hotelbeds/bookings/${encodeURIComponent(booking.reference)}?cancellationFlag=CANCELLATION`,
        { method: "DELETE", cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Não foi possível cancelar a reserva.");
      }
      setCancelPreview((prev) => {
        const next = { ...prev };
        delete next[booking.id];
        return next;
      });
      setNotice(`Reserva ${booking.reference} cancelada com sucesso.`);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha ao cancelar a reserva.");
    } finally {
      setCancelling("");
    }
  }

  return <section aria-labelledby="customer-bookings-title" className="my-5 border-y border-[#DFD5C5] py-5">
    <h4 id="customer-bookings-title" className="font-editorial text-2xl">Minhas reservas</h4>
    {loading && <p role="status" className="my-3 text-sm">Carregando suas reservas...</p>}
    {notice && <p role="status" className="my-3 rounded-lg bg-[#0F5257]/10 p-3 text-sm text-[#0F5257]">{notice}</p>}
    {error && <div role="alert" className="my-3 text-sm text-[#A33224]">
      <p>{error}</p>
      <button type="button" onClick={() => setRevision((value) => value + 1)} className="mt-2 underline">Tentar novamente</button>
    </div>}
    {!loading && !error && !bookings.length && <p className="my-3 text-sm text-[#5C646B]">Você ainda não tem reservas nesta conta.</p>}
    {!loading && bookings.map((booking) => <article key={booking.id} className="mt-3 rounded-xl border border-[#E2D9C8] p-4 text-sm">
      <span className={`font-semibold ${booking.status === "cancelled" ? "text-[#A33224]" : "text-[#0F5257]"}`}>
        {statuses[booking.status] || "Status em verificação"}
      </span>
      <h5 className="mt-2 font-semibold">{booking.hotelName}</h5>
      <p>{booking.roomName}</p>
      <p className="mt-1">{date(booking.checkIn)} a {date(booking.checkOut)}</p>
      <p>{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(booking.amount)}</p>
      {booking.reference && <p className="mt-1">Referência da hospedagem {booking.reference}</p>}
      <p className="mt-1 break-all text-xs text-[#5C646B]">Pedido {booking.id}</p>
      {cancelPreview[booking.id] && (
        <div className="mt-3 rounded-lg border border-[#B83B2B]/30 bg-[#B83B2B]/5 p-3 text-xs text-[#182026]">
          <p className="font-semibold text-[#A33224]">Confirmação de cancelamento</p>
          <p className="mt-1">
            {cancelPreview[booking.id].amount && cancelPreview[booking.id].amount! > 0
              ? `Multa informada pelo fornecedor: ${cancelPreview[booking.id].amount} ${cancelPreview[booking.id].currency || ""}`.trim()
              : "Cancelamento sem multa informada pelo fornecedor (valor 0)."}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" disabled={!!cancelling} onClick={() => confirmCancellation(booking)}
              className="rounded-lg bg-[#A33224] px-3 py-1.5 font-semibold text-white disabled:opacity-50">
              {cancelling === booking.id ? "Cancelando..." : "Confirmar cancelamento definitivo"}
            </button>
            <button type="button" disabled={!!cancelling} onClick={() => setCancelPreview((prev) => {
              const next = { ...prev }; delete next[booking.id]; return next;
            })} className="rounded-lg border border-[#E2D9C8] bg-white px-3 py-1.5">
              Manter reserva
            </button>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        {booking.canDownload && <a className="rounded-lg bg-[#B8863B] px-3 py-2 text-white"
          href={`/api/bookings/voucher?orderId=${encodeURIComponent(booking.id)}`}>Baixar voucher PDF</a>}
        {booking.reference && <button type="button" disabled={!!refreshing}
          className="rounded-lg border border-[#E2D9C8] px-3 py-2 disabled:opacity-50" onClick={() => refresh(booking)}>
          {refreshing === booking.id ? "Atualizando..." : "Atualizar status"}
        </button>}
        {booking.reference && booking.status === "confirmed" && !cancelPreview[booking.id] && (
          <button type="button" disabled={!!cancelling}
            className="rounded-lg border border-[#B83B2B]/40 px-3 py-2 text-[#A33224] hover:bg-[#B83B2B]/5 disabled:opacity-50"
            onClick={() => simulateCancellation(booking)}>
            {cancelling === booking.id ? "Simulando..." : "Cancelar reserva"}
          </button>
        )}
        <a href={`mailto:contato@hospedeclub.com.br?subject=${encodeURIComponent(`Reserva ${booking.reference || booking.id}`)}`} className="self-center underline">Atendimento</a>
      </div>
    </article>)}
    {!loading && (page > 1 || hasMore) && <div className="mt-4 flex items-center justify-between text-sm">
      <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="disabled:opacity-40">Anterior</button>
      <span>Página {page}</span>
      <button type="button" disabled={!hasMore} onClick={() => setPage((value) => value + 1)} className="disabled:opacity-40">Próxima</button>
    </div>}
  </section>;
}

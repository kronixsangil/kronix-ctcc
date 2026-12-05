"use client";
import { useEffect, useState, type FormEvent } from "react";
import { money } from "../money";
const names: Record<string, string> = {
  connection: "Conexión comercial",
  monthly: "Mensual transportador",
  business: "Mensual empresarial",
  featured: "Destacado 7 días",
  due: "Pendiente de pago",
  review: "Por validar",
  paid: "Validado",
  rejected: "Rechazado",
  void: "Anulado",
  open: "Publicada",
  paused: "Pausada",
  assigned: "Asignada",
  closed: "Cerrada",
  cancelled: "Cancelada",
  expired: "Vencida",
};
async function request(path = "", body?: object) {
  const r = await fetch("/api/ctcc/admin/carga-kronix/market" + path, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || "No pudimos completar la operación.");
  return d;
}
export default function MarketAdmin() {
  const [data, setData] = useState<any>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [image, setImage] = useState(""),
    [filter, setFilter] = useState("review"),
    [loadFilter, setLoadFilter] = useState("all"),
    [selected, setSelected] = useState<any>();
  async function refresh() {
    setData(await request());
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await refresh();
      window.dispatchEvent(new Event("kronix:carga-refresh"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!image) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImage("");
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [image]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      await request("/settings", {
        enabled: f.get("enabled") === "on",
        servicePrice: f.get("service"),
        monthlyPrice: f.get("monthly"),
        businessPrice: f.get("business"),
        featuredPrice: f.get("featured"),
        key: f.get("key"),
        beneficiary: f.get("beneficiary"),
      });
      setNotice(
        "Configuración guardada. Los precios anteriores de pagos ya creados se conservan.",
      );
    });
  }
  async function review(i: any, action: string) {
    const note =
      action === "approve"
        ? ""
        : window.prompt(
            action === "void"
              ? "Motivo para anular el cobro pendiente"
              : "Motivo del rechazo del comprobante",
          );
    if (note === null) return;
    if (
      action === "approve" &&
      !window.confirm(
        "¿Validaste el ingreso del dinero? Esta acción activa el plan o destacado una sola vez.",
      )
    )
      return;
    await run(async () => {
      await request("/invoices/" + i.id + "/review", {
        action,
        note,
        proofId: i.proof_id,
      });
      setNotice("Pago actualizado.");
    });
  }
  return (
    <main>
      <header>
        <p>Carga KroniX</p>
        <h1>Mercado, planes y pagos</h1>
        <p>Publicaciones de carga, conexiones, mensuales y destacados.</p>
      </header>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <>
          <details>
            <summary>Pruebas gratis · 45 días ({(data.trials??[]).filter((a:any)=>a.active).length} activas)</summary>
            <p>Empiezan con la primera aprobación. No se reinician al volver a aprobar. Las conexiones aceptadas durante la prueba no generan cobro; los destacados son opcionales y se pagan aparte. Los mensuales pagados conservan su vigencia.</p>
            <table><thead><tr><th>Transportador</th><th>Inicio</th><th>Finalización</th><th>Estado</th></tr></thead><tbody>{(data.trials??[]).map((a:any)=><tr key={a.id}><td>{a.name}</td><td>{new Date(a.trial_started_at).toLocaleDateString('es-CO')}</td><td>{new Date(a.trial_until).toLocaleDateString('es-CO')}</td><td>{a.active?`${a.days_left} días restantes`:'Finalizada'}</td></tr>)}</tbody></table>
          </details>
          <form onSubmit={(e) => void save(e)}>
            <h2>Modalidades comerciales</h2>
            <p>
              Publicar y buscar siempre gratis. El mensual se activa al validar
              el pago, dura 30 días y no se renueva automáticamente. Empresarial
              cubre las conexiones de las cargas de esa cuenta sin doble cobro.
            </p>
            <label>
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={data.settings.enabled}
              />{" "}
              Activar cobros comerciales · desactivado: conexiones gratuitas
            </label>
            {[
              ["service", "Pago por servicio", "service_price"],
              ["monthly", "Mensual transportador · 30 días", "monthly_price"],
              ["business", "Mensual empresarial · 30 días", "business_price"],
              ["featured", "Destacar · 7 días", "featured_price"],
            ].map(([key, label, col]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min="1"
                  step="1"
                  name={key}
                  defaultValue={data.settings[col]}
                  required
                />
              </label>
            ))}
            <label>
              Llave Bre-B
              <input
                name="key"
                maxLength={80}
                defaultValue={data.settings.breb_key}
              />
            </label>
            <label>
              Titular
              <input
                name="beneficiary"
                maxLength={120}
                defaultValue={data.settings.beneficiary}
              />
            </label>
            <button disabled={busy}>Guardar condiciones</button>
          </form>
          <section>
            <h2>Pagos y comprobantes</h2>
            <select
              aria-label="Filtrar pagos"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {["review", "due", "paid", "rejected", "void", "all"].map((s) => (
                <option key={s} value={s}>
                  {names[s] ?? "Todos"}
                </option>
              ))}
            </select>
            {data.invoices
              .filter((i: any) => filter === "all" || i.status === filter)
              .map((i: any) => (
                <article key={i.id}>
                  <div>
                    <strong>
                      {i.account_name} · {names[i.kind]}
                    </strong>
                    <p>
                      {money(i.amount)} · {names[i.status]} ·{" "}
                      {new Date(i.created_at).toLocaleString("es-CO")}
                    </p>
                    {i.review_note && <p>{i.review_note}</p>}
                    {i.shipment_id && (
                      <a href={"/carga/solicitudes?shipment=" + i.shipment_id}>
                        Ver servicio
                      </a>
                    )}
                  </div>
                  <div className="carga-actions">
                    {i.proof_id && (
                      <button onClick={() => setImage(i.proof_id)}>
                        Ver comprobante
                      </button>
                    )}
                    {i.status === "review" && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => void review(i, "approve")}
                        >
                          Validar pago
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => void review(i, "reject")}
                        >
                          Rechazar imagen
                        </button>
                      </>
                    )}
                    {!["paid", "void"].includes(i.status) && (
                      <button
                        disabled={busy}
                        onClick={() => void review(i, "void")}
                      >
                        Anular cobro con motivo
                      </button>
                    )}
                  </div>
                </article>
              ))}
            {!data.invoices.some(
              (i: any) => filter === "all" || i.status === filter,
            ) && <p>No hay pagos en este estado.</p>}
          </section>
          <section>
            <h2>Cargas publicadas</h2>
            <select
              aria-label="Filtrar cargas"
              value={loadFilter}
              onChange={(e) => setLoadFilter(e.target.value)}
            >
              {[
                "all",
                "open",
                "paused",
                "assigned",
                "closed",
                "cancelled",
                "expired",
              ].map((s) => (
                <option key={s} value={s}>
                  {names[s] ?? "Todas"}
                </option>
              ))}
            </select>
            {data.loads
              .filter(
                (l: any) => loadFilter === "all" || l.status === loadFilter,
              )
              .map((l: any) => (
                <article key={l.id}>
                  <div>
                    <strong>{l.stops.join(" → ")}</strong>
                    <p>
                      {l.owner_name} · {l.cargo} · {names[l.status]}
                    </p>
                    <p>
                      {l.date_from} al {l.date_to} · {l.offers} ofertas
                    </p>
                    {l.shipment_id && (
                      <a href={"/carga/solicitudes?shipment=" + l.shipment_id}>
                        Ver servicio asignado
                      </a>
                    )}
                  </div>
                  <div className="carga-actions">
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(async () =>
                          setSelected(await request("/loads/" + l.id)),
                        )
                      }
                    >
                      Ver carga y ofertas
                    </button>
                    {["open", "paused"].includes(l.status) && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "¿Cerrar la convocatoria y vencer las ofertas pendientes?",
                            )
                          )
                            void run(async () => {
                              await request("/loads/" + l.id + "/manage", {
                                action: "close",
                              });
                            });
                        }}
                      >
                        Cerrar publicación
                      </button>
                    )}
                  </div>
                </article>
              ))}
          </section>
        </>
      )}
      <button disabled={busy} onClick={() => void run(refresh)}>
        Actualizar mercado y pagos
      </button>
      {selected && (
        <section>
          <h2>Detalle · {selected.cargo}</h2>
          <p>
            {selected.kg} kg · {selected.length_m} × {selected.width_m} ×{" "}
            {selected.height_m} m
          </p>
          <p>{selected.notes}</p>
          {selected.photos?.map((id: string) => (
            <button key={id} onClick={() => setImage(id)}>
              Ver foto de carga
            </button>
          ))}
          {selected.offers?.map((o: any) => (
            <article key={o.id}>
              <strong>
                {o.carrier_name} · {money(o.price)}
              </strong>
              <p>
                {o.pickup_date} · {o.status} · {o.message}
              </p>
            </article>
          ))}
          <h3>Historial de gestión</h3>
          {selected.audit?.map((a: any) => (
            <p key={a.id}>
              {new Date(a.created_at).toLocaleString("es-CO")} · {a.action} ·{" "}
              {a.detail}
            </p>
          ))}
          <button onClick={() => setSelected(undefined)}>Cerrar detalle</button>
        </section>
      )}
      {image && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Imagen de Carga"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0,0,0,.75)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
          onClick={() => setImage("")}
        >
          <div
            style={{ background: "white", padding: 16, borderRadius: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              aria-label="Cerrar imagen"
              onClick={() => setImage("")}
            >
              × Cerrar
            </button>
            <img
              alt="Foto o comprobante de Carga"
              src={"/api/ctcc/admin/carga-kronix/market/images/" + image}
              style={{
                maxWidth: "85vw",
                maxHeight: "80vh",
                objectFit: "contain",
              }}
            />
          </div>
        </div>
      )}
    </main>
  );
}

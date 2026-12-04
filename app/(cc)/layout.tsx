// app/(cc)/layout.tsx
"use client";

import Link from "next/link";
import { useCtccSession } from "../../lib/useCtccSession";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CtccCityProvider, useCtccCity } from "./components/CtccCityContext";

const TOP_NAV = [
  { href: "/dashboard", label: "Panel General" },
  { href: "/users", label: "Usuarios KroniX" },
  { href: "/credi-app", label: "Credi-App" },
];
const NAV_GROUPS = [
  { label: "Centros Comerciales", items: [{ href: "/centros-comerciales/punto-digital", label: "Punto Digital" }, { href: "/centros-comerciales/san-gil-plaza", label: "San Gil Plaza" }, { href: "/centros-comerciales/cc-el-puente", label: "CC El Puente" }] },
  { label: "Aliados", items: [{ href: "/establishments", label: "Establecimientos" }] },
  { label: "Servicios", items: [{ href: "/buyer", label: "Clientes" }, { href: "/orders", label: "Órdenes" }, { href: "/drivers", label: "Trabajadores" }, { href: "/services", label: "Servicios" }, { href: "/notifications", label: "Notificaciones" }] },
  { label: "Carga", items: [{ href: "/carga", label: "Rutas" }, { href: "/carga/corredores", label: "Ciudades de Carga" }, { href: "/carga/cuentas", label: "Cuentas y Vehículos" }, { href: "/carga/soporte", label: "Soporte" }, { href: "/carga/solicitudes", label: "Solicitudes y reservas" }, { href: "/carga/mercado", label: "Mercado, planes y pagos" }] },
  { label: "Ruta", items: [{ href: "/ruta-kronix/routes", label: "Ruta KroniX" }, { href: "/ruta-kronix/drivers", label: "Conductores Ruta" }, { href: "/ruta-kronix/payments", label: "Pagos Ruta" }, { href: "/ruta-kronix/operations", label: "Operación Ruta" }, { href: "/ruta-kronix/support", label: "Soporte" }, { href: "/ruta-kronix/notifications", label: "Notificaciones Ruta" }] },
  { label: "Admin", items: [{ href: "/cities", label: "Ciudades" }, { href: "/quality", label: "Calidad" }, { href: "/finance", label: "Finanzas" }, { href: "/legal", label: "Legal" }, { href: "/security", label: "Seguridad" }] },
];
const NAV = [...TOP_NAV, ...NAV_GROUPS.flatMap((group) => group.items)];

const API_BASE = process.env.NEXT_PUBLIC_API || "http://localhost:3004";

function isActive(pathname: string, href: string) {
  if (href === "/dashboard" || href === "/carga") return pathname === href;
  return pathname.startsWith(href);
}

function getCtccWrongRoleMessage(role?: string | null) {
  const r = String(role ?? "").toUpperCase();

  if (r === "BUYER") {
    return "Tu cuenta es de cliente. Debes ingresar desde la app Buyer.";
  }
  if (r === "DRIVER") {
    return "Tu cuenta es de conductor. Debes ingresar desde la app Driver.";
  }
  if (r === "STORE") {
    return "Tu cuenta pertenece a una tienda. Debes ingresar desde la app Store.";
  }
  return "Tu cuenta no tiene permisos para ingresar al CTCC. Usa la aplicación correspondiente a tu perfil.";
}

function PowerIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2v8" />
      <path d="M7.05 4.93A9 9 0 1 0 16.95 4.93" />
    </svg>
  );
}

function vapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function CtccPushControl({ enabled }: { enabled: boolean }) {
  const [status, setStatus] = useState<"idle" | "loading" | "active" | "blocked" | "unsupported">("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  async function subscribe(prompt = true) {
    // Run directly from the button gesture so browsers permit later audio.
    if (prompt && audioRef.current) {
      audioRef.current.src = "/sounds/ruta_update.wav";
      void audioRef.current.play().catch(() => undefined);
    }
    if (prompt && status === "active") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setStatus("unsupported");
      return;
    }
    try {
      setStatus("loading");
      const permission = Notification.permission === "default" && prompt
        ? await Notification.requestPermission()
        : Notification.permission;
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "idle");
        return;
      }
      const registration = await navigator.serviceWorker.register("/ctcc-push-sw.js");
      const keyResponse = await fetch("/api/ctcc/push/public-key", { credentials: "include", cache: "no-store" });
      const publicKey = String((await keyResponse.json().catch(() => ({})))?.publicKey ?? "");
      if (!keyResponse.ok || !publicKey) throw new Error("Web Push no está configurado en la API.");
      const current = await registration.pushManager.getSubscription();
      const subscription = current ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKey(publicKey),
      });
      const response = await fetch("/api/ctcc/push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app: "admin", subscription: subscription.toJSON(), userAgent: navigator.userAgent }),
      });
      if (!response.ok) throw new Error("No se pudo registrar este navegador.");
      setStatus("active");
    } catch (error) {
      console.error(error);
      setStatus("idle");
    }
  }

  useEffect(() => {
    if (!enabled) return;
    audioRef.current = new Audio("/sounds/ruta_update.wav");
    audioRef.current.preload = "auto";
    const stop = () => { audioRef.current?.pause(); if (audioRef.current) audioRef.current.currentTime = 0; };
    const message = (event: MessageEvent) => {
      if (event.data?.type === "KRONIX_PUSH_SOUND") {
        stop();
        const sound = String(event.data.sound ?? "default");
        if (sound === "silent") return;
        const file = ["ruta_attention.wav", "ruta_support.wav", "ruta_update.wav"].includes(sound) ? sound : "ruta_update.wav";
        if (audioRef.current) audioRef.current.src = `/sounds/${file}`;
        // The service worker selects one tab, avoiding simultaneous sounds.
        void audioRef.current?.play().catch(() => undefined);
      }
      if (event.data?.type === "KRONIX_PUSH_STOP") stop();
    };
    navigator.serviceWorker?.addEventListener("message", message);
    window.addEventListener("pointerdown", stop);
    if (!("Notification" in window)) { setStatus("unsupported"); return; }
    if (Notification.permission === "granted") void subscribe(false);
    else if (Notification.permission === "denied") setStatus("blocked");
    return () => {
      navigator.serviceWorker?.removeEventListener("message", message);
      window.removeEventListener("pointerdown", stop);
      stop();
    };
  }, [enabled]);

  const label = status === "active" ? "Avisos activos · probar sonido" : status === "loading" ? "Activando…" : status === "blocked" ? "Avisos bloqueados" : status === "unsupported" ? "Sin soporte Push" : "Activar avisos";
  return <button type="button" onClick={() => void subscribe(true)} disabled={status === "loading" || status === "unsupported"} title={status === "blocked" ? "Habilita las notificaciones en la configuración del navegador." : undefined} className={["rounded-2xl border px-3 py-2 text-xs font-semibold transition", status === "active" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : status === "blocked" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50", "disabled:cursor-default"].join(" ")}>{status === "active" ? "● " : "🔔 "}{label}</button>;
}


function CtccCitySelector() {
  const {
    mode,
    cities,
    citiesLoading,
    citySlug,
    cityLabel,
    citiesError,
    setGlobalMode,
    setCityBySlug,
    canUseGlobal,
    isLockedToCity,
  } = useCtccCity();

  const selectorDisabled = citiesLoading || isLockedToCity;
  const badgeText = mode === "GLOBAL" ? cityLabel : cityLabel;

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="hidden sm:block text-xs text-slate-500">Operación / Admin</div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          className={[
            "inline-flex items-center rounded-full px-3 py-2 text-xs font-semibold",
            mode === "GLOBAL"
              ? "bg-slate-900 text-white"
              : "border border-emerald-200 bg-emerald-50 text-emerald-800",
          ].join(" ")}
        >
          <span className="mr-2">📍</span>
          <span>{badgeText}</span>
        </div>

        <select
          value={mode === "GLOBAL" ? "__GLOBAL__" : citySlug}
          onChange={(e) => {
            const value = String(e.target.value || "");
            if (value === "__GLOBAL__") {
              setGlobalMode();
              return;
            }
            setCityBySlug(value);
          }}
          disabled={selectorDisabled}
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {canUseGlobal ? <option value="__GLOBAL__">Vista Global</option> : null}
          {cities.map((city) => (
            <option key={city.id} value={city.slug}>
              {city.name}, {city.department}
            </option>
          ))}
        </select>
      </div>

      {isLockedToCity ? (
        <div className="text-[11px] text-slate-500">
          Tu cuenta está restringida a una ciudad específica.
        </div>
      ) : citiesError ? (
        <div className="text-[11px] text-rose-600">{citiesError}</div>
      ) : citiesLoading ? (
        <div className="text-[11px] text-slate-500">Cargando ciudades...</div>
      ) : null}
    </div>
  );
}

function ControlCenterContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [loggingOut, setLoggingOut] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [accessAllowed, setAccessAllowed] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  const [sessionDeadline, setSessionDeadline] = useState(0);

  const [actorRole, setActorRole] = useState<string>("");
  const [actorCityId, setActorCityId] = useState<string>("");
  const [kronixPlusPendingCount, setKronixPlusPendingCount] = useState(0);
  const [passwordResetPendingCount, setPasswordResetPendingCount] = useState(0);
  const [workerOnboardingPendingCount, setWorkerOnboardingPendingCount] = useState(0);
  const [carpoolDriverPendingCount, setCarpoolDriverPendingCount] = useState(0);
  const [carpoolPaymentPendingCount, setCarpoolPaymentPendingCount] = useState(0);
  const [carpoolOperationsPendingCount, setCarpoolOperationsPendingCount] = useState(0);
  const [carpoolSupportPendingCount, setCarpoolSupportPendingCount] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => Object.fromEntries(NAV_GROUPS.map((group) => [group.label, group.items.some((item) => isActive(pathname, item.href))])));

  const sessionExpiredHandledRef = useRef(false);

  const activeLabel = useMemo(() => {
    const found = NAV.find((n) => isActive(pathname, n.href));
    return found?.label ?? "Control Center";
  }, [pathname]);

  const canUseGlobal =
    actorRole === "SUPERADMIN" ||
    ((actorRole === "ADMIN" || actorRole === "FINANCE") && !actorCityId);

  const cargaPage = pathname === '/carga' || pathname.startsWith('/carga/');
  const [cargaPending,setCargaPending]=useState({requests:0,payments:0,vehicles:0,support:0,access:0});
  const canUseCarga = actorRole === 'SUPERADMIN' || (actorRole === 'ADMIN' && !actorCityId);
  const globalOnlyPage = pathname.startsWith('/credi-app') || pathname.startsWith('/security') || pathname.startsWith('/users') || pathname.startsWith('/ruta-kronix');
  useEffect(() => {
    if (authChecked && accessAllowed && ((!canUseGlobal && globalOnlyPage) || (cargaPage && !canUseCarga))) router.replace('/dashboard');
  }, [authChecked, accessAllowed, canUseGlobal, globalOnlyPage, cargaPage, canUseCarga, router]);

  async function logout() {
    try {
      setLoggingOut(true);
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  async function forceLogoutWithMessage(message: string) {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}

    setAccessAllowed(false);
    setAccessDeniedMessage(message);
    setAuthChecked(true);
    router.replace("/login?denied=1");
  }

  function expireSession() {
    if (sessionExpiredHandledRef.current) return;
    sessionExpiredHandledRef.current = true;
    setAccessAllowed(false);
    setAuthChecked(false);
    // The expired credentials are already rejected by the API. Navigate now
    // even if the device is offline; the next login replaces the cookies.
    void fetch("/api/auth/logout", { method: "POST", signal: AbortSignal.timeout(2500) })
      .catch(() => undefined)
      .finally(() => window.location.replace("/login?expired=1"));
  }

  useCtccSession(accessAllowed, sessionDeadline, expireSession);

  useEffect(() => {
    window.addEventListener("ctcc:session-expired", expireSession);
    return () => window.removeEventListener("ctcc:session-expired", expireSession);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function verifyCtccAccess() {
      try {
        const res = await fetch("/api/ctcc/auth/me", {
  method: "GET",
  credentials: "include",
  cache: "no-store",
});

        if (!res.ok) {
          if (!cancelled) {
            if (res.status === 401) expireSession();
            else {
              setAccessDeniedMessage("No se pudo validar el acceso. Recarga la página para volver a intentar.");
              setAuthChecked(true);
            }
          }
          return;
        }

        const data = await res.json().catch(() => ({}));
        const role = String(data?.user?.role ?? "").toUpperCase();
        const cityId = String(data?.user?.cityId ?? "").trim();

        if (!["ADMIN", "FINANCE", "SUPERADMIN"].includes(role)) {
          const msg = getCtccWrongRoleMessage(role);
          if (!cancelled) {
            await forceLogoutWithMessage(msg);
          }
          return;
        }

        if (!cancelled && !sessionExpiredHandledRef.current) {
          setSessionDeadline(Number(res.headers.get("X-CTCC-Expires-At")));
          setActorRole(role);
          setActorCityId(cityId);
          setAccessAllowed(true);
          setAccessDeniedMessage(null);
          setAuthChecked(true);
        }
      } catch {
        if (!cancelled) {
          setAccessDeniedMessage("No se pudo validar el acceso. Recarga la página para volver a intentar.");
          setAccessAllowed(false);
          setAuthChecked(true);
        }
      }
    }

    verifyCtccAccess();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
  if (!accessAllowed) return;

  let cancelled = false;

  async function loadPendingCounters() {
    try {
      if (canUseGlobal) {
      const [driversRes, paymentsRes, operationsRes, supportRes] = await Promise.all([
        fetch("/api/ctcc/admin/carpool/drivers/pending-count", { credentials: "include", cache: "no-store" }),
        fetch("/api/ctcc/admin/carpool/payments/pending-count", { credentials: "include", cache: "no-store" }),
        fetch("/api/ctcc/admin/carpool/operations/pending-count", { credentials: "include", cache: "no-store" }),
        fetch("/api/ctcc/admin/carpool/support/pending-count", { credentials: "include", cache: "no-store" }),
      ]);
      if (!cancelled) {
        setCarpoolDriverPendingCount(driversRes.ok ? Number((await driversRes.json())?.count ?? 0) : 0);
        setCarpoolPaymentPendingCount(paymentsRes.ok ? Number((await paymentsRes.json())?.count ?? 0) : 0);
        setCarpoolOperationsPendingCount(operationsRes.ok ? Number((await operationsRes.json())?.count ?? 0) : 0);
        setCarpoolSupportPendingCount(supportRes.ok ? Number((await supportRes.json())?.count ?? 0) : 0);
      }
      }
    } catch {
      if (!cancelled) { setCarpoolDriverPendingCount(0); setCarpoolPaymentPendingCount(0); setCarpoolOperationsPendingCount(0); setCarpoolSupportPendingCount(0); }
    }
    try {
      const workersRes = await fetch("/api/ctcc/drivers/admin/onboarding/pending-count", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (workersRes.ok) {
        const workersData = await workersRes.json().catch(() => ({}));
        if (!cancelled) setWorkerOnboardingPendingCount(Number(workersData?.count ?? 0));
      } else if (!cancelled) {
        setWorkerOnboardingPendingCount(0);
      }
    } catch {
      if (!cancelled) setWorkerOnboardingPendingCount(0);
    }

    try {
      const plusRes = await fetch(
        "/api/ctcc/users/admin/kronix-plus/applications?status=PENDING",
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      try {
  const passRes = await fetch("/api/ctcc/users/admin/password-resets/summary", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (passRes.ok) {
    const passData = await passRes.json().catch(() => ({}));
    const count = Number(passData?.pending ?? passData?.summary?.pending ?? 0);

    if (!cancelled) {
      setPasswordResetPendingCount(count);
    }
  } else if (!cancelled) {
    setPasswordResetPendingCount(0);
  }
} catch {
  if (!cancelled) setPasswordResetPendingCount(0);
}

      if (plusRes.ok) {
        const plusData = await plusRes.json().catch(() => ({}));
        const count = Number(
          plusData?.summary?.pending ?? plusData?.items?.length ?? 0
        );

        if (!cancelled) {
          setKronixPlusPendingCount(count);
        }
      } else if (!cancelled) {
        setKronixPlusPendingCount(0);
      }
    } catch {
      if (!cancelled) setKronixPlusPendingCount(0);
    }
  }

  loadPendingCounters();
  const id = window.setInterval(loadPendingCounters, 60000);

  return () => {
    cancelled = true;
    window.clearInterval(id);
  };
}, [accessAllowed]);

useEffect(() => {
  function onKronixPlusPendingCount(event: Event) {
    const custom = event as CustomEvent<{ count?: number }>;
    setKronixPlusPendingCount(Number(custom?.detail?.count ?? 0));
  }

  window.addEventListener(
    "kronix:plus-pending-count",
    onKronixPlusPendingCount as EventListener
  );

  return () => {
    window.removeEventListener(
      "kronix:plus-pending-count",
      onKronixPlusPendingCount as EventListener
    );
  };
}, []);

useEffect(() => {
  function onCarpoolSupportCount(event: Event) {
    const custom = event as CustomEvent<{ count?: number }>;
    setCarpoolSupportPendingCount(Number(custom?.detail?.count ?? 0));
  }
  window.addEventListener("kronix:carpool-support-count", onCarpoolSupportCount as EventListener);
  return () => window.removeEventListener("kronix:carpool-support-count", onCarpoolSupportCount as EventListener);
}, []);

  useEffect(()=>{
    if(!accessAllowed||!canUseCarga){setCargaPending({requests:0,payments:0,vehicles:0,support:0,access:0});return;}
    let active=true,running=false;
    const refresh=async()=>{if(running||document.visibilityState!=='visible')return;running=true;try{const response=await fetch('/api/ctcc/admin/carga-kronix/operations/pending',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)return;const data=await response.json();if(active)setCargaPending(data);}catch{}finally{running=false;}};
    void refresh();const timer=setInterval(()=>void refresh(),30000),changed=()=>void refresh();window.addEventListener('kronix:carga-refresh',changed);document.addEventListener('visibilitychange',changed);
    navigator.serviceWorker?.addEventListener('message',changed);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('kronix:carga-refresh',changed);document.removeEventListener('visibilitychange',changed);navigator.serviceWorker?.removeEventListener('message',changed);};
  },[accessAllowed,canUseCarga]);
  function pendingForHref(href: string) {
    if(href==='/carga/cuentas')return cargaPending.vehicles+cargaPending.access;
    if(href==='/carga/soporte')return cargaPending.support;
    if(href==='/carga/solicitudes')return cargaPending.requests;
    if(href==='/carga/mercado')return cargaPending.payments;
    if (href === "/drivers") return workerOnboardingPendingCount;
    if (href === "/ruta-kronix/drivers") return carpoolDriverPendingCount;
    if (href === "/ruta-kronix/payments") return carpoolPaymentPendingCount;
    if (href === "/ruta-kronix/operations") return carpoolOperationsPendingCount;
    if (href === "/ruta-kronix/support") return carpoolSupportPendingCount;
    if (href === "/buyer") return kronixPlusPendingCount;
    if (href === "/security") return passwordResetPendingCount;
    return 0;
  }

  function NavItem({ item, nested = false }: { item: { href: string; label: string }; nested?: boolean }) {
    const active = isActive(pathname, item.href);
    const pending = pendingForHref(item.href);
    return <Link href={item.href} className={["flex items-center justify-between gap-2 rounded-xl py-2 text-sm transition", nested ? "pl-7 pr-3" : "px-3", active ? "bg-slate-800 text-white" : "text-slate-200 hover:bg-slate-900 hover:text-white"].join(" ")}><span>{item.label}</span>{pending > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">{pending}</span> : null}</Link>;
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
        <div className="rounded-3xl border border-slate-200 bg-white px-8 py-6 shadow-sm">
          <div className="text-lg font-semibold text-slate-900">Verificando acceso…</div>
          <div className="mt-2 text-sm text-slate-600">Estamos validando tu sesión y permisos.</div>
        </div>
      </div>
    );
  }

  if (!accessAllowed) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-2xl font-semibold text-slate-900">Acceso incorrecto</div>
          <div className="mt-3 text-sm leading-6 text-slate-600">
            {accessDeniedMessage ||
              "Tu cuenta no tiene permisos para ingresar al CTCC. Usa la aplicación correspondiente a tu perfil."}
          </div>

          <div className="mt-6 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
            Si eres cliente usa la app Buyer. Si eres conductor usa la app Driver. Si eres tienda usa la app Store.
          </div>

          <div className="mt-6">
            <button
              onClick={logout}
              disabled={loggingOut}
              className="rounded-2xl bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {loggingOut ? "Cerrando..." : "Cerrar sesión"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <CtccCityProvider
        canUseGlobal={canUseGlobal}
        lockedCityId={canUseGlobal ? null : actorCityId}
      >
        <div className="min-h-screen bg-slate-100 text-slate-900">
          <div className="flex">
            <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col md:border-r md:bg-slate-950 md:text-slate-100">
              <div className="border-b border-slate-800 px-5 py-5">
                <div className="text-2xl font-semibold">KroniX</div>
                <div className="mt-0.5 text-sm text-slate-300">Control Center</div>
              </div>

              <nav className="flex flex-col p-3">
                <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-slate-400">
                  Módulos
                </div>

                <ul className="space-y-1">
                  {TOP_NAV.filter(item => canUseGlobal || !["/users","/credi-app"].includes(item.href)).map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={[
                            "block rounded-xl px-3 py-2 text-sm transition",
                            active
                              ? "bg-slate-800 text-white"
                              : "text-slate-200 hover:bg-slate-900 hover:text-white",
                          ].join(" ")}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span>{item.label}</span>
                            {item.href === "/drivers" && workerOnboardingPendingCount > 0 ? (
                              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">
                                {workerOnboardingPendingCount}
                              </span>
                            ) : null}
                            {item.href === "/ruta-kronix/drivers" && carpoolDriverPendingCount > 0 ? (
                              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">{carpoolDriverPendingCount}</span>
                            ) : null}
                            {item.href === "/ruta-kronix/payments" && carpoolPaymentPendingCount > 0 ? (
                              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">{carpoolPaymentPendingCount}</span>
                            ) : null}
                            {item.href === "/ruta-kronix/operations" && carpoolOperationsPendingCount > 0 ? (
                              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">{carpoolOperationsPendingCount}</span>
                            ) : null}
                            {item.href === "/buyer" && kronixPlusPendingCount > 0 ? (
  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">
    {kronixPlusPendingCount}
  </span>
) : null}

{item.href === "/security" && passwordResetPendingCount > 0 ? (
  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">
    {passwordResetPendingCount}
  </span>
) : null}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-2 space-y-1">
                  {NAV_GROUPS.map(group => ({...group, items: group.items.filter(item => item.href.startsWith("/centros-comerciales/") ? ["ADMIN", "SUPERADMIN"].includes(actorRole) : item.href.startsWith("/carga") ? canUseCarga : canUseGlobal || (item.href !== "/security" && !item.href.startsWith("/ruta-kronix")))})).filter(group => group.items.length).map((group) => {
                    const groupPending = group.items.reduce((sum, item) => sum + pendingForHref(item.href), 0);
                    const groupActive = group.items.some((item) => isActive(pathname, item.href));
                    const open = openGroups[group.label] || groupActive;
                    return <div key={group.label}>
                      <button type="button" onClick={() => setOpenGroups((current) => ({ ...current, [group.label]: !open }))} className={["flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition", groupActive ? "bg-slate-900 text-white" : "text-slate-200 hover:bg-slate-900"].join(" ")}>
                        <span>{group.label}</span><span className="flex items-center gap-2">{groupPending > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-black text-white">{groupPending}</span> : null}<span className={open ? "rotate-180 transition" : "transition"}>⌄</span></span>
                      </button>
                      {open ? <div className="mt-1 space-y-1 border-l border-slate-700 pl-1">{group.items.map((item) => <NavItem key={item.href} item={item} nested />)}</div> : null}
                    </div>;
                  })}
                </div>

                <div className="mt-4 border-t border-slate-800 pt-4">
                  <button
                    onClick={logout}
                    disabled={loggingOut}
                    className="w-full rounded-xl bg-slate-200 py-2 text-sm font-medium text-slate-900 transition hover:bg-white disabled:opacity-60"
                  >
                    {loggingOut ? "Cerrando..." : "Cerrar sesión"}
                  </button>
                </div>
              </nav>
            </aside>

            <div className="flex-1">
              <header className="sticky top-0 z-10 border-b bg-white/80 backdrop-blur">
                <div className="mx-auto flex w-full flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="text-base text-slate-500">KroniX Control Center</div>
                    <div className="text-3xl font-semibold">{activeLabel}</div>
                  </div>

                  <div className="flex items-center gap-3">
                    <CtccPushControl enabled={accessAllowed} />
                    <CtccCitySelector />

                    <button
                      onClick={logout}
                      disabled={loggingOut}
                      title="Cerrar sesión"
                      aria-label="Cerrar sesión"
                      className="hidden h-12 w-12 items-center justify-center rounded-full border border-rose-200 bg-slate-950 text-rose-500 shadow-sm transition hover:scale-[1.02] hover:bg-slate-900 disabled:opacity-60 md:inline-flex"
                    >
                      <PowerIcon />
                    </button>

                    <button
                      onClick={logout}
                      disabled={loggingOut}
                      className="rounded-xl border bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-60 md:hidden"
                    >
                      {loggingOut ? "..." : "Salir"}
                    </button>
                  </div>
                </div>
              </header>

              <div className="mx-auto w-full">
                {((!canUseGlobal && globalOnlyPage) || (cargaPage && !canUseCarga)) ? <p>Acceso reservado al administrador global.</p> : children}
                <div className="h-10" />
              </div>
            </div>
          </div>
        </div>
      </CtccCityProvider>
    </>
  );
}

export default function ControlCenterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ControlCenterContent>{children}</ControlCenterContent>;
}

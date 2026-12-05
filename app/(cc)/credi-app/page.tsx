"use client";
import Operations from "./operations";
import { useCallback, useEffect, useState } from "react";

const tabs = {lenders:"Prestamistas",clients:"Deudores",loans:"Créditos",calls:"Llamados",rates:"Tasas"};
type Tab = keyof typeof tabs;
type Row = {id:string; name?:string; alias?:string; login?:string; enabled?:boolean; active?:boolean; kind?:string; amount?:string; count?:string; closed?:string; frequency?:string; maxbps?:number; validfrom?:string; validto?:string; source?:string};
const money = new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0});
const card="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const button="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
async function request(path="",body?:unknown){
 const res=await fetch("/api/ctcc/admin/credi-app"+path,{method:body?"POST":"GET",cache:"no-store",headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
 if(!res.ok){const err=await res.json().catch(()=>({}));throw new Error(err.message||"No se pudo consultar Credi-App ("+res.status+")");}
 return res.json();
}
export default function CrediApp(){
 const [data,setData]=useState<Partial<Record<Tab,Row[]>>>({}),[tab,setTab]=useState<Tab>("lenders"),[query,search]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const refresh=useCallback(async()=>{setBusy(true);setError("");try{setData(await request());}catch(e){setError(String(e));}finally{setBusy(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function save(path:string,body:unknown){setBusy(true);try{await request(path,body);await refresh();}catch(e){setError(String(e));}finally{setBusy(false);}}
 const [operations,setOperations]=useState<"subscription"|"support"|null>(null);
 const keys=Object.keys(tabs) as Tab[];
 const cols:Record<Tab,string[]>={lenders:["Nombre","Usuario","Alias","Acceso","Acción"],clients:["Nombre","Prestamista","Acceso"],loans:["Deudor","Prestamista","Modelo","Capital","Cuotas"],calls:["Deudor","Prestamista","Estado"],rates:["Frecuencia","Máximo por periodo","Desde","Hasta","Fuente"]};
 function cells(r:Row){switch(tab){
 case "lenders":return [r.name,r.login,r.alias,r.enabled?"Activo":"Pendiente o suspendido",<button key="access" className={button} disabled={busy} onClick={()=>save("/access/"+r.id,{enabled:!r.enabled})}>{r.enabled?"Suspender":"Activar"}</button>];
 case "clients":return [r.name,r.alias,r.active?"Activo":"Inactivo"];
 case "loans":return [r.name,r.alias,r.kind,money.format(Number(r.amount)),r.count];
 case "calls":return [r.name,r.alias,r.closed?"Atendido":"Pendiente"];
 case "rates":return [r.frequency,String(Number(r.maxbps)/100)+" %",r.validfrom?.slice(0,10),r.validto?.slice(0,10),r.source];}}
 const rows=(data[tab]||[]).filter(r=>[r.name,r.alias,r.login,r.kind,r.frequency].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 return <main className="space-y-4 p-4 text-slate-900"><header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-6 text-white"><h1 className="text-3xl font-bold">Credi-App</h1><button className="rounded-lg bg-white px-4 py-2 text-slate-900" disabled={busy} onClick={refresh}>Actualizar</button></header>
 <nav className="flex flex-wrap gap-2"><button className={button} aria-pressed={!operations} onClick={()=>setOperations(null)}>Cartera</button><button className={button} aria-pressed={operations==="subscription"} onClick={()=>setOperations("subscription")}>Planes y pagos</button><button className={button} aria-pressed={operations==="support"} onClick={()=>setOperations("support")}>Soporte</button></nav>
 {operations?<Operations key={operations} section={operations}/>:<>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{keys.map(k=><button key={k} aria-pressed={tab===k} className={card+" text-left "+(tab===k?"ring-2 ring-blue-600":"")} onClick={()=>{setTab(k);search("");}}><span>{tabs[k]}</span><strong className="block text-2xl">{data[k]?.length??"—"}</strong></button>)}</div>
 {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
 <section className={card}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{tabs[tab]}</h2><input aria-label="Buscar registros" placeholder="Buscar…" className="rounded-lg border p-2" value={query} onChange={e=>search(e.target.value)}/></div>
 <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{cols[tab].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t">{cells(r).map((v,i)=><td className="p-3" key={i}>{v??"—"}</td>)}</tr>)}</tbody></table></div>{!rows.length&&<p className="p-3">{busy?"Cargando…":error?"Consulta pendiente":"Sin registros"}</p>}</section>
 {tab==="rates"&&<form className={card+" flex flex-wrap items-end gap-3"} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save("/rates",{freq:f.get("freq"),bps:Math.round(Number(f.get("percent"))*100),from:f.get("from"),to:f.get("to"),source:f.get("source")});}}>
 <label>Frecuencia<select className="block rounded border p-2" name="freq">{["Diaria","Semanal","Cada 15 días","Días 15 y fin de mes","Mensual"].map(f=><option key={f}>{f}</option>)}</select></label>
 {([["percent","Máximo por periodo (%)","number"],["from","Desde","date"],["to","Hasta","date"],["source","Fuente verificada","url"]] as const).map(([name,label,type])=><label key={name}>{label}<input required name={name} type={type} step={type==="number"?"0.01":undefined} min={type==="number"?"0.01":undefined} className="block rounded border p-2"/></label>)}<button disabled={busy} className={button}>Guardar regla</button></form>}</>}</main>;
}


"use client";
import { useEffect, useState, type FormEvent } from "react";

type Plan={months:number;price:number};
type Payment={id:string;name:string;months:number;price:number;status:string};
type Ticket={id:string;name:string;message:string;reply:string|null};
type Legal={version:number;terms:string;privacy:string};
type Section="subscription"|"support"|"legal";
const currency=new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0});
const field="w-full rounded-lg border border-slate-300 p-3";
const card="rounded-xl border border-slate-200 bg-white p-5 space-y-4";
const action="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50";
async function api<T>(path:string,body?:unknown):Promise<T>{
  const response=await fetch("/api/ctcc/admin/credi-app/"+path,{cache:"no-store",method:body?"POST":"GET",headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
  const data=await response.json();
  if(!response.ok)throw new Error(data.message||"No se pudo completar la operación.");
  return data;
}
export default function Operations({section}:{section:Section}){
 const [legal,setLegal]=useState<Legal>();
 const [subscriptions,setSubscriptions]=useState<{plans:Plan[];payments:Payment[]}>();
 const [tickets,setTickets]=useState<Ticket[]>([]);
 const [receipt,setReceipt]=useState<{id:string;src:string}>();
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 async function load(){
  if(section==="legal")setLegal(await api<Legal>(section));
  else if(section==="subscription")setSubscriptions(await api(section));
  else setTickets((await api<{tickets:Ticket[]}>(section)).tickets);
 }
 async function run(work:()=>Promise<void>){
  setError("");setBusy(true);
  try{await work();}catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 }
 useEffect(()=>{void run(load);/* eslint-disable-next-line react-hooks/exhaustive-deps */},[section]);
 function submit(e:FormEvent<HTMLFormElement>,work:(values:FormData)=>Promise<void>){
  e.preventDefault();const values=new FormData(e.currentTarget);
  void run(async()=>{await work(values);await load();});
 }
 return <div className="space-y-4">
 <div className="flex justify-end"><button disabled={busy} className={action} onClick={()=>run(load)}>Actualizar</button></div>
 {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
 {section==="legal"&&legal&&<form key={legal.version} className={card} onSubmit={e=>submit(e,async f=>{if(window.confirm("¿Publicar esta versión para los nuevos registros?"))await api("legal",{terms:f.get("terms"),privacy:f.get("privacy")});})}>
   <h2 className="text-xl font-bold">Documentos de Credi KroniX</h2><p>Versión vigente {legal.version}</p>
   <label className="block">Términos y condiciones<textarea className={field} required name="terms" rows={8} maxLength={30000} defaultValue={legal.terms}/></label>
   <label className="block">Política de privacidad<textarea className={field} required name="privacy" rows={8} maxLength={30000} defaultValue={legal.privacy}/></label>
   <button disabled={busy} className={action}>Publicar nueva versión</button>
 </form>}
 {section==="subscription"&&subscriptions&&<>
  <section className={card}><h2 className="text-xl font-bold">Precios de suscripción</h2>
   <div className="grid gap-3 lg:grid-cols-4">{subscriptions.plans.map(p=><form className="space-y-2" key={p.months+":"+p.price} onSubmit={e=>submit(e,async f=>{await api("plans",{months:p.months,price:Number(f.get("price"))});})}><label>Plan de {p.months} {p.months===1?"mes":"meses"}<input className={field} required name="price" type="number" min="1" max="999999999" defaultValue={p.price}/></label><button disabled={busy} className={action}>Guardar precio</button></form>)}</div>
  </section>
  <section className={card}><h2 className="text-xl font-bold">Comprobantes Bre-B</h2>
   {!subscriptions.payments.length&&<p>Sin comprobantes.</p>}
   {subscriptions.payments.map(p=><article key={p.id} className="space-y-2 border-t py-4">
    <h3 className="font-semibold">{p.name} · {currency.format(p.price)} · {p.months} mes(es)</h3>
    <p>{{pending:"Por verificar",approved:"Aprobado",rejected:"Rechazado"}[p.status]||p.status}</p>
    <div className="flex flex-wrap gap-2"><button className={action} disabled={busy} onClick={()=>run(async()=>setReceipt({id:p.id,src:(await api<{receipt:string}>("subscription/"+p.id+"/receipt")).receipt}))}>Ver comprobante</button>
    {p.status==="pending"&&receipt?.id===p.id&&[true,false].map(approve=><button key={String(approve)} className={action} disabled={busy} onClick={()=>run(async()=>{if(!window.confirm(approve?"¿Confirmar que el dinero fue recibido?":"¿Rechazar el comprobante?"))return;await api("subscription/"+p.id+"/review",{approve});await load();})}>{approve?"Aprobar y renovar":"Rechazar"}</button>)}</div>
    {receipt?.id===p.id&&receipt.src&&<a className="block text-blue-700 underline" href={receipt.src} download={"comprobante-"+p.id}>Descargar imagen del comprobante</a>}
   </article>)}
  </section>
 </>}
 {section==="support"&&<section className={card}><h2 className="text-xl font-bold">Solicitudes de soporte</h2>
   {!tickets.length&&<p>Sin solicitudes.</p>}
   {tickets.map(t=><article key={t.id} className="space-y-2 border-t py-4"><h3 className="font-semibold">{t.name}</h3><p className="whitespace-pre-wrap">{t.message}</p>
    {t.reply?<p className="rounded-lg bg-slate-50 p-3 whitespace-pre-wrap">{t.reply}</p>:<form className="space-y-2" onSubmit={e=>submit(e,async f=>{await api("support/"+t.id,{reply:f.get("reply")});})}><textarea name="reply" aria-label="Respuesta de soporte" required maxLength={2000} className={field} placeholder="Escribe la respuesta"/><button disabled={busy} className={action}>Enviar respuesta</button></form>}
   </article>)}
 </section>}
 </div>;
}

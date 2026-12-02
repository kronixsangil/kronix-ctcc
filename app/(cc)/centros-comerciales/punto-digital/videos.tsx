"use client";
import {useEffect,useState} from 'react';
type Video={id:string;name:string;enabled:boolean;days:number[];start:string;end:string;from:string;until:string};
export type VideoConfig={enabled:boolean;idleSeconds:number;sound:boolean;videos:Video[];playId?:string|null;playNonce?:string|null};
type Asset={id:string;name:string;mime:string;size:number};
const empty:VideoConfig={enabled:false,idleSeconds:60,sound:false,videos:[]};
async function request(url:string,body?:object){const r=await fetch(url,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.message||'No se pudo completar.');return d;}
export default function Videos({pointId,initial}:{pointId:string;initial?:VideoConfig}){
 const [config,setConfig]=useState<VideoConfig>(initial??empty),[assets,setAssets]=useState<Asset[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[dirty,setDirty]=useState(false);
 const base='/api/ctcc/mall-point/admin/points/'+encodeURIComponent(pointId);
 async function library(){setAssets(await request(base+'/videos'));}
 useEffect(()=>{void library().catch(e=>setNotice(e.message));},[pointId]);
 useEffect(()=>{if(!dirty)setConfig(initial??empty);},[initial,dirty]);
 function change(p:Partial<VideoConfig>){setDirty(true);setConfig(c=>({...c,...p}));}
 function videoChange(i:number,p:Partial<Video>){change({videos:config.videos.map((v,n)=>n===i?{...v,...p}:v)});}
 async function save(next=config){setBusy(true);setNotice('');try{await request(base,{action:'videos',config:next});setConfig(next);setDirty(true);setNotice('Programación guardada. La tablet la recibirá por internet.');}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}
 async function upload(file:File){
  if(config.videos.length>=10){setNotice('Máximo 10 videos en la programación.');return;}
  if(file.size>30*1024*1024||!file.size||!['video/mp4','video/webm'].includes(file.type)){setNotice('Usa MP4 o WebM de hasta 30 MB.');return;}
  setBusy(true);setNotice('Subiendo…');const id=crypto.randomUUID();
  try{for(let offset=0;offset<file.size;offset+=512*1024){const bytes=new Uint8Array(await file.slice(offset,offset+512*1024).arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);await request(base+'/video-upload',{id,name:file.name,mime:file.type,offset,chunk:btoa(binary),complete:offset+bytes.length===file.size});setNotice('Subiendo '+Math.round((offset+bytes.length)/file.size*100)+'%');}
   await library();change({videos:[...config.videos,{id,name:file.name,enabled:true,days:[0,1,2,3,4,5,6],start:'00:00',end:'00:00',from:'',until:''}]});setNotice('Video subido. Revisa su horario y guarda la programación.');
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 function move(i:number,delta:number){const list=[...config.videos];[list[i],list[i+delta]]=[list[i+delta],list[i]];change({videos:list});}
 const days=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
 return <section><h2>Videos del Punto Digital</h2><p>Hasta 10 videos, en el orden elegido. Se muestran solo cuando nadie usa el kiosco y no hay solicitudes activas. Un toque vuelve a los servicios. Horarios de Colombia.</p>
  <fieldset disabled={busy} style={{border:0,padding:0}}>
   <label><input type="checkbox" checked={config.enabled} onChange={e=>change({enabled:e.target.checked,playId:null})}/> Activar videos</label>{' '}
   <label>Segundos sin uso <input type="number" min={15} max={3600} value={config.idleSeconds} onChange={e=>change({idleSeconds:Number(e.target.value)})} style={{width:90}}/></label>{' '}
   <label><input type="checkbox" checked={config.sound} onChange={e=>change({sound:e.target.checked})}/> Sonido del video</label>
   <p><label>Subir video (MP4/WebM, máximo 30 MB) <input type="file" accept="video/mp4,video/webm" disabled={busy||config.videos.length>=10} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value='';}}/></label></p>
   {config.videos.map((v,i)=><article key={v.id} style={{border:'1px solid #dce4f0',borderRadius:12,padding:16,margin:'12px 0'}}>
    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><strong>{i+1}.</strong><input aria-label="Nombre del video" value={v.name} maxLength={100} onChange={e=>videoChange(i,{name:e.target.value})}/><label><input type="checkbox" checked={v.enabled} onChange={e=>videoChange(i,{enabled:e.target.checked})}/> Habilitado</label>
    <button disabled={i===0} onClick={()=>move(i,-1)}>Subir</button><button disabled={i===config.videos.length-1} onClick={()=>move(i,1)}>Bajar</button><button onClick={()=>change({videos:config.videos.filter((_,n)=>n!==i),playId:null})}>Quitar de programación</button></div>
    <p>{days.map((day,n)=><label key={n} style={{marginRight:10}}><input type="checkbox" checked={v.days.includes(n)} onChange={e=>videoChange(i,{days:e.target.checked?[...v.days,n]:v.days.filter(d=>d!==n)})}/>{day}</label>)}</p>
    <div style={{display:'flex',gap:14,flexWrap:'wrap'}}><label>Desde <input type="time" value={v.start} onChange={e=>videoChange(i,{start:e.target.value})}/></label><label>Hasta <input type="time" value={v.end} onChange={e=>videoChange(i,{end:e.target.value})}/></label><label>Fecha inicial <input type="date" value={v.from} onChange={e=>videoChange(i,{from:e.target.value})}/></label><label>Fecha final <input type="date" value={v.until} onChange={e=>videoChange(i,{until:e.target.value})}/></label></div>
    <p>Horas iguales: todo el día. Fechas vacías: sin límite de fechas.</p>
    <button disabled={!v.enabled} onClick={()=>void save({...config,enabled:true,playId:v.id})}>Reproducir ahora cuando esté libre</button>
   </article>)}
   <button onClick={()=>void save({...config,playId:null})}>Guardar programación</button>{' '}<button onClick={()=>void save({...config,enabled:false,playId:null})}>Detener videos ahora</button>
   <h3>Biblioteca</h3>{assets.filter(a=>!config.videos.some(v=>v.id===a.id)).map(a=><div key={a.id} style={{margin:'8px 0'}}>{a.name} ({Math.round(a.size/1024/1024*10)/10} MB) {' '}
    <button disabled={config.videos.length>=10} onClick={()=>change({videos:[...config.videos,{id:a.id,name:a.name,enabled:true,days:[0,1,2,3,4,5,6],start:'00:00',end:'00:00',from:'',until:''}]})}>Agregar a programación</button>{' '}
    <button onClick={async()=>{setBusy(true);try{await request(base+'/video-delete',{id:a.id});await library();}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}}>Eliminar archivo</button></div>)}
  </fieldset>{notice&&<p role="status">{notice}</p>}
 </section>;
}

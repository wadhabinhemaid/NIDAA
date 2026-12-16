import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {walkingUrl} from '../components/Directions.jsx';
import './hub.css';

export const fields=e=>{e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget));};
export function MapView({points,zone,tr}){
  const ref=useRef(null);
  const signature=JSON.stringify([points,zone]);
  useEffect(()=>{
    if(!points.length && !zone)return;
    const bounds=L.latLngBounds(points.map(p=>[p.lat,p.lng]));
    // Compute geographic bounds before attaching layers. Circle.getBounds needs a projected map.
    if(zone)bounds.extend(L.latLng(zone.lat,zone.lng).toBounds(2*zone.radius));
    const map=L.map(ref.current,{scrollWheelZoom:false});
    map.fitBounds(bounds,{padding:[24,24],maxZoom:16});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    if(zone)L.circle([zone.lat,zone.lng],{radius:zone.radius,color:'#097768',fillOpacity:.08}).addTo(map);
    for(const p of points){
      const xy=[p.lat,p.lng], label=document.createElement('span');
      label.textContent=p.label;
      L.circleMarker(xy,{radius:9,color:'#fff',weight:2,fillOpacity:1,fillColor:p.bus?'#2358aa':p.outside?'#bb3429':'#087462'}).bindTooltip(label).addTo(map);
    }
    return ()=>map.remove();
  },[signature]);
  return points.length||zone?<div className="hub-map" ref={ref}/>:<small>{tr('لا توجد مواقع مشاركة الآن','No shared locations yet')}</small>;
}

export function Broadcast({bus,post,tr,onLive}){
  const [active,setActive]=useState(false);
  const [error,setError]=useState('');
  const send=useRef(post);
  send.current=post;
  const pending=useRef(Promise.resolve());
  useEffect(()=>{onLive?.(active);},[active,onLive]);
  useEffect(()=>{
    if(!active)return;
    let last=0,timer,closed=false;
    function fail(){if(!closed){setError(tr('توقفت المشاركة. تحقق من الإذن والاتصال.','Sharing stopped. Check permission and connection.'));setActive(false);}}
    function publish({coords}){
      if(closed || Date.now()-last<10000)return;
      last=Date.now();
      pending.current=send.current(bus?'hub/beacon':'participant/position',{...(bus?{bus}:{}),lat:coords.latitude,lng:coords.longitude,consent:true}).catch(fail);
    }
    const gps=navigator.geolocation;
    if(!gps){fail();return;}
    const watch=gps.watchPosition(publish,fail,{enableHighAccuracy:true,timeout:30000,maximumAge:5000});
    timer=setInterval(()=>gps.getCurrentPosition(publish,fail,{timeout:20000}),60000);
    return ()=>{closed=true;gps.clearWatch(watch);clearInterval(timer);};
  },[active,bus]);
  return <>
    <small>{bus?tr('شغّل البث فقط من جهاز داخل الحافلة. يظهر لأعضائها ويختفي بعد ٥ دقائق من آخر تحديث.','Only broadcast on board. Visible to assigned riders for 5 minutes after the last update.'):
      tr('بث اختياري لموقعك لصاحب الحملة أثناء فتح الصفحة. يمكنه تنبيهك عند الخروج من النطاق. يختفي آخر موقع خلال ساعة.','Optional live sharing while open. Your organizer sees your position and zone alerts. Last point expires after one hour.')}</small>
    <button type="button" className="ng-secondary" onClick={async()=>{
      setError('');
      if(active){
        setActive(false);
        try{await pending.current;await post(bus?'hub/park':'participant/stop',bus?{bus}:{});}catch{setError(tr('تعذر حذف آخر موقع. أعد المحاولة.','Last point removal failed. Retry.'));}
      }else if(confirm(tr('هل توافق على بث موقع هذا الجهاز؟','Share this device’s location?')))setActive(true);
    }}>{active?tr('إيقاف البث وحذف الموقع','Stop and delete location'):bus?tr('بث موقع الحافلة','Broadcast bus position'):tr('بث موقعي للحملة','Share live location')}</button>
    {error && <small role="alert">{error}</small>}
  </>;
}

export function Thread({person,owner,tr,fmt,act,busy}){
  const messages=person.messages||[];
  const states={new:tr('جديد','New'),working:tr('قيد المتابعة','In progress'),resolved:tr('مغلق','Resolved')};
  return <div className="hub-stack">
    <div className="hub-messages">{[...messages].reverse().map(m=><div className={'hub-message '+m.kind} key={m.id}>
      <strong>{m.kind==='sos'?'SOS':m.kind==='report'?tr('بلاغ','Report'):m.kind==='owner'?tr('إدارة الحملة','Organizer'):person.alias} · {states[m.stage]}</strong>
      <p dir="auto">{m.body}</p><small>{fmt(m.sent)}</small>
      {owner && m.stage && m.stage!=='resolved' && <div className="ng-grid">{['working','resolved'].map(stage=><button key={stage} disabled={busy || stage===m.stage} onClick={()=>act('hub/stage',{id:m.id,stage})}>{states[stage]}</button>)}</div>}
    </div>)}</div>
    <form onSubmit={e=>{const form=e.currentTarget,body=fields(e);act(owner?'hub/reply':'participant/send',owner?{...body,card:person.card}:body,()=>form.reset());}}>
      {!owner && <select name="kind" aria-label={tr('نوع الرسالة','Message type')}><option value="chat">{tr('محادثة','Chat')}</option><option value="report">{tr('فتح بلاغ','Report issue')}</option></select>}
      <input name="body" dir="auto" aria-label={tr('الرسالة','Message')} placeholder={tr('اكتب رسالتك','Type a message')} required maxLength={500}/>
      <button disabled={busy}>{tr('إرسال','Send')}</button>
    </form>
  </div>;
}

export function Trips({data,tr,fmt,owner,post,act,busy}){
  return (data.vehicles||[]).map(v=><div key={v.bus} className="ng-plan">
    <strong>{tr('حافلة','Bus')} {v.bus} · <bdi>{v.departure.replace('T',' ')}</bdi> {tr('بتوقيت السعودية','KSA')}</strong>
    <a className="ng-route" target="_blank" rel="noreferrer" href={walkingUrl(v.stop)}>{v.stop} ↗</a>
    {v.position?<a className="ng-route" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+v.position.lat+','+v.position.lng}>{tr('موقع الحافلة','Bus location')} · {fmt(v.position.sent)} ↗</a>:<small>{tr('لا يوجد بث للموقع','Not broadcasting')}</small>}
    {owner && <><Broadcast {...{tr,post}} bus={v.bus}/><button disabled={busy} className="ng-secondary" onClick={()=>{if(confirm(tr('حذف الحافلة وتوزيعها؟','Remove bus and assignments?')))act('hub/remove',{bus:v.bus});}}>{tr('حذف الحافلة','Remove bus')}</button></>}
  </div>);
}

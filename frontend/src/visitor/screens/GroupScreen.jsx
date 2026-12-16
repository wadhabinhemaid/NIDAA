import { useEffect, useRef, useState } from 'react';
import { Bus, Hotel, MapPin, Bell, Users } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import SeasonQuote from '../components/SeasonQuote.jsx';
import Plans from '../components/Plans.jsx';
import TripPicker from '../components/TripPicker.jsx';
import BusinessLogin from '../components/BusinessLogin.jsx';
import { walkingUrl } from '../components/Directions.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';
import copy from '../i18n/group.json';
import { entrance } from '../i18n/entrance.js';
import './group.css';

const statuses = ['together','returning','hotel','separated'];
const targets = ['meeting','bus','hotel'];
const storage = {
  read(key) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } },
  write(key,value) { try { value ? sessionStorage.setItem(key,value) : sessionStorage.removeItem(key); } catch { /* private browsing */ } },
};

async function api(path, code, body, method) {
  const res = await fetch('/api/campaigns/'+path, {
    method: method || (body ? 'POST' : 'GET'),
    headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined, cache:'no-store', redirect:'error',
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}

export function noticeTime(group, lang) {
  return new Date((group.sent + group.notice.minutes*60)*1000).toLocaleString(lang,{
    timeZone:'Asia/Riyadh',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',
  });
}

function Route({title, address, icon:Icon}) {
  return <a className="ng-route" href={walkingUrl(address)} target="_blank" rel="noopener noreferrer">
    <Icon size={22}/><span>{title}<small dir="auto">{address}</small></span><span>↗</span>
  </a>;
}

function HotelCard({c,t}) {
  const key = 'nidaa.personalHotel';
  const [hotel,setHotel] = useState(() => storage.read(key));
  return <details className="ng-panel"><summary>{c.hotel}</summary>
    {hotel ? <><Route title={c.hotel} address={hotel} icon={Hotel}/>
      <button onClick={() => {storage.write(key,'');setHotel('');}}>{t('forget')}</button></>
      : <form onSubmit={e => {e.preventDefault(); const v=e.currentTarget.elements.address.value.trim();
        if(v){setHotel(v);storage.write(key,v);}}}>
        <label>{c.address}<input name="address" required maxLength={180}/></label>
        <button>{c.save}</button></form>}
  </details>;
}

function Scanner({accept, fail}) {
  const video = useRef(null);
  useEffect(() => {
    let stopped = false, stream, timer;
    function stop() { stopped=true; clearTimeout(timer); stream?.getTracks().forEach(track=>track.stop()); }
    async function start() {
      try {
        const detector = new window.BarcodeDetector({formats:['qr_code']});
        stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(stopped) return stop();
        video.current.srcObject=stream;
        await video.current.play();
        async function scan(){
          if(stopped) return;
          try {
            const result=await detector.detect(video.current);
            if(stopped) return;
            const code=result.find(x=>/^[A-F0-9]{10}$/.test(x.rawValue));
            if(code){stop();accept(code.rawValue);return;}
            timer=setTimeout(scan,350);
          }catch {if(!stopped) fail();stop();}
        }
        scan();
      } catch { if(!stopped) fail(); stop(); }
    }
    start();
    return stop;
  },[]);
  return <video style={{width:'100%',maxHeight:240}} ref={video} muted playsInline/>;
}

export default function GroupScreen({business=false}) {
  const {lang,t}=useVisitor();
  const c=copy[lang];
  const tr=(ar,en)=>lang==='ar'?ar:en;
  const sessionKey=business?'nidaa.business.v1':'nidaa.group.v1';
  const [auth,setAuth]=useState(()=>{
    const saved=storage.read(sessionKey);
    return saved.startsWith(business?'leader:':'resume:') ? saved : '';
  });
  const [role,setRole]=useState(business?'leader':'invite');
  const [code,setCode]=useState('');
  const [preview,setPreview]=useState(null);
  const [data,setData]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [scan,setScan]=useState(false);
  const [card,setCard]=useState('');
  const [ack,setAck]=useState('');
  const [kind,setKind]=useState('meeting');
  const [minutes,setMinutes]=useState('15');
  const sequence=useRef(0);
  const [type,key]=auth.split(':');
  const leader=type==='leader';
  const group=data?.group;
  const label=s=>s==='hotel'?c.atHotel:c[s];
  const fmt=s=>new Date(s*1000).toLocaleString(lang,{dateStyle:'short',timeStyle:'short'});
  const members=data?.members||[];
  const present=members.filter(m=>m.present).length;
  const destination=k=>k==='bus'?group.stop:group[k];
  const signIn=(mode,value)=>{const a=mode+':'+value;storage.write(sessionKey,a);setAuth(a);setCode('');setPreview(null);};
  function logout(){
    if(leader && key) api('account/logout',key,{}).catch(()=>{});
    sequence.current++;setScan(false);setData(null);setPreview(null);setAuth('');setCode('');
    storage.write(sessionKey,'');setError('');setAck('');setCard('');setBusy(false);
  }
  useEffect(()=>{
    if(!key)return;
    let active=true, timer;
    async function poll(){
      const id=sequence.current;
      try {
        const result=await api(leader?'roster':'me',key);
        if(active && id===sequence.current){setData(result);setError(old=>old===t('netMsg')?'':old);}
      }catch(e){
        if(active && id===sequence.current){
          if(e.message==='403'){logout();setError(c.error);return;}
          setError(t('netMsg'));
        }
      }
      if(active)timer=setTimeout(poll,12000);
    }
    poll();
    return ()=>{active=false;clearTimeout(timer);};
  },[auth,lang]);
  async function run(fn){
    const id=++sequence.current;
    setBusy(true);setError('');setAck('');
    try{await fn();}
    catch(e){if(id===sequence.current)setError(e.message==='404'?tr('بطاقة غير موجودة في هذه الحملة','Card not found in this group'):c.error);}
    finally{if(id===sequence.current){sequence.current++;setBusy(false);}}
  }
  function update(path,body,message){
    run(async()=>{const result=await api(path,key,body);setData(result);setAck(message);setCard('');});
  }
  function attend(value){setScan(false);update('attend',{card:value.trim().toUpperCase()},c.present);}
  function login(e){
    e.preventDefault();
    run(async()=>{
      if(role==='invite')setPreview(await api('preview',code.trim()));
      else {
        const result=await api(role==='leader'?'roster':'me',code.trim());
        setData(result);signIn(role,code.trim());
      }
    });
  }
  function join(e){
    e.preventDefault();
    const alias=e.currentTarget.elements.alias.value.trim();
    run(async()=>{const result=await api('join',code.trim(),{alias,consent:true});signIn('resume',result.member);});
  }
  return <Shell showBack wide nav={!business}>
    <section className="ng-page">
      <p className="v-eyebrow">{entrance[lang][business?4:1]}</p>
      <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{business?entrance[lang][5]:c.title}</h1>
      {business && !auth && <p>{entrance[lang][6]}</p>}
      <p className="nd-help">{c.pilot}</p>
      {!business && !group && !preview && <TripPicker compact/>}
      {error && <p role="alert">{error}</p>}
      {business && !auth && <BusinessLogin lang={lang} signIn={signIn} supervisor={{title:c.leader,form:
        <form onSubmit={login}>
          <label>{c.leader}<input type="password" dir="ltr" autoComplete="off" required maxLength={64} value={code} onChange={e=>setCode(e.target.value)}/></label>
          <button disabled={busy}>{t('next')}</button>
        </form>}}/>}
      {business && data?.username && <div className="ng-panel">
        <strong>{tr('مرحبًا','Welcome')} · <bdi>{data.username}</bdi></strong>
        {!group && <details><summary>{tr('ربط حملة برمز المشرف','Link a group with a supervisor code')}</summary>
          <form onSubmit={e=>{e.preventDefault();run(async()=>{
            await api('account/link',key,{code:code.trim()});setCode('');setData(await api('roster',key));
          });}}>
            <label>{c.leader}<input type="password" required autoComplete="off" maxLength={64} value={code} onChange={e=>setCode(e.target.value)}/></label>
            <button disabled={busy}>{t('next')}</button>
          </form></details>}
      </div>}
      {!business && !auth && !preview && <form className="ng-panel" onSubmit={login}>
        <select aria-label={c.title} value={role} onChange={e=>{setRole(e.target.value);setCode('');setError('');}}>
          {['invite','resume'].map(k=><option key={k} value={k}>{c[k]}</option>)}
        </select>
        <label>{c[role]}<input type="password" dir="ltr" autoComplete="off" required maxLength={64} value={code} onChange={e=>setCode(e.target.value)}/></label>
        <button disabled={busy}>{t('next')}</button>
      </form>}
      {preview && <form className="ng-panel" onSubmit={join}>
        <h2>{preview.company} · {preview.group}</h2><p>{preview.season} · {preview.hotel}</p>
        <label>{c.alias}<input name="alias" required maxLength={40}/></label>
        <label><input type="checkbox" required/> {c.consent}</label>
        <button disabled={busy}>{c.join}</button><button type="button" disabled={busy} onClick={()=>setPreview(null)}>{t('cancel')}</button>
      </form>}
      {auth && !data && <p>{t('loading')}</p>}
      {group && <>
        <div className="ng-pass">
          <small>{leader?c.leader:c.card} · {group.season}</small>
          <h2 dir="auto">{group.company} · {group.group}</h2>
          {!leader && <div className="ng-identity"><div>
            <strong dir="auto">{data.alias}</strong><br/><code dir="ltr">{data.card}</code>
            <p>{data.present?c.present:c.pending}</p>
          </div><img width="124" height="124" alt="QR" src={'data:image/png;base64,'+data.qr}/></div>}
          <p>{c.bus} · {group.bus}</p>
        </div>
        {!leader && <details className="ng-panel"><summary>{c.resume}</summary><p>{c.keep}</p><code dir="ltr">{key}</code></details>}
        {group.notice && <div className="ng-panel ng-alert" role="status">
          <strong><Bell size={17}/> {c.notice}</strong>
          <p>{c.where} · {c[group.notice.kind]} — {destination(group.notice.kind)}</p>
          <p>{c.time} · {noticeTime(group,lang)}</p>
        </div>}
        <div className="ng-panel">
          <Route icon={Hotel} address={group.hotel} title={c.hotel}/>
          <Route icon={Bus} address={group.stop} title={c.bus+' '+group.bus}/>
          <Route icon={MapPin} address={group.meeting} title={c.meeting}/>
          <small>{t('startWalk')}</small>
        </div>
        {ack && <p role="status">✓ {ack}</p>}
        {leader ? <>
          <div className="ng-panel">
            <h2><Users size={20}/> {c.present} · {present}/{members.length}</h2>
            <p>{c.pending} · {members.length-present}　{c.separated} · {members.filter(m=>m.status==='separated').length}</p>
            <form onSubmit={e=>{e.preventDefault();attend(card);}}>
              <label>{c.card}<input dir="ltr" required pattern="[A-Fa-f0-9]{10}" maxLength={10} placeholder="A01234BC56" value={card} onChange={e=>setCard(e.target.value)}/></label>
              <button disabled={busy || scan}>{tr('تسجيل الحضور','Check in card')}</button>
            </form>
            {window.BarcodeDetector && <button disabled={busy} onClick={()=>setScan(!scan)}>{scan?t('cancel'):'QR · '+t('navCamera')}</button>}
            {scan && <Scanner accept={attend} fail={()=>{setScan(false);setError(t('camDeniedTitle'));}}/>}
            {members.map(m=><div className="ng-row" key={m.alias}>
              <strong dir="auto">{m.alias}</strong> · {label(m.status)} · {m.present?'✓ '+c.present:c.pending}
              <small>{fmt(m.updated)}</small></div>)}
            <button className="ng-secondary" disabled={busy} onClick={()=>{if(window.confirm(tr('بدء جولة جديدة ومسح الحضور والتنبيه السابق؟','Reset attendance and alert for a new round?')))update('round',{},t('done'));}}>{tr('بدء جولة تحضير جديدة','New attendance round')}</button>
          </div>
          <form className="ng-panel" onSubmit={e=>{e.preventDefault();update('announce',{kind,minutes:Number(minutes)},t('sentTitle'));}}>
            <h2>{c.notice}</h2>
            <select value={kind} aria-label={c.where} onChange={e=>setKind(e.target.value)}>{targets.map(k=><option key={k} value={k}>{c[k]}</option>)}</select>
            <label>{tr('التجمع بعد كم دقيقة؟','Meet in how many minutes?')}<input type="number" required min="0" max="180" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
            <small>{tr('يظهر آخر تنبيه داخل صفحة الحملة المفتوحة بلغة كل عضو.','The latest alert appears in each member’s language on the open group page.')}</small>
            <button disabled={busy}>{t('confirmSubmit')}</button>
          </form>
        </> : <div className="ng-panel">
          <h2>{c.switch}</h2>
          <p>{label(data.status)} · {fmt(data.updated)}</p>
          <div className="ng-grid">{statuses.map(s=><button key={s} aria-pressed={data.status===s} disabled={busy} onClick={()=>update('check',{status:s},label(s))}>{label(s)}</button>)}</div>
          <button disabled={busy} className="ng-secondary" onClick={()=>{if(window.confirm(c.confirm))run(async()=>{await api('leave',key,null,'DELETE');logout();});}}>{c.leave}</button>
        </div>}
      </>}
      {auth && <button disabled={busy} className="ng-secondary" onClick={logout}>{c.logout}</button>}
      {!business && !group && <HotelCard c={c} t={t}/>}
      {business && leader && data && <>
        <Plans key={group?.id || 'preview'} credential={key} lang={lang} active={group} used={members.length}/>
        <SeasonQuote lang={lang} title={c.partners}/>
      </>}
    </section>
  </Shell>;
}

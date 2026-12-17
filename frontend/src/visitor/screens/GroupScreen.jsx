import { useEffect, useRef, useState } from 'react';
import { Bus, Hotel, MapPin, Bell, Users } from 'lucide-react';
import {Portfolio,MemberEditor,TripCard} from './TripPanels.jsx';
import Announcement from './Announcement.jsx';
import OwnerHub from './OwnerHub.jsx';
import MemberHub from './MemberHub.jsx';
import Shell from '../components/OwnerShell.jsx';
import SeasonQuote from '../components/SeasonQuote.jsx';
import Plans from '../components/Plans.jsx';
import BusinessLogin from '../components/BusinessLogin.jsx';
import { walkingUrl } from '../components/Directions.jsx';
import { useVisitor } from '../state/VisitorContext.jsx';
import copy from '../i18n/group.json';
import { entrance } from '../i18n/entrance.js';
import './group.css';

let browserId;
function demoId(){
  try{browserId=localStorage.getItem('nidaa.preview')||browserId;}catch{}
  if(!/^[a-f0-9]{64}$/.test(browserId||'')){
    browserId=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
    try{localStorage.setItem('nidaa.preview',browserId);}catch{}
  }
  return browserId;
}

const targets = ['meeting','bus','hotel'];
const storage = {
  read(key) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } },
  write(key,value) { try { value ? sessionStorage.setItem(key,value) : sessionStorage.removeItem(key); } catch { /* private browsing */ } },
};

async function api(path, code, body, method) {
  const upload=body instanceof FormData;
  const res = await fetch('/api/campaigns/'+path, {
    method: method || (body ? 'POST' : 'GET'),
    headers:{Authorization:'Bearer '+code,...(upload?{}:{'Content-Type':'application/json'})},
    body:upload?body:body ? JSON.stringify(body) : undefined, cache:'no-store', redirect:'error',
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

export default function GroupScreen() {
  const {lang,t}=useVisitor();
  const c=copy[lang];
  const tr=(ar,en)=>lang==='ar'?ar:en;
  const sessionKey='nidaa.trip.v3';
  const [privateLogin,setPrivateLogin]=useState(()=>storage.read('nidaa.secure')==='yes');
  async function enter(mode){
    setMemberMode(mode==='member');
    if(privateLogin)return;
    setBusy(true);setError('');
    try{
      const result=await api('demo/'+mode,demoId(),{});
      if(key)logout();
      signIn(mode,result.session);
    }catch(e){
      if(e.message==='404'){setPrivateLogin(true);storage.write('nidaa.secure','yes');}
      else setError(e.message==='429'?tr('أعد المحاولة بعد دقيقة.','Retry in one minute.'):t('netMsg'));
    }finally{setBusy(false);}
  }
  const [live,setLive]=useState(false);
  const [memberMode,setMemberMode]=useState(false);
  const [selected,setSelected]=useState(null);
  const [invitation,setInvitation]=useState(null);
  const [auth,setAuth]=useState(()=>{
    const saved=storage.read(sessionKey);
    return /^(leader|member):/.test(saved) ? saved : '';
  });
  const [badge,setBadge]=useState(null);
  const [code,setCode]=useState('');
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
  const member=type==='member';
  const scoped=path=>path+(leader && group?.id?'?campaign='+group.id:'');
  const label=s=>s==='hotel'?c.atHotel:c[s];
  const fmt=s=>new Date(s*1000).toLocaleString(lang,{dateStyle:'short',timeStyle:'short'});
  const members=data?.members||[];
  const present=members.filter(m=>m.present).length;
  const destination=k=>k==='bus'?group.stop:group[k];
  const signIn=(mode,value)=>{const a=mode+':'+value;storage.write(sessionKey,a);setAuth(a);setCode('');setBadge(null);};
  function logout(){
    if(key) api('account/logout',key,{}).catch(()=>{});
    sequence.current++;setSelected(null);setInvitation(null);setScan(false);setData(null);setBadge(null);setAuth('');setCode('');
    storage.write(sessionKey,'');setError('');setAck('');setCard('');setBusy(false);
  }
  useEffect(()=>{
    if(!key)return;
    let active=true, timer;
    async function poll(){
      const id=sequence.current;
      try {
        const result=await api(member?'participant/trip':'roster'+(selected?'?campaign='+selected:''),key);
        if(active && id===sequence.current){setData(result);setError(old=>old===t('netMsg')?'':old);}
      }catch(e){
        if(active && id===sequence.current){
          if(e.message==='403'){if(selected){setSelected(null);setData(null);return;}if(!privateLogin){await enter(type);return;}logout();setError(c.error);return;}
          setError(t('netMsg'));
        }
      }
      if(active)timer=setTimeout(poll,12000);
    }
    poll();
    return ()=>{active=false;clearTimeout(timer);};
  },[auth,lang,selected]);
  async function run(fn){
    const id=++sequence.current;
    setBusy(true);setError('');setAck('');
    try{await fn();}
    catch(e){if(id===sequence.current)setError(e.message==='422'?tr('تحقق من الحقول أو ارفع صورة JPEG أو PNG حتى ٥ ميجابايت.','Check fields or use a JPEG or PNG up to 5 MB.'):e.message==='404'?tr('بطاقة غير موجودة في هذه الحملة','Card not found in this group' ):tr('تعذر إتمام العملية. تحقق من الاتصال ثم أعد المحاولة.','Action failed. Check connection and retry.'));}
    finally{if(id===sequence.current){sequence.current++;setBusy(false);}}
  }
  function update(path,body,message){
    run(async()=>{const result=await api(member?path:scoped(path),key,body);setData(result);setAck(message);setCard('');});
  }
  function attend(value){setScan(false);update('attend',{card:value.trim().toUpperCase()},c.present);}
  function select(id){
    setBusy(false);sequence.current++;setScan(false);setInvitation(null);setCard('');setBadge(null);setAck('');setError('');
    if(id!==selected){setSelected(id);setData(null);}
  }
  function locate(){
    if(!window.confirm(tr('إرسال موقعك الحالي لصاحب الحملة لمدة ساعة؟','Share this location with your organizer for one hour?')))return;
    run(async()=>{
      try{
        const {coords}=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,no,{timeout:12000}));
        setData(await api('participant/position',key,{lat:coords.latitude,lng:coords.longitude,consent:true}));
        setAck(tr('تمت مشاركة الموقع','Location shared'));
      }catch{setError(tr('تعذرت المشاركة. تحقق من إذن الموقع والاتصال.','Check location permission and connection.'));}
    });
  }
  function activate(card){
    run(async()=>{const result=await api(scoped('activation'),key,{card});setInvitation({card,code:result.code});});
  }
  function enroll(e) {
    e.preventDefault();
    const form=e.currentTarget;
    run(async()=>{
      setData(await api(scoped('enroll'),key,{alias:form.elements.alias.value.trim(),consent:form.elements.consent.checked}));
      form.reset();setAck(t('done'));
    });
  }
  const portal=member?'participant/trip':scoped('roster');
  const activeKey=useRef('');
  activeKey.current=auth+portal;
  async function post(path,body){
    const current=auth+portal;
    await api(member?path:scoped(path),key,body);
    const result=await api(portal,key);
    if(activeKey.current===current)setData(result);
  }
  function act(path,body,done){
    run(async()=>{await post(path,body);done?.();setAck(t('done'));});
  }
  function download(){
    run(async()=>{
      const r=await fetch('/api/campaigns/'+scoped('hub/excel'),{headers:{Authorization:'Bearer '+key},redirect:'error',cache:'no-store'});
      if(!r.ok)throw Error(String(r.status));
      const a=document.createElement('a');
      a.href=URL.createObjectURL(await r.blob());a.download='NIDAA-'+group.id+'.xlsx';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    });
  }
  const tools={data,setLive,c,tr,lang,busy,act,post,run,fmt,download,identify:file=>api('participant/identify',key,file)};
  function shareNotice() {
    const text=group.company+' · '+group.group+'\n'+c.where+' '+destination(group.notice.kind)+'\n'+c.time+' '+noticeTime(group,lang)+'\n'+(group.notice.message||'');
    if(navigator.share)navigator.share({text}).catch(()=>{});
    else navigator.clipboard.writeText(text).then(()=>setAck(t('copied'))).catch(()=>setError(t('serverMsg')));
  }
  return <Shell>
    <section className="ng-page">
      <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{!auth&&!privateLogin?tr('نداء','NIDAA'):(auth?member:memberMode)?c.title:tr('بوابة صاحب الحملة',entrance[lang][5])}</h1>
      {!auth&&!privateLogin && <p>{tr('اختر دورك لتجربة حملة رفقة طيبة','Choose your role to explore the demo')}</p>}
      {(!auth||!privateLogin) && <div className="ng-grid">
        <button disabled={busy||leader} aria-pressed={leader||(!memberMode&&privateLogin)} onClick={()=>enter('leader')}>{tr('صاحب الحملة','Organizer')}</button>
        <button disabled={busy||member} aria-pressed={member||(memberMode&&privateLogin)} onClick={()=>enter('member')}>{tr('عضو الحملة','Pilgrim')}</button>
      </div>}
      {!auth && privateLogin && memberMode && <p>{tr('أول مرة؟ اختر إنشاء حساب وأدخل رمز التفعيل من صاحب حملتك.','First visit? Create an account with your activation code.')}</p>}
      {!auth && privateLogin && !memberMode && <p>{tr('أدر أعضاء حملتك وحضورهم وتنبيهاتهم من مكان واحد.',entrance[lang][6])}</p>}
      <p className="nd-help">{tr('نسخة تجريبية ببيانات مؤقتة. استخدم ألقابًا وهمية فقط.','Pilot with temporary data. Use fictional nicknames only.')}</p>
      {error && <p role="alert">{error}</p>}
      {!auth && privateLogin && <BusinessLogin key={String(memberMode)} lang={lang} member={memberMode} signIn={signIn}/>}
      {data?.username && <div className="ng-panel">
        <strong>{tr('مرحبًا','Welcome')} · <bdi>{data.username}</bdi></strong>
        <Portfolio {...{data,tr,fmt,busy,select,update,lang}}/>
        {privateLogin && <details><summary>{tr('ربط حملة برمز المشرف','Link a group with a supervisor code')}</summary>
          <form onSubmit={e=>{e.preventDefault();run(async()=>{
            await api('account/link',key,{code:code.trim()});setCode('');const result=await api('roster',key);select(result.group.id);setData(result);
          });}}>
            <label>{c.leader}<input type="password" required autoComplete="off" maxLength={64} value={code} onChange={e=>setCode(e.target.value)}/></label>
            <button disabled={busy}>{t('next')}</button>
          </form></details>}
      </div>}
      {(auth||busy) && !data && <p>{t('loading')}</p>}
      {group && <div className="ng-trip" key={type+group.id}>
        <div className="ng-pass">
          {data.logo && <img alt={group.company} src={'data:image/png;base64,'+data.logo}/>}
          <small>{member?data.alias:tr('إدارة الحملة','Manage group')} · {group.season}</small>
          <h2 dir="auto">{group.company} · {group.group}</h2>
          <p>{c.bus} · {group.bus}</p>
        </div>
        {ack && <p role="status">✓ {ack}</p>}
        {member?<MemberHub {...tools}/>:<OwnerHub {...tools}/>}
        {group.notice && <div className="ng-panel ng-alert" role="status">
          <strong><Bell size={17}/> {c.notice}</strong>
          <p>{c.where} · {c[group.notice.kind]} — {destination(group.notice.kind)}</p>
          <p>{c.time} · {noticeTime(group,lang)}</p>
          <Announcement key={JSON.stringify([group.notice,lang])} notice={group.notice} lang={lang} tr={tr}/>
          {leader && <button onClick={shareNotice}>{navigator.share?tr('مشاركة التنبيه','Share alert'):t('copy')}</button>}
        </div>}
        <div className="ng-panel">
          <Route icon={Hotel} address={data.profile?.hotel||group.hotel} title={c.hotel}/>
          <Route icon={Bus} address={group.stop} title={c.bus+' '+group.bus}/>
          <Route icon={MapPin} address={group.meeting} title={c.meeting}/>
          <small>{t('startWalk')}</small>
        </div>
        {member?<TripCard {...{data,c,tr,fmt,busy,update,locate,label,live}}/>:<>
          <form className="ng-panel" onSubmit={e=>{e.preventDefault();update('agenda',{text:e.currentTarget.elements.agenda.value},t('done'));}}>
            <h2>{tr('أجندة الرحلة','Trip agenda')}</h2>
            <label>{tr('للتذكير التلقائي ابدأ كل سطر بتاريخ ووقت السعودية مثل 2027-01-03 08:00','Use Saudi time, one event per line starting with YYYY-MM-DD HH:mm')}
              <textarea key={data.agenda} name="agenda" rows={4} maxLength={3000} defaultValue={data.agenda} placeholder={tr('2027-01-03 08:00 · التجمع أمام الفندق','Sunday 08:00 · Meet at hotel')}/>
            </label>
            <button disabled={busy}>{tr('نشر للأعضاء','Publish to members')}</button>
          </form>
          <div className="ng-panel">
            <h2><Users size={20}/> {c.present} · {present}/{members.length}</h2>
            <p>{c.pending} · {members.length-present}　{c.separated} · {members.filter(m=>m.status==='separated').length}</p>
            <details><summary>{tr('إضافة معتمر','Add pilgrim')}</summary>
              <form onSubmit={enroll}>
                <label>{c.alias}<input name="alias" required maxLength={40}/></label>
                <label><input type="checkbox" name="consent" required/> {tr('حصلت على موافقة العضو على تسجيل لقبه وحضوره.','I have consent to record the nickname and attendance.')}</label>
                <button disabled={busy}>{tr('إضافة','Add')}</button>
              </form>
            </details>
            <form onSubmit={e=>{e.preventDefault();attend(card);}}>
              <label>{c.card}<input dir="ltr" required pattern="[A-Fa-f0-9]{10}" maxLength={10} placeholder="A01234BC56" value={card} onChange={e=>setCard(e.target.value)}/></label>
              <button disabled={busy || scan}>{tr('تسجيل الحضور','Check in card')}</button>
            </form>
            {window.BarcodeDetector && <button disabled={busy} onClick={()=>setScan(!scan)}>{scan?t('cancel'):'QR · '+t('navCamera')}</button>}
            {scan && <Scanner accept={attend} fail={()=>{setScan(false);setError(t('camDeniedTitle'));}}/>}
            {members.map(m=><div className="ng-row" key={m.alias}>
              <strong dir="auto">{m.alias}</strong> · {label(m.status)} · {m.present?'✓ '+c.present:c.pending}
              <small>{fmt(m.present || m.updated)}</small>
              <button className="ng-secondary" disabled={busy} onClick={()=>badge?.card===m.card ? setBadge(null) : run(async()=>{
                const image=await api(scoped('card'),key,{card:m.card});setBadge({card:m.card,qr:image.qr});
              })}>{c.card} · QR</button>
              <MemberEditor {...{m,tr,fmt,update,busy,activate,invitation,attend}}/>
              {badge?.card===m.card && <div className="ng-identity"><code dir="ltr">{m.card}</code>
                <img width="150" height="150" alt="QR" src={'data:image/png;base64,'+badge.qr}/></div>}</div>)}
            <button className="ng-secondary" disabled={busy} onClick={()=>{if(window.confirm(tr('بدء جولة جديدة ومسح الحضور والتنبيه السابق؟','Reset attendance and alert for a new round?')))update('round',{},t('done'));}}>{tr('بدء جولة تحضير جديدة','New attendance round')}</button>
          </div>
          <form className="ng-panel" onSubmit={e=>{e.preventDefault();update('announce',{kind,minutes:Number(minutes),message:e.currentTarget.elements.message.value,language:lang},t('done'));}}>
            <h2>{c.notice}</h2>
            <select value={kind} aria-label={c.where} onChange={e=>setKind(e.target.value)}>{targets.map(k=><option key={k} value={k}>{c[k]}</option>)}</select>
            <label>{tr('ملاحظة اختيارية بلغة الواجهة · تُترجم على الأجهزة الداعمة','Optional note in your UI language · translated on supported devices')}<input name="message" maxLength={400}/></label>
            <label>{tr('التجمع بعد كم دقيقة؟','Meet in how many minutes?')}<input type="number" required min="0" max="180" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
            <small>{tr('يظهر قالب التنبيه تلقائيًا بلغة كل عضو. تبقى العناوين كما كُتبت.','Templates appear in each member’s language. Addresses remain unchanged.')}</small>
            <button disabled={busy}>{tr('نشر التنبيه للأعضاء','Publish alert')}</button>
          </form>
          <button disabled={busy} className="ng-secondary" onClick={()=>{if(confirm(tr('إنهاء الحملة وحذف حسابات أعضائها وتفاصيلهم نهائيًا مع حفظ ملخص الحضور؟','End trip and permanently remove members, keeping only a summary?')))run(async()=>{const result=await api(scoped('finish'),key,{});setSelected(null);setData(result);setInvitation(null);setBadge(null);setScan(false);setCard('');});}}>{tr('إنهاء الحملة وأرشفتها','End and archive')}</button>
        </>}
      </div>}
      {auth && <button disabled={busy} className="ng-secondary" onClick={logout}>{c.logout}</button>}
      {leader && data && <>
        <Plans key={group?.id || 'preview'} credential={key} lang={lang} active={group} used={members.length}/>
        <SeasonQuote lang={lang} title={c.partners}/>
      </>}
    </section>
  </Shell>;
}

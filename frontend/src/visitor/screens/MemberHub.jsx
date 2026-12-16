import {useState,useEffect} from 'react';
import {Broadcast,fields,MapView,Thread,Trips} from './HubTools.jsx';
import VoiceRequest from './VoiceRequest.jsx';

export function answer(question,data,c,tr){
  const s=question.toLowerCase(),g=data.group;
  if(/فندق|سكن|غرف|hotel|otel|penginapan|ہوٹل|کمر|হোটেল|আবাস/.test(s))return c.hotel+' · '+(data.profile?.hotel||g.hotel)+' '+(data.profile?.room||'');
  if(/حافل|باص|bus|otobüs|bas|بس|বাস|sasakyan/.test(s))return c.bus+' '+g.bus+' · '+g.stop+' '+(data.vehicles?.[0]?.departure?.replace('T',' ')||'');
  if(/تجمع|ضائع|تائه|meet|lost|buluş|toplan|kumpul|جمع|گم|সমাবেশ|হারিয়ে|tagpuan|nawawala/.test(s))return c.meeting+' · '+g.meeting;
  if(/رحل|جدول|برنامج|أجند|موعد|trip|agenda|schedule|program|jadwal|jadual|سفر|شیڈول|সূচি|ভ্রমণ|iskedyul/.test(s))return data.agenda||tr('لم يُنشر الجدول بعد.','No itinerary yet.');
  if(/حضور|تحضير|present|attendance|yoklama|hadir|حاضر|উপস্থিত|dalo/.test(s))return data.present?c.present:c.pending;
  if(/مشرف|supervisor|guide|rehber|petugas|penyelia|نگران|গাইড|gabay/.test(s))return data.supervisor||c.notice;
  return tr('أستطيع مساعدتك في الفندق والحافلة والتجمع والأجندة والحضور واسم المشرف. للأسئلة الأخرى راسل إدارة الحملة.','Ask about your hotel, bus, meeting point, schedule, attendance or supervisor. For other topics use chat.');
}

export function reminders(data,c,now){
  const g=data.group,events=[];
  if(g.notice)events.push([c.notice+' · '+c[g.notice.kind],(g.sent+g.notice.minutes*60)*1000]);
  for(const v of data.vehicles||[])events.push([c.bus+' '+v.bus,Date.parse(v.departure+':00+03:00')]);
  for(const line of (data.agenda||'').split('\n')){
    const m=line.match(/(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)/);
    if(m)events.push([line,Date.parse(m[1]+'T'+m[2]+':00+03:00')]);
  }
  return events.filter(([,time])=>time>=now && time-now<=900000);
}

async function saveCard(data){
  const canvas=document.createElement('canvas');
  canvas.width=800;canvas.height=910;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,800,910);
  ctx.fillStyle='#075648';ctx.textAlign='center';ctx.font='bold 38px sans-serif';
  const img=new Image();
  img.src='data:image/png;base64,'+data.qr;
  await img.decode();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(img,160,220,480,480);
  const g=data.group;
  [g.company,g.group,data.alias,data.card,data.profile?.hotel||g.hotel,'🚌 '+g.bus+' · '+g.stop].forEach((v,i)=>ctx.fillText(v,400,[70,135,200,730,805,870][i],740));
  const a=document.createElement('a');
  a.href=canvas.toDataURL();a.download='NIDAA-card.png';a.click();
}

export default function MemberHub(props){
  const {data,c,tr,lang,busy,act,post,run,identify}=props;
  const [reply,setReply]=useState('');
  const [match,setMatch]=useState('');
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return ()=>clearInterval(timer);},[]);
  const vehicle=data.vehicles?.[0];
  const points=vehicle?.position?[{...vehicle.position,label:c.bus+' '+vehicle.bus,bus:true}]:[];
  return <>
    {reminders(data,c,now).map(([label,time],i)=><div className="ng-panel ng-alert" role="status" key={i}>⏰ {label} · {Math.ceil((time-now)/60000)} {tr('دقيقة','min')}</div>)}
    <section className="ng-panel">
      <strong>{tr('التواصل مع إدارة الحملة','Contact your organizer')} · {data.supervisor}</strong>
      <button className="hub-sos" disabled={busy} onClick={()=>{if(confirm(tr('إرسال استغاثة لإدارة الحملة فقط؟','Send an SOS to your organizer only?')))act('participant/send',{body:'SOS',kind:'sos'});}}>SOS · {tr('أحتاج مساعدة','I need help')}</button>
      <small>{tr('يصل لإدارة الحملة داخل التطبيق فقط. لا يتصل بالطوارئ ولا يرسل موقعك تلقائيًا.','In-app organizer alert only. Does not call emergency services or automatically share location.')}</small>
      <VoiceRequest {...{tr,lang,busy,act}}/>
      <details><summary>{tr('الرسائل والبلاغات','Chat and reports')} · {data.messages?.length||0}</summary><Thread {...props} person={data}/></details>
      {data.messages?.length>0 && <p aria-live="polite">{data.messages.at(-1).body} · {data.messages.at(-1).stage}</p>}
      <details><summary>{tr('مساعد الرحلة','Trip assistant')}</summary>
        <form onSubmit={e=>setReply(answer(fields(e).question,data,c,tr))}>
          <input name="question" required placeholder={tr('وين فندقي؟','Where is my hotel?')} maxLength={200}/>
          <button>{tr('اسأل عن رحلتك','Ask about this trip')}</button>
        </form>
        <div className="ng-grid">{[['hotel',c.hotel],['bus',c.bus],['meeting',c.meeting],['attendance',c.present]].map(([intent,title])=>
          <button key={intent} className="ng-secondary" onClick={()=>setReply(answer(intent,data,c,tr))}>{title}</button>)}</div>
        <p role="status" style={{whiteSpace:'pre-wrap'}}>{reply}</p>
      </details>
      <details><summary>{tr('التعرف على معالم المدينة','Identify Madinah landmarks')}</summary>
        <small>{tr('مقارنة تقريبية بعشرة معالم. أرسل صورة للمعلم فقط دون وجوه. النتيجة لا تحدد موقعك.','Approximate match against ten landmarks. Avoid faces. This is not GPS.')}</small>
        <form onSubmit={e=>{e.preventDefault();const file=new FormData(e.currentTarget);setMatch('');run(async()=>{
          const r=await identify(file);
          setMatch(r.match?tr('معلم محتمل · ','Possible match · ')+r.match[lang==='ar'?'name_ar':'name_en']:tr('تعذر تحديد المعلم بثقة.','No confident match.'));
        });}}>
          <input required name="image" type="file" accept="image/jpeg,image/png" capture="environment"/>
          <button disabled={busy}>{tr('تحليل الصورة','Check photo')}</button>
        </form><p role="status">{match}</p>
      </details>
    </section>
    <section className="ng-panel">
      <Trips {...props}/>
      {!!points.length && <MapView {...{points,tr}}/>}
      <Broadcast {...{post,tr}} onLive={props.setLive}/>
      <small>{tr('التذكيرات تظهر هنا خلال ١٥ دقيقة قبل الموعد أثناء فتح الصفحة.','Reminders appear here within 15 minutes of scheduled events while open.')}</small>
      <button disabled={busy} className="ng-secondary" onClick={()=>run(()=>saveCard(data))}>{tr('تنزيل بطاقتي دون إنترنت','Download offline card')}</button>
      <small>{tr('تحتوي الصورة على رمز الحضور والفندق. احتفظ بها لنفسك.','Keep the saved image private. It includes your check-in code and hotel.')}</small>
      <details><summary>{tr('تقييم خدمات الحملة','Rate your trip')} · {data.stars||'—'} ★</summary>
        <form onSubmit={e=>act('participant/rate',fields(e))}>
          <select name="stars" aria-label={tr('النجوم','Stars')} defaultValue={data.stars||5}>{[5,4,3,2,1].map(n=><option value={n} key={n}>{'★'.repeat(n)}</option>)}</select>
          <input name="note" maxLength={300} defaultValue={data.note||''} placeholder={tr('تعليق يظهر مع اسمك للمالك','Feedback visible with your name')}/>
          <button disabled={busy}>{tr('حفظ التقييم','Save review')}</button>
        </form>
      </details>
    </section>
  </>;
}

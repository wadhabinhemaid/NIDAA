import {useState} from 'react';
import {fields,MapView,Thread,Trips} from './HubTools.jsx';

export function metrics(members){
  const reviews=members.filter(m=>m.stars);
  const cases=members.flatMap(m=>(m.messages||[]).filter(x=>x.stage && x.stage!=='resolved').map(x=>({...x,member:m})));
  const present=members.filter(m=>m.present).length;
  return {reviews,cases,present,percent:members.length?Math.round(100*present/members.length):0,
    average:reviews.length?(reviews.reduce((n,m)=>n+m.stars,0)/reviews.length).toFixed(1):'—'};
}

export default function OwnerHub(props){
  const {data,tr,act,post,fmt,busy,download}=props;
  const {group,members,vehicles=[],zone}=data;
  const [card,setCard]=useState('');
  const [filter,setFilter]=useState('');
  const [open,setOpen]=useState(false);
  const member=members.find(m=>m.card===card);
  const {reviews,cases,present,percent,average}=metrics(members);
  const points=[...members.filter(m=>m.position).map(m=>({...m.position,outside:m.outside,label:m.alias+' · '+fmt(m.position.sent)})),
    ...vehicles.filter(v=>v.position).map(v=>({...v.position,label:'🚌 '+v.bus,bus:true}))];
  const outside=members.filter(m=>m.outside);
  const alerts=[...cases].sort((a,b)=>Number(b.kind==='sos')-Number(a.kind==='sos'));
  const stats=[[tr('نسبة الحضور','Attendance'),members.length?percent+'%':'—'],[tr('بلاغات مفتوحة','Open cases'),cases.length],
    [tr('خارج النطاق','Outside area'),outside.length],[tr('رضا الأعضاء','Satisfaction'),average+' / 5']];
  return <>
    <section className="ng-panel">
      <h2>{tr('مركز العمليات','Operations')}</h2>
      <div className="ng-grid">{stats.map(([k,v])=><div className="ng-plan" key={k}><small>{k}</small><strong dir="ltr">{v}</strong></div>)}</div>
      <small>{present} / {members.length} · {tr('التقييمات','Ratings')} {reviews.length}</small>
      {!!(alerts.length+outside.length) && <div role="alert" className="hub-stack">
        {alerts.map(x=><button className="ng-secondary" key={x.id} onClick={()=>{setCard(x.member.card);setOpen(true);}}>
          {x.kind==='sos'?'SOS':tr('بلاغ','Case')} · {x.member.alias} · {x.member.supervisor} · {x.body} · {fmt(x.sent)}
        </button>)}
        {outside.map(m=><p key={m.card}>{tr('آخر موقع خارج النطاق','Last position outside area')} · {m.alias} · {fmt(m.position.sent)}</p>)}
      </div>}
      <details open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary>{tr('المحادثات والبلاغات والمشرفون','Chats, cases and supervisors')} · {members.reduce((n,m)=>n+(m.messages?.length||0),0)}</summary>
        <div className="hub-stack">
          <select aria-label={tr('المشرف','Supervisor')} value={filter} onChange={e=>{setFilter(e.target.value);setCard('');}}>
            <option value="">{tr('جميع المشرفين','All supervisors')}</option>
            {[...new Set(members.map(m=>m.supervisor).filter(Boolean))].map(s=><option key={s}>{s}</option>)}
          </select>
          <select value={card} aria-label={tr('العضو','Member')} onChange={e=>setCard(e.target.value)}>
            <option value="">{tr('اختر عضوًا','Select member')}</option>
            {members.filter(m=>!filter||filter===m.supervisor||m.card===card).map(m=><option key={m.card} value={m.card}>{m.alias} · {m.messages?.length||0} ✉</option>)}
          </select>
          {member && <div key={card} className="hub-stack">
            <form key={JSON.stringify([member.supervisor,member.bus])} onSubmit={e=>act('hub/assign',{card,...fields(e)})}>
              <label>{tr('اسم المشرف المسؤول','Assigned supervisor')}<input name="supervisor" maxLength={60} defaultValue={member.supervisor||''}/></label>
              <select aria-label={tr('الحافلة','Bus')} name="bus" defaultValue={member.bus||''}><option value="">{tr('الأساسية','Default')} · {group.bus}</option>{vehicles.map(v=><option key={v.bus}>{v.bus}</option>)}</select>
              <button disabled={busy}>{tr('حفظ التوزيع','Save assignment')}</button>
            </form>
            <Thread {...props} person={member} owner/>
          </div>}
        </div>
      </details>
    </section>
    <section className="ng-panel">
      <h2>{tr('خريطة الحملة','Campaign map')}</h2>
      <small>{tr('الأخضر للأعضاء، الأحمر خارج النطاق، الأزرق للحافلات. المواقع بموافقة أصحابها. تحديث كل ١٢ ثانية.','Green members, red outside, blue buses. Shared positions refresh every 12 seconds.')}</small>
      <MapView {...{points,zone,tr}}/>
      <details><summary>{tr('تنبيهات النطاق','Area alerts')} · {zone?zone.radius+' m':tr('غير مفعلة','Off')}</summary>
        <form key={JSON.stringify(zone)} onSubmit={e=>act('hub/zone',fields(e))}>
          {[['lat','خط العرض','Latitude',90],['lng','خط الطول','Longitude',180],['radius','نصف القطر بالمتر','Radius (m)',50000]].map(([k,a,b,max])=>
            <label key={k}>{tr(a,b)}<input type="number" name={k} required min={k==='radius'?50:-max} max={max} step={k==='radius'?1:'any'} defaultValue={zone?.[k]}/></label>)}
          <button disabled={busy}>{tr('تفعيل التنبيه','Enable alerts')}</button>
          {zone && <button type="button" className="ng-secondary" disabled={busy} onClick={()=>act('hub/clear-zone',{})}>{tr('إلغاء النطاق','Clear zone')}</button>}
        </form>
      </details>
      <details><summary>{tr('إدارة الحافلات','Manage buses')} · {vehicles.length}</summary>
        <div className="hub-stack"><Trips {...props} owner/>
          <form onSubmit={e=>{const form=e.currentTarget;act('hub/vehicle',fields(e),()=>form.reset());}}>
            <label>{tr('رقم الحافلة','Bus number')}<input name="bus" required maxLength={40}/></label>
            <label>{tr('موقف الحافلة','Stop')}<input name="stop" required minLength={3} maxLength={180}/></label>
            <label>{tr('الانطلاق بتوقيت السعودية','Departure in Saudi time')}<input name="departure" type="datetime-local" required/></label>
            <button disabled={busy}>{tr('إضافة أو تحديث الحافلة','Add or update bus')}</button>
          </form>
        </div>
      </details>
      <details><summary>{tr('شعار الحملة','Campaign logo')}</summary>
        <form onSubmit={e=>{e.preventDefault();act('hub/logo',new FormData(e.currentTarget));}}>
          <input required type="file" name="image" accept="image/png,image/jpeg"/><button disabled={busy}>{tr('نشر الشعار','Publish logo')}</button>
        </form>
      </details>
      <details><summary>{tr('التقييمات وتقارير الأداء','Reviews and reports')}</summary>
        {reviews.map(m=><p key={m.card}>{m.alias} · {m.stars} ★ {m.note}</p>)}
        <small>{tr('صدّر التقرير قبل إنهاء الحملة. لحفظ PDF اختر حفظ من نافذة الطباعة.','Export before ending the campaign. Select Save as PDF in Print.')}</small>
        <div className="ng-grid"><button onClick={()=>window.print()}>PDF</button><button disabled={busy} onClick={download}>Excel</button></div>
      </details>
    </section>
    <article className="hub-print">
      <h1>{group.company} · {group.group} · {group.season}</h1>
      {stats.map(([k,v])=><p key={k}>{k} · {v}</p>)}
      <table><thead><tr>{['العضو','المشرف','الحافلة','الحضور','التقييم'].map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{members.map(m=><tr key={m.card}>{[m.alias,m.supervisor,m.bus||group.bus,m.present?'✓':'—',m.stars||'—'].map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
      </table>
    </article>
  </>;
}

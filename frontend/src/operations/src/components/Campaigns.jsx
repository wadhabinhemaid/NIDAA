import { useRef, useState } from 'react';
import { useT } from '../i18n.js';
import { Button } from '../ui/index.jsx';
import './campaigns.css';

export function Campaigns({ token }) {
  const {lang} = useT();
  const tr = (ar,en) => lang === 'ar' ? ar : en;
  const dialog = useRef(null);
  const [list,setList] = useState([]);
  const [codes,setCodes] = useState(null);
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState(false);
  const [catalog,setCatalog] = useState(null);
  const [expected,setExpected] = useState('50');
  const [period,setPeriod] = useState('regular');
  const selected=catalog?.[period];
  const plan=Number.isInteger(+expected) && +expected>0 && selected?.plans.find(p=>p.limit>=Number(expected));
  const fields = [
    ['company',tr('شركة العمرة','Operator'),90], ['group',tr('اسم الحملة','Group'),80],
    ['season',tr('الموسم','Season'),50], ['days',tr('مدة التفعيل بالأيام','Days active'),365],
    ['hotel',tr('الفندق والمدينة والعنوان','Hotel, city and address'),180],
    ['meeting',tr('نقطة التجمع والمدينة','Meeting point and city'),180],
    ['bus',tr('رقم الحافلة','Bus number'),40], ['stop',tr('موقف الحافلة والمدينة','Bus stop and city'),180],
  ];
  async function request(path, method='GET', data) {
    const res = await fetch('/api/campaigns/'+path, {method, headers: {Authorization:'Bearer '+token,
      'Content-Type':'application/json'}, body:data ? JSON.stringify(data) : undefined});
    if (!res.ok) throw Error();
    return res.json();
  }
  async function update(action) {
    setBusy(true); setError(false);
    try {
      if (action) await action();
      setList(await request('list'));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    update(async () => {
      setCodes(await request('create','POST',data));
      form.reset();
      setExpected('50'); setPeriod('regular');
    });
  }
  return <>
    <Button size="sm" variant="secondary" onClick={() => {dialog.current.showModal(); update(async()=>setCatalog(await request('plans')));}}>
      {tr('الحملات','Groups')}
    </Button>
    <dialog className="ops-campaign" ref={dialog} onClose={() => {setCodes(null);setList([]);}}>
      <button type="button" style={{float:'inline-end'}} onClick={() => dialog.current.close()}>{tr('إغلاق','Close')}</button>
      <h2>{tr('اشتراكات الحملات الموسمية','Seasonal groups')}</h2>
      <p>{tr('تجربة بلا تحصيل مالي. استخدم بيانات وهمية فقط. تُحذف عند إعادة النشر.','Pilot only. No charges. Use fictitious data. Redeployment clears data.')}</p>
      {error && <p role="alert">{tr('تعذر إتمام العملية. تحقق من البيانات والاتصال.','Check your details and connection.')}</p>}
      {codes ? <section>
        <strong>{tr('احفظ الرمزين قبل الإغلاق. سلّم كل رمز لصاحبه فقط.','Save both codes before closing. Deliver each separately.')}</strong>
        <p>{tr('رمز المعتمرين','Pilgrim invitation')} <code dir="ltr">{codes.invite}</code></p>
        <p>{tr('رمز المشرف الخاص','Private supervisor code')} <code dir="ltr">{codes.leader}</code></p>
        <p>{tr('المعتمر يختار «شخصي» ثم «حملتي وفندقي». المشرف يختار «أعمال» ويدخل رمزه الخاص.','Pilgrims choose Personal, then My group & hotel. Supervisors choose Business and enter their private code.')}</p>
        <button onClick={() => setCodes(null)}>{tr('حفظت الرمزين','I saved both codes')}</button>
      </section> : <form onSubmit={create}>
        {fields.map(([name,label,max]) => <label key={name}>{label}
          <input required name={name} {...(name==='days' ? {type:'number',min:1,max,defaultValue:30} : {maxLength:max,minLength:name==='group'||name==='season'?1:name==='company'?2:3})}/>
        </label>)}
        <label>{tr('عدد الأعضاء المتوقع','Expected members')}<input name="expected" required min="1" max="1000" type="number" value={expected} onChange={e=>setExpected(e.target.value)}/></label>
        <label>{tr('فترة التسعير','Pricing season')}<select name="period" value={period} onChange={e=>setPeriod(e.target.value)}>
          {Object.entries(catalog||{}).map(([id,s])=><option key={id} value={id}>{s[lang]} (+{s.percent}%)</option>)}
        </select></label>
        {plan && <output style={{gridColumn:'1/-1'}} aria-live="polite">
          <strong>{plan[lang]} · {tr('حتى','Up to')} {plan.limit} {tr('عضو','members')}</strong>
          <div>{tr('الأساسي','Base')} {plan.base} + {tr('الذروة','Peak')} {plan.total-plan.base} = {plan.total} {tr('ر.س للموسم','SAR per season')}</div>
        </output>}
        <button disabled={busy || !plan}>{tr('تفعيل حملة تجريبية','Activate pilot group')}</button>
      </form>}
      <h3>{tr('الحملات النشطة','Active groups')} · {list.length}</h3>
      {list.map(c => <section key={c.id}>
        <strong>{c.company} · {c.group}</strong>
        <p>{c.plan[lang]} · {catalog?.[c.period]?.[lang]} · {c.plan.limit} {tr('عضو','members')} · {c.plan.total} {tr('ر.س','SAR')}</p>
        <p>{c.season} · {tr('حتى','Until')} {new Date(c.expires*1000).toLocaleDateString(lang)}</p>
        <p>{c.hotel} · {c.meeting}</p>
        <button disabled={busy} onClick={() => {
          if (window.confirm(tr('حذف الحملة وجميع حالاتها وإلغاء الرموز؟','Delete group, all check-ins and revoke codes?')))
            update(async () => {await request('close/'+c.id,'DELETE'); if(codes?.id===c.id)setCodes(null);});
        }}>{tr('إنهاء الاشتراك','End pilot')}</button>
      </section>)}
    </dialog>
  </>;
}

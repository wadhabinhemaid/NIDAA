import {useState} from 'react';

export function Portfolio({data,tr,fmt,busy,select,update,lang}) {
  const {group,current=[],past=[]}=data;
  const [history,setHistory]=useState(false);
  const l=lang==='ar'?'ar':'en';
  const list=history?past:current;
  return <>
    <div className="ng-grid">
      <button aria-pressed={!history} onClick={()=>setHistory(false)}>{tr('الحملات الحالية','Current')} · {current.length}</button>
      <button aria-pressed={history} onClick={()=>setHistory(true)}>{tr('الحملات السابقة','Past')} · {past.length}</button>
    </div>
    {!list.length && <small>{history?tr('لا توجد رحلات سابقة','No previous trips'):tr('اربط حملتك برمز المشرف للبدء','Link a campaign to begin')}</small>}
    {list.map(g=>history?<div className="ng-plan" key={g.id}>
      <strong>{g.company} · {g.group}</strong>{g.season} · {g.plan[l]}
      <small>{tr('انتهت','Ended')} {fmt(g.expires)} · {tr('آخر حضور','Attendance')} {g.present}/{g.total}</small>
    </div>:<button key={g.id} disabled={busy} aria-pressed={group?.id===g.id} onClick={()=>select(g.id)}>
      {g.company} · {g.group} · {g.season} · {g.plan[l]}
    </button>)}
    {group && !history && <>
      <strong>{tr('اشتراك الحملة','Subscription')} · {group.plan[l]} · {group.plan.limit} {tr('عضو','members')}</strong>
      <small>{tr('ينتهي','Expires')} {fmt(group.expires)}</small>
      {group.plan.limit<1000 && <details><summary>{tr('ترقية الاشتراك','Upgrade')}</summary>
        <p>{tr('ترقية تجريبية للموسم الحالي بدون تحصيل. الأسعار تشمل زيادة الموسم.','Pilot upgrade, no payment. Seasonal totals included.')}</p>
        {data.upgrades?.map(({limit,ar,en,total})=>
          <button key={limit} disabled={busy} onClick={()=>{if(confirm(tr('تأكيد الترقية التجريبية؟','Confirm pilot upgrade?')))update('upgrade',{limit},tr('تمت الترقية','Upgraded'));}}>
            {tr(ar,en)} · {limit} {tr('عضو','members')} · {total} {tr('ر.س','SAR')}
          </button>)}
      </details>}
    </>}
  </>;
}

export function MemberEditor({m,tr,fmt,update,busy,activate,invitation,attend}) {
  const p=m.profile||{};
  return <>
    {!m.present && <button disabled={busy} onClick={()=>attend(m.card)}>{tr('تحضير العضو','Mark present')}</button>}
    {m.activated?<small>✓ {tr('الحساب مفعّل','Account active')}</small>:
      <button disabled={busy} className="ng-secondary" onClick={()=>activate(m.card)}>{tr('إصدار رمز تفعيل للعضو','Issue activation code')}</button>}
    {!m.activated && invitation?.card===m.card && <div className="ng-plan">
      <code dir="ltr">{invitation.code}</code>
      <small>{tr('سلّمه لهذا العضو فقط. صالح لمرة واحدة خلال ٢٤ ساعة. إصدار رمز جديد يلغي السابق.','Private, single use within 24 hours. A new code replaces the old one.')}</small>
    </div>}
    {m.position && <>
      <a className="ng-route" href={'https://www.google.com/maps/search/?api=1&query='+m.position.lat+','+m.position.lng} target="_blank" rel="noreferrer">{tr('آخر موقع مشارك','Last shared location')} · {fmt(m.position.sent)} ↗</a>
      <button disabled={busy} className="ng-secondary" onClick={()=>update('forget',{card:m.card},tr('حُذف الموقع','Location deleted'))}>{tr('حذف الموقع','Delete location')}</button>
    </>}
    <details><summary>{tr('البطاقة الشخصية والصحية والسكن','Personal, health and hotel details')}</summary>
      <form key={JSON.stringify(p)} onSubmit={e=>{
        e.preventDefault();
        update('profile',{...Object.fromEntries(new FormData(e.currentTarget)),card:m.card,consent:true},tr('حُفظت البطاقة','Saved'));
      }}>
        <small>{tr('للتجربة فقط. لا تدخل بيانات حقيقية. تظهر البطاقة للعضو وصاحب الحملة.','Fictional data only. Visible to member and owner.')}</small>
        {[['phone','رقم التواصل','Phone',32],['room','الغرفة','Room',30],['hotel','عنوان الفندق أو إحداثياته','Hotel address or coordinates',180],['health','ملاحظات صحية','Health notes',300]].map(([name,ar,en,max])=>
          <label key={name}>{tr(ar,en)}<input name={name} defaultValue={p[name]||''} maxLength={max}/></label>)}
        <label><input type="checkbox" required/> {tr('حصلت على موافقة العضو على حفظ هذه البيانات.','Member consent obtained.')}</label>
        <button disabled={busy}>{tr('حفظ البطاقة','Save card')}</button>
        {p.card && <button type="button" disabled={busy} className="ng-secondary" onClick={()=>update('profile',{card:m.card,consent:false},tr('حُذفت التفاصيل','Details deleted'))}>{tr('حذف التفاصيل','Remove details')}</button>}
      </form>
    </details>
  </>;
}

export function TripCard({data,c,tr,fmt,busy,update,locate,label,live}) {
  const {profile:p={},shared,agenda,card,alias,qr,present,status}=data;
  return <>
    <article className="ng-panel">
      <h2>{tr('أجندة الرحلة','Trip agenda')}</h2>
      <p style={{whiteSpace:'pre-wrap'}}>{agenda||tr('لم ينشر المشرف البرنامج بعد.','No itinerary yet.')}</p>
    </article>
    <article className="ng-panel">
      <h2>{c.card} · {alias}</h2>
      <div className="ng-identity"><div><code dir="ltr">{card}</code>
        <small>{present?'✓ '+c.present+' · '+fmt(present):c.pending}</small></div>
        <img width="144" height="144" alt="QR" src={'data:image/png;base64,'+qr}/></div>
      {p.room && <p>{tr('الغرفة','Room')} · {p.room}</p>}
      {p.phone && <p>{tr('التواصل','Phone')} · <bdi>{p.phone}</bdi></p>}
      {p.health && <details><summary>{tr('البطاقة الصحية','Health card')}</summary><p>{p.health}</p></details>}
    </article>
    <article className="ng-panel">
      <h2>{c.switch} · {label(status)}</h2>
      <small>{tr('يرى المشرف حالتك. تغييرها لا يرسل بلاغ طوارئ.','Your organizer sees your status. This does not call emergency services.')}</small>
      <div className="ng-grid">{['together','returning','hotel','separated'].map(s=>
        <button key={s} disabled={busy} aria-pressed={status===s} onClick={()=>update('participant/status',{status:s},label(s))}>{label(s)}</button>)}</div>
      {!live && <><small>{tr('مشاركة اختيارية لمرة واحدة مع صاحب الحملة. يختفي الموقع بعد ساعة.','Optional one-time location sharing with your organizer for one hour.')}</small>
      <button disabled={busy} onClick={locate}>{tr('مشاركة موقعي الآن','Share my location now')}</button>
      {shared && <button disabled={busy} className="ng-secondary" onClick={()=>update('participant/stop',{},tr('حُذف الموقع','Location deleted'))}>{tr('حذف موقعي المشارك','Delete shared location')} · {fmt(shared)}</button>}</>}
    </article>
  </>;
}

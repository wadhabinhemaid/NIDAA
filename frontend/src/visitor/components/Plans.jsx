import {useState,useEffect} from 'react';

export default function Plans({lang,active,used,credential}) {
  const [catalog,setCatalog]=useState(null);
  const [count,setCount]=useState(String(active?.expected || 50));
  const [period,setPeriod]=useState(active?.period || 'regular');
  const [reload,setReload]=useState(0);
  const ar=lang==='ar', l=ar?'ar':'en', tr=(a,b)=>ar?a:b;
  const money=n=>new Intl.NumberFormat(l,{maximumFractionDigits:2}).format(n)+tr(' ر.س',' SAR');
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch('/api/campaigns/plans',{signal:ctrl.signal,redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+credential}}).then(r=>{
      if(!r.ok)throw Error();
      return r.json();
    }).then(setCatalog).catch(()=>{if(!ctrl.signal.aborted)setCatalog(false);});
    return ()=>ctrl.abort();
  },[reload,credential]);
  const season=catalog?.[period];
  const plan=Number.isInteger(+count)&&+count>0&&season?.plans.find(p=>+count<=p.limit);
  return <section className="ng-panel" lang={l} dir={ar?'rtl':'ltr'}>
    <h2>{tr('باقات الحملات الموسمية','Seasonal packages')}</h2>
    <small>{tr('أسعار تجريبية لكل حملة لموسم واحد. لا يتم تحصيل أي مبلغ.','Illustrative prices per group for one season. No payment is taken.')}</small>
    {active && <strong>{tr('الباقة الحالية','Active plan')} · {active.plan[l]} · {used} / {active.plan.limit}</strong>}
    {catalog===false && <button onClick={()=>{setCatalog(null);setReload(v=>v+1);}}>{tr('إعادة تحميل الباقات','Reload plans')}</button>}
    {catalog===null && <p>…</p>}
    {season && <>
      <div className="ng-grid">
        <label>{tr('عدد الأعضاء','Members')}<input type="number" min="1" max="1000" value={count} onChange={e=>setCount(e.target.value)}/></label>
        <label>{tr('الموسم','Season')}<select value={period} onChange={e=>setPeriod(e.target.value)}>
          {Object.entries(catalog).map(([key,s])=><option value={key} key={key}>{s[l]} (+{s.percent}%)</option>)}
        </select></label>
      </div>
      <div className="ng-grid">{season.plans.map(p=><div className="ng-plan" key={p.limit} data-best={p===plan}>
        <strong>{p[l]}</strong><small>{tr('حتى','Up to')} {p.limit} {tr('عضو','members')}</small>
        <b>{money(p.total)}</b>{p===plan && <small>✓ {tr('الأنسب لحملتك','Recommended')}</small>}
      </div>)}</div>
      <div aria-live="polite">{plan ? <>
        <p>{tr('السعر الأساسي','Base price')} · {money(plan.base)}</p>
        <p>{tr('رسوم الذروة','Peak fee')} ({season.percent}%) · {money(plan.total-plan.base)}</p>
        <strong>{tr('إجمالي الموسم','Season total')} · {money(plan.total)}</strong>
        <small>{tr('متوسط تكلفة العضو','Average per member')} · {money(plan.total/Number(count))}</small>
        <small>{tr('للتفعيل اطلب من موظف نداء تسجيل العدد والموسم في لوحة الحملات.','Ask NIDAA staff to activate this headcount and season in the groups dashboard.')}</small>
      </> : tr('أدخل عددًا صحيحًا من ١ إلى ١٠٠٠.','Enter a whole number from 1 to 1,000.')}</div>
    </>}
  </section>;
}

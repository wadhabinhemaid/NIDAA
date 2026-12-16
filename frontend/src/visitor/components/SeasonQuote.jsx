import { useState } from 'react';

export function estimate([count,price,unit,fixed]) {
  const margin = price - unit;
  return [count * price, count * unit + fixed, count * margin - fixed,
    margin > 0 ? Math.ceil(fixed / margin) : fixed === 0 && margin === 0 ? 0 : null];
}

export default function SeasonQuote({lang, title}) {
  const ar=lang==='ar';
  const [values,setValues]=useState(['','','','']);
  const labels=ar ? ['عدد المعتمرين','سعر المعتمر للموسم','تكلفة المعتمر','التكاليف الثابتة للموسم']
    : ['Pilgrims','Season price per pilgrim','Cost per pilgrim','Fixed seasonal costs'];
  const results=ar ? ['الإيراد','التكلفة','الربح قبل الضريبة','عدد المعتمرين للتعادل']
    : ['Revenue','Cost','Pre-tax profit','Break-even pilgrims'];
  const valid=values.every((v,i)=>v!=='' && +v>=0 && +v<=1e8 && (i || (+v>0 && Number.isInteger(+v))));
  const format=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  return <details className="ng-panel" dir={ar?'rtl':'ltr'} lang={ar?'ar':'en'}>
    <summary>{title} · {ar?'حاسبة الموسم':'Season calculator'}</summary>
    <p>{ar?'تقدير بالريال السعودي حسب مدخلاتك، بدون دفع أو حفظ.':'Estimate in SAR using your own assumptions. No payment or storage.'}</p>
    <div className="ng-grid">
      {labels.map((label,i)=><label key={i}>{label}
        <input type="number" min={i?0:1} max="100000000" step={i?'.01':'1'} value={values[i]}
          onChange={e=>setValues(values.map((v,j)=>i===j?e.target.value:v))}/>
      </label>)}
    </div>
    {valid && <output aria-live="polite">{estimate(values.map(Number)).map((v,i)=>
      <p key={i}>{results[i]} · <strong>{v===null?(ar?'غير ممكن بهذه الأسعار':'Not attainable'):format.format(v)}</strong></p>)}</output>}
  </details>;
}

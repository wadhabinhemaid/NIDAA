import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import TripPicker from './TripPicker.jsx';
vi.mock('../state/VisitorContext.jsx',()=>({useVisitor:()=>({lang:'ar'})}));
it('compares four demo trips, totals travelers, restores and clears a choice without a purchase',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('fetch',vi.fn());
  const el=document.createElement('div');
  const root=createRoot(el);
  const click=selector=>act(()=>el.querySelector(selector).click());
  try {
    act(()=>root.render(<TripPicker/>));
    click('.trip-toggle');
    expect(el.querySelectorAll('article')).toHaveLength(4);
    const select=el.querySelector('select');
    act(()=>{select.value='3';select.dispatchEvent(new Event('change',{bubbles:true}));});
    click('article button');
    const price=new Intl.NumberFormat('ar',{style:'currency',currency:'SAR',maximumFractionDigits:0}).format(2070);
    expect(el.textContent).toContain(price);
    act(()=>root.render(<TripPicker key="saved" compact/>));
    expect(el.textContent).toContain('ساحة النخيل');
    click('.trip-toggle');
    click('article:last-child button');
    expect(el.textContent).toContain('رواق الصفوة');
    click('.trip-summary button');
    expect(el.textContent).toBe('');
    expect(fetch).not.toHaveBeenCalled();
  }finally{act(()=>root.unmount());localStorage.removeItem('nidaa.demo.trip');vi.unstubAllGlobals();}
});

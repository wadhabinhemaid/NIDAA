import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it,expect,vi,afterEach } from 'vitest';
import GroupScreen, { noticeTime } from './GroupScreen.jsx';
import copy from '../i18n/group.json';
import { estimate } from '../components/SeasonQuote.jsx';
vi.mock('../components/Shell.jsx',()=>({default:({children})=>children}));
vi.mock('../state/VisitorContext.jsx',()=>({useVisitor:()=>({lang:'ar',t:k=>k})}));
const el=document.createElement('div');
it('keeps supervisor controls and package prices out of the visitor flow',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  sessionStorage.setItem('nidaa.group.v1','leader:legacy');
  const plans=[{limit:50,total:300,base:250,ar:'بداية'},{limit:150,total:720,base:600,ar:'نمو'}];
  vi.stubGlobal('fetch',vi.fn(async url=>({ok:true,json:async()=>url.endsWith('/roster')?
    {username:'demo',members:[],group:null}:{regular:{ar:'تجربة',plans,percent:20}}})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen key="personal"/>));
  expect(el.textContent).toContain(copy.ar.invite);
  expect(el.textContent).not.toContain(copy.ar.leader);
  expect(fetch).not.toHaveBeenCalled();
  sessionStorage.setItem('nidaa.group.v1','resume:private');
  await act(async()=>root.render(<GroupScreen key="business" business/>));
  expect(el.textContent).toContain(copy.ar.leader);
  expect(el.textContent).not.toContain(copy.ar.invite);
  expect(el.textContent).toContain('إنشاء حساب');
  expect(el.textContent).toContain('تسجيل الدخول');
  expect(el.textContent).not.toContain('باقات الحملات');
  expect(el.textContent).not.toContain('حاسبة الموسم');
  expect(fetch).not.toHaveBeenCalled();
  sessionStorage.setItem('nidaa.business.v1','leader:test');
  await act(async()=>root.render(<GroupScreen key="signed" business/>));
  expect(el.querySelector('[data-best=true]').textContent).toContain('بداية');
  expect(fetch.mock.calls[1][0]).toBe('/api/campaigns/plans');
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test');
  await act(async()=>[...el.querySelectorAll('button')].find(b=>b.textContent===copy.ar.logout).click());
  expect(el.textContent).not.toContain('باقات الحملات');
});
let root;
const group={company:'Test',group:'A',season:'Pilot',meeting:'Gate 2',hotel:'My hotel',stop:'Central stop',bus:'B7',
  notice:{kind:'bus',minutes:15}, sent:Date.UTC(2026,0,1,12)/1000};
afterEach(()=>{
  if(root)act(()=>root.unmount());
  root=null;
  sessionStorage.clear();vi.unstubAllGlobals();
});
it('calculates a seasonal quote without promising a profit',()=>{
  expect(estimate([20,10,4,60])).toEqual([200,140,60,10]);
  expect(estimate([10,2,3,40])[3]).toBeNull();
});
it('renders translated alerts with Saudi time in all nine locales',()=>{
  expect(Object.keys(copy)).toHaveLength(9);
  for(const [lang,labels] of Object.entries(copy)){
    expect(Object.keys(labels)).toEqual(Object.keys(copy.ar));
    expect(labels.notice).toBeTruthy();
    expect(noticeTime(group,lang)).toBeTruthy();
  }
  expect(noticeTime(group,'en')).toContain('3:15');
});
it('restores a member card, offers three routes and sends only the chosen status',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  sessionStorage.setItem('nidaa.group.v1','resume:test');
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({group,alias:'PilotA',card:'ABC1234567',qr:'abc',status:'joined',updated:group.sent})})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen/>));
  expect(el.textContent).toContain('ABC1234567');
  expect(el.textContent).toContain(copy.ar.notice);
  expect([...el.querySelectorAll('a')].map(a=>new URL(a.href).searchParams.get('destination'))).toEqual([group.hotel,group.stop,group.meeting]);
  await act(async()=>[...el.querySelectorAll('button')].find(b=>b.textContent===copy.ar.returning).click());
  expect(fetch).toHaveBeenCalledWith('/api/campaigns/check',expect.objectContaining({body:'{"status":"returning"}'}));
});

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it,expect,vi,afterEach } from 'vitest';
import GroupScreen, { noticeTime } from './GroupScreen.jsx';
import copy from '../i18n/group.json';
import { estimate } from '../components/SeasonQuote.jsx';
vi.mock('../components/OwnerShell.jsx',()=>({default:({children})=>children}));
vi.mock('../state/VisitorContext.jsx',()=>({useVisitor:()=>({lang:'ar',t:k=>k})}));
const el=document.createElement('div');
it('offers immediate role selection and hides pricing until authenticated',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  sessionStorage.setItem('nidaa.group.v1','leader:legacy');
  const plans=[{limit:50,total:300,base:250,ar:'بداية'},{limit:150,total:720,base:600,ar:'نمو'}];
  vi.stubGlobal('fetch',vi.fn(async url=>({ok:true,json:async()=>url.endsWith('/roster')?
    {username:'demo',members:[],group:null}:{regular:{ar:'تجربة',plans,percent:20}}})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen key="personal"/>));
  expect(el.textContent).toContain('صاحب الحملة');
  expect(el.textContent).not.toContain('شخصي');
  expect(el.textContent).toContain('عضو الحملة');
  expect(el.textContent).not.toContain(copy.ar.invite);
  expect(el.textContent).not.toContain('إنشاء حساب');
  expect(el.textContent).not.toContain('تسجيل الدخول');
  expect(el.textContent).not.toContain('باقات الحملات');
  expect(el.textContent).not.toContain('حاسبة الموسم');
  expect(fetch).not.toHaveBeenCalled();
  sessionStorage.setItem('nidaa.trip.v3','leader:test');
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
it('opens the owner roster with attendance and QR controls',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  sessionStorage.setItem('nidaa.trip.v3','leader:test');
  group.plan={ar:'نمو',limit:150};
  vi.stubGlobal('fetch',vi.fn(async url=>({ok:true,json:async()=>url.endsWith('roster')?
    {group,members:[{alias:'Test A',card:'ABC1234567',status:'joined',updated:group.sent}]}:
    url.endsWith('/card')?{qr:'abc'}:{}})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen/>));
  expect(el.textContent).toContain('إضافة معتمر');
  expect(el.textContent).toContain('Test A');
  expect(el.textContent).not.toContain(copy.ar.invite);
  expect(el.querySelectorAll('a')).toHaveLength(3);
  await act(async()=>[...el.querySelectorAll('button')].find(b=>b.textContent.includes('QR')).click());
  expect(el.textContent).toContain('ABC1234567');
});
it('shows the member only their own hotel, agenda, QR and status controls',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  sessionStorage.setItem('nidaa.trip.v3','member:test');
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({group,alias:'M1',card:'AA12345678',
    profile:{hotel:'Special Hotel',room:'A5'},agenda:'Breakfast 08:00',status:'joined',qr:'abc'})})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen/>));
  expect(fetch.mock.calls[0][0]).toBe('/api/campaigns/participant/trip');
  for(const s of ['Special Hotel','Breakfast 08:00','AA12345678','A5','مشاركة موقعي الآن'])expect(el.textContent).toContain(s);
  expect(el.querySelector('a').href).toContain('Special+Hotel');
  expect(el.textContent).not.toContain('إضافة معتمر');
  expect(el.textContent).not.toContain('ترقية الاشتراك');
});
it('enters either preview role without a password and reuses this browser sandbox',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('fetch',vi.fn(async url=>({ok:true,json:async()=>url.includes('/demo/')?
    {session:'preview'}:url.endsWith('roster')?{username:'demo',members:[],group:null}:{}})));
  root=createRoot(el);
  await act(async()=>root.render(<GroupScreen/>));
  const choose=async name=>act(async()=>[...el.querySelectorAll('button')].find(b=>b.textContent===name).click());
  await choose('صاحب الحملة');
  expect(el.querySelector('input[type=password]')).toBeNull();
  await choose('عضو الحملة');
  const calls=fetch.mock.calls.filter(([url])=>url.includes('/demo/'));
  expect(calls.map(x=>x[0])).toEqual(['/api/campaigns/demo/leader','/api/campaigns/demo/member']);
  expect(calls[0][1].headers.Authorization).toBe(calls[1][1].headers.Authorization);
  expect(fetch.mock.calls.some(([url])=>url.endsWith('/participant/trip'))).toBe(true);
});

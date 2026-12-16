import {it,expect,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import L from 'leaflet';
import {MapView,Broadcast} from './HubTools.jsx';
import {metrics} from './OwnerHub.jsx';
import {answer,reminders} from './MemberHub.jsx';
import copy from '../i18n/group.json';

const data={group:{hotel:'A',bus:'B2',stop:'Stop',meeting:'Gate 4'},profile:{hotel:'H1'},agenda:'2027-01-01 12:05 Visit',vehicles:[{bus:'B2',departure:'2027-01-01T12:10'}]};
it('matches nine language requests to assigned trip data',()=>{
  for(const [lang,q] of Object.entries({ar:'وين فندقي',en:'Hotel',tr:'otel',ms:'hotel',id:'hotel',ur:'ہوٹل',bn:'হোটেল',fil:'hotel','pa-Arab-PK':'ہوٹل'}))
    expect(answer(q,data,copy[lang],a=>a)).toContain('H1');
  expect(answer('الحافلة',data,copy.ar,a=>a)).toContain('B2');
});
it('uses Saudi time for visits and departures and ignores past events',()=>{
  expect(reminders(data,copy.ar,Date.parse('2027-01-01T09:00Z'))).toHaveLength(2);
  expect(reminders(data,copy.ar,Date.parse('2027-01-01T09:06Z'))).toHaveLength(1);
  expect(reminders(data,copy.ar,Date.parse('2027-01-01T09:11Z'))).toHaveLength(0);
});
it('counts outstanding reports and submitted reviews only',()=>{
  const result=metrics([{present:12,stars:5,messages:[{stage:'new'},{stage:'resolved'}]},{}]);
  expect(result.average).toBe('5.0');
  expect(result.percent).toBe(50);
  expect(result.cases).toHaveLength(1);
});
it('requires consent to broadcast and cancels geolocation before deletion',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const watchPosition=vi.fn(()=>42),clearWatch=vi.fn(),post=vi.fn(async()=>{});
  vi.stubGlobal('navigator',{geolocation:{watchPosition,clearWatch}});
  vi.stubGlobal('confirm',vi.fn().mockReturnValueOnce(false).mockReturnValue(true));
  const node=document.createElement('div'),root=createRoot(node);
  try{
    await act(async()=>root.render(<Broadcast post={post} tr={a=>a}/>));
    const click=()=>act(async()=>node.querySelector('button').click());
    await click();expect(watchPosition).not.toHaveBeenCalled();
    await click();watchPosition.mock.calls[0][0]({coords:{latitude:24,longitude:39}});
    expect(post).toHaveBeenCalledWith('participant/position',{lat:24,lng:39,consent:true});
    await click();expect(clearWatch).toHaveBeenCalledWith(42);
    expect(post).toHaveBeenLastCalledWith('participant/stop',{});
  }finally{act(()=>root.unmount());vi.unstubAllGlobals();}
});
it('mounts the campaign zone with and without locations and handles a bus-only map',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const svg=L.Browser.svg;
  L.Browser.svg=true;
  const node=document.createElement('div'),root=createRoot(node);
  const zone={lat:24.4683,lng:39.6108,radius:800};
  const point={lat:24.4392,lng:39.6173,label:'Demo'};
  try{
    for(const [area,points] of [[zone,[point]],[zone,[]],[null,[{...point,bus:true}]]]){
      await act(async()=>root.render(<MapView points={points} zone={area} tr={a=>a}/>));
      expect(node.querySelectorAll('.leaflet-map-pane')).toHaveLength(1);
      expect(node.querySelectorAll('.leaflet-overlay-pane svg path')).toHaveLength(points.length+Number(!!area));
    }
  }finally{act(()=>root.unmount());L.Browser.svg=svg;vi.unstubAllGlobals();}
});

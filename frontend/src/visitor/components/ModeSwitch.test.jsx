import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,expect,vi} from 'vitest';
import ModeSwitch from './ModeSwitch.jsx';

const visitor=vi.hoisted(()=>({lang:'ar',route:'home',go:vi.fn()}));
vi.mock('../state/VisitorContext.jsx',()=>({useVisitor:()=>visitor}));
it('keeps both choices available when switching sections',()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const el=document.createElement('div');
  const root=createRoot(el);
  try {
    for (const [route,active,next] of [['home','شخصي','business'],['business','أعمال','home']]){
      visitor.route=route;
      act(()=>root.render(<ModeSwitch/>));
      expect([...el.querySelectorAll('button')].map(b=>b.textContent)).toEqual(['شخصي','أعمال']);
      expect(el.querySelector('[aria-pressed=true]').textContent).toBe(active);
      el.querySelector('[aria-pressed=false]').click();
      expect(visitor.go).toHaveBeenLastCalledWith(next,{replace:true});
    }
  } finally {act(()=>root.unmount());vi.unstubAllGlobals();}
});

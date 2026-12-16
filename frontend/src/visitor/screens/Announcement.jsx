import {useState,useEffect} from 'react';

export default function Announcement({notice,lang,tr}){
  const {message,language="ar"}=notice;
  const [text,setText]=useState('');
  const [state,setState]=useState('');
  const options={sourceLanguage:language.split('-')[0],targetLanguage:lang.split('-')[0]};
  async function translate(valid){
    let engine;
    try{
      engine=await window.Translator.create(options);
      const result=await engine.translate(message);
      if(valid()){setText(result);setState('translated');}
    }catch{if(valid())setState('unavailable');}
    finally{engine?.destroy?.();}
  }
  useEffect(()=>{
    let active=true;
    if(message && lang!==language){
      (async()=>{
        try{
          const available=await window.Translator.availability(options);
          if(!active)return;
          if(available==='available')await translate(()=>active);
          else setState(available==='downloadable'?'download':'unavailable');
        }catch{if(active)setState('unavailable');}
      })();
    }
    return ()=>{active=false;};
  },[lang,message,language]);
  if(!message)return null;
  return <div>
    <p dir="auto">{text||message}</p>
    {text && <details><summary>{tr('ترجمة آلية · عرض الأصل','Machine translation · Original')}</summary><p dir="auto">{message}</p></details>}
    {state==='download' && <button onClick={()=>translate(()=>true)}>{tr('تنزيل لغة الترجمة على الجهاز','Download language on device')}</button>}
    {state==='unavailable' && <small>{tr('النص الإضافي بلغته الأصلية. الترجمة المحلية غير متاحة.','Original note shown. On-device translation unavailable.')}</small>}
  </div>;
}

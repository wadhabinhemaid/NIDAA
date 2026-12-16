import { useState } from 'react';
import { CheckCircle2, Compass, Hotel, Bus, Moon, Utensils } from 'lucide-react';
import { useVisitor } from '../state/VisitorContext.jsx';
import './trips.css';

const offers = [
  { id:'saha', ar:'ساحة النخيل', name:'Palm Court', price:690, nights:3, beds:4, meals:1, transport:0 },
  { id:'safin', ar:'درب السكينة', name:'Serene Path', price:1190, nights:5, beds:3, meals:2, transport:1 },
  { id:'family', ar:'رِفقة الدار', name:'Family Haven', price:1690, nights:6, beds:4, meals:3, transport:1 },
  { id:'suites', ar:'رواق الصفوة', name:'Grand Arcade', price:2490, nights:7, beds:2, meals:3, transport:2 },
];
const translations = {
  ar:'استكشف حملات العمرة|حملات وأسعار افتراضية للتجربة فقط، بدون حجز أو دفع.|للشخص|عدد المسافرين|الليالي|أشخاص بالغرفة|وجبات يوميًا|حافلة مشتركة|حافلة ترددية|سيارة خاصة|اختيار الحملة|اختيارك التجريبي|الإجمالي|إلغاء الاختيار|تغيير الحملة',
  en:'Explore Umrah groups|Fictional offers for practice only. No booking or payment.|per person|Travelers|Nights|Guests per room|Meals per day|Shared bus|Shuttle|Private car|Select group|Your demo selection|Total|Remove selection|Change group',
  tr:'Umre turlarını keşfet|Örnek turlar. Rezervasyon ve ödeme yok.|kişi başı|Yolcu sayısı|Gece|Odada kişi|Günlük öğün|Ortak otobüs|Servis|Özel araç|Tur seç|Deneme seçiminiz|Toplam|Seçimi kaldır|Turu değiştir',
  id:'Jelajahi paket umrah|Simulasi tanpa pemesanan atau pembayaran.|per orang|Jemaah|Malam|Orang per kamar|Makan per hari|Bus bersama|Bus antar jemput|Mobil pribadi|Pilih paket|Pilihan demo|Total|Batalkan pilihan|Ubah paket',
  ms:'Lihat pakej umrah|Simulasi tanpa tempahan atau bayaran.|seorang|Jemaah|Malam|Orang sebilik|Hidangan sehari|Bas bersama|Bas ulang-alik|Kereta persendirian|Pilih pakej|Pilihan demo|Jumlah|Buang pilihan|Tukar pakej',
  ur:'عمرہ پیکیج دیکھیں|صرف فرضی مثالیں۔ بکنگ یا ادائیگی نہیں۔|فی فرد|مسافر|راتیں|فی کمرہ افراد|روزانہ کھانے|مشترکہ بس|شٹل بس|نجی گاڑی|پیکیج چنیں|آپ کا آزمائشی انتخاب|کل|انتخاب ہٹائیں|پیکیج بدلیں',
  bn:'ওমরাহ প্যাকেজ দেখুন|শুধু নমুনা। বুকিং বা পেমেন্ট নেই।|জনপ্রতি|যাত্রী|রাত|প্রতি কক্ষে অতিথি|প্রতিদিন খাবার|যৌথ বাস|শাটল বাস|ব্যক্তিগত গাড়ি|বেছে নিন|নমুনা পছন্দ|মোট|বাতিল|বদলান',
  fil:'Mga grupong Umrah|Halimbawa lang. Walang reserbasyon o bayad.|bawat tao|Biyahedor|Gabi|Tao sa kuwarto|Kain bawat araw|Bus|Shuttle|Pribadong kotse|Piliin|Napiling halimbawa|Kabuuan|Alisin|Baguhin',
  'pa-Arab-PK':'عمرہ پیکج ویکھو|صرف نمونہ۔ بکنگ یا ادائیگی نئیں۔|فی بندہ|مسافر|راتاں|ہر کمرے وچ بندے|روز دے کھانے|سانجھی بس|شٹل بس|نجی گڈی|پیکج چنو|تہاڈی آزمائشی چُون|کُل|چُون ہٹاؤ|پیکج بدلو',
};
const storageKey='nidaa.demo.trip';
function read() {
  try {
    const data=JSON.parse(localStorage.getItem(storageKey));
    if(offers.some(o=>o.id===data?.id) && Number.isInteger(data.people) && data.people>=1 && data.people<=20) return data;
  } catch { /* Storage may be unavailable. */ }
  return null;
}

export default function TripPicker({compact=false}) {
  const {lang}=useVisitor();
  const [selected,setSelected]=useState(read);
  const [open,setOpen]=useState(false);
  const [people,setPeople]=useState(selected?.people || 1);
  const [title,note,per,travelers,nights,beds,meals,bus,shuttle,car,choose,chosen,total,remove,change]=translations[lang].split('|');
  const current=offers.find(o=>o.id===selected?.id);
  const name=o=>lang==='ar'?o.ar:o.name;
  const fmt=new Intl.NumberFormat(lang,{style:'currency',currency:'SAR',maximumFractionDigits:0});
  const save=value=>{
    setSelected(value);
    try { if(value) localStorage.setItem(storageKey,JSON.stringify(value)); else localStorage.removeItem(storageKey); } catch { /* Keep the in-memory selection. */ }
    setOpen(false);
  };
  if(compact && !current) return null;
  return <section className="trip-picker">
    {current && <div className="trip-summary" role="status">
      <strong><CheckCircle2 size={18}/> {chosen} · {name(current)}</strong>
      <p>{travelers} {selected.people} · {total} <bdi>{fmt.format(current.price*selected.people)}</bdi></p>
      <small>{note}</small>
      <button type="button" onClick={()=>save(null)}>{remove}</button>
    </div>}
    <button className="trip-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Compass size={21}/>{current?change:title}<span aria-hidden="true">{open?'−':'+'}</span>
    </button>
    {open && <div className="trip-options">
      <small>{note}</small>
      <label>{travelers}
        <select value={people} onChange={e=>setPeople(Number(e.target.value))}>
          {Array.from({length:20},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
        </select>
      </label>
      <div className="trip-cards">{offers.map(o=><article key={o.id} data-selected={o.id===current?.id}>
        <h3>{name(o)}</h3>
        <div><bdi>{fmt.format(o.price)}</bdi> <small>{per}</small></div>
        <p><Moon size={16}/>{nights} · {o.nights}</p>
        <p><Hotel size={16}/>{beds} · {o.beds}</p>
        <p><Utensils size={16}/>{meals} · {o.meals}</p>
        <p><Bus size={16}/>{[bus,shuttle,car][o.transport]}</p>
        <strong>{total} <bdi>{fmt.format(o.price*people)}</bdi></strong>
        <button type="button" onClick={()=>save({id:o.id,people})}>{choose} · {name(o)}</button>
      </article>)}</div>
    </div>}
  </section>;
}

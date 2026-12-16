import {useState} from 'react';

const labels = {
  ar:['تسجيل الدخول','إنشاء حساب','اسم المستخدم','كلمة المرور','تأكيد كلمة المرور'],
  en:['Sign in','Create account','Username','Password','Confirm password'],
  tr:['Giriş yap','Hesap oluştur','Kullanıcı adı','Şifre','Şifreyi doğrula'],
  id:['Masuk','Buat akun','Nama pengguna','Kata sandi','Konfirmasi kata sandi'],
  ms:['Log masuk','Daftar akaun','Nama pengguna','Kata laluan','Sahkan kata laluan'],
  ur:['لاگ ان','اکاؤنٹ بنائیں','صارف کا نام','پاس ورڈ','پاس ورڈ کی تصدیق'],
  bn:['লগইন','অ্যাকাউন্ট খুলুন','ব্যবহারকারীর নাম','পাসওয়ার্ড','পাসওয়ার্ড নিশ্চিত করুন'],
  fil:['Mag-sign in','Gumawa ng account','Username','Password','Kumpirmahin ang password'],
  'pa-Arab-PK':['لاگ اِن','اکاؤنٹ بناؤ','ورتن والے دا ناں','پاس ورڈ','پاس ورڈ پکا کرو'],
};

export default function BusinessLogin({lang, signIn, member}) {
  const [register,setRegister]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [login,create,user,pass,confirm]=labels[lang];
  const tr=(ar,en)=>lang==='ar'?ar:en;
  const rules=tr('اسم المستخدم من ٣ إلى ٤٨ حرفًا أو رقمًا، ويمكن استخدام . و _ و -','Use 3–48 letters, digits, dots, underscores or hyphens.');
  async function submit(e){
    e.preventDefault();
    if(busy)return;
    const input = new FormData(e.currentTarget);
    const username=input.get('username').trim();
    const password=input.get('password');
    if(register && input.get('confirm')!==password){
      setError(tr('كلمتا المرور غير متطابقتين.','Passwords do not match.'));return;
    }
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/campaigns/'+(member?'participant/':'account/')+(register?'register':'login'),{
        method:'POST',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({username,password,...(member && register?{invitation:input.get('invitation').trim()}:{})})
      });
      if(r.ok){signIn(member?'member':'leader',(await r.json()).session);return;}
      setError(r.status===429?tr('محاولات كثيرة. حاول بعد دقيقة.','Try again in a minute.'):
        r.status===409?tr('الاسم مستخدم. اختر اسمًا آخر.','Choose another username.'):
        r.status===422?rules:member&&register?tr('تحقق من رمز التفعيل وصلاحيته.','Check the activation code.'):tr('تحقق من اسم المستخدم وكلمة المرور.','Check username and password.'));
    }catch{setError(tr('تعذر الاتصال. حاول مرة أخرى.','Connection failed. Try again.'));}
    finally{setBusy(false);}
  }
  return <>
    <div className="ng-panel">
      <div className="ng-grid">
        {[login,create].map((name,i)=><button key={name} aria-pressed={register===!!i} disabled={busy}
          onClick={()=>{setRegister(!!i);setError('');}}>{name}</button>)}
      </div>
      <form key={String(register)} onSubmit={submit}>
        {member && register && <label>{tr('رمز التفعيل من صاحب الحملة','Activation code from your organizer')}<input name="invitation" dir="ltr" required autoComplete="off" maxLength={64}/></label>}
        <label>{user}<input name="username" dir="auto" required autoComplete="username" autoCapitalize="none" minLength={3} maxLength={48}/></label>
        {register && <small>{rules}</small>}
        <label>{pass}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
        {register && <><small>{tr('استخدم ١٢ حرفًا على الأقل وكلمة مرور خاصة بالتجربة. يُحذف الحساب عند إعادة نشر النسخة المؤقتة.','Use at least 12 characters and a demo-only password. Redeployment clears pilot accounts.')}</small>
          <label>{confirm}<input name="confirm" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label></>}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy?'…':register?create:login}</button>
      </form>
    </div>
  </>;
}

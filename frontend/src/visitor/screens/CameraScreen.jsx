import { useEffect, useRef, useState } from 'react';
import { ImageUp, RotateCcw, CameraOff, Check, LocateFixed, LocateOff, Loader2, ArrowRight, FlaskConical, Camera } from 'lucide-react';
import { PrimaryButton, GlassSurface, ErrorState, stagger } from '../../shared/ui/index.js';
import Shell, { StepProgress, DemoNote } from '../components/Shell.jsx';
import { isDemo } from '../services/index.js';
import { useCamera, fileToJpeg, toJpeg } from '../hooks/useCamera.js';
import { useGeolocation } from '../hooks/useGeolocation.js';
import { DEMO_PHOTOS, photoById } from '../demo/photos.js';
import { landmarkById } from '../demo/landmarks.js';
import { setDemo } from '../demo/settings.js';
import { useDemo } from '../state/useDemo.js';
import { useVisitor } from '../state/VisitorContext.jsx';

/** CameraInterface — live rear camera, or labelled demo scenes in the preview; upload always available. */
export default function CameraScreen() {
  const { t, go, draft, patchDraft } = useVisitor();
  const demo = useDemo();
  const camMode = isDemo ? demo.camera : 'device';
  const gpsMode = isDemo ? demo.gps : 'device';
  const cam = useCamera();
  const geo = useGeolocation();
  const fileRef = useRef(null);
  const sceneImg = useRef(null);
  const [scene, setScene] = useState(DEMO_PHOTOS[0].id);
  const [shot, setShot] = useState(null); // { blob, url, demoPhotoId }
  const [fileErr, setFileErr] = useState(null);
  const [gpsState, setGpsState] = useState(draft.gps ? 'on' : 'idle');
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    if (camMode === 'device' && !shot) cam.start(); else cam.stop();
  }, [camMode, !!shot]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = camMode === 'denied' ? 'denied' : camMode === 'simulated' ? 'demo' : cam.status;
  const blocked = !shot && ['denied', 'unavailable', 'error'].includes(status);

  const take = async () => {
    setFlash((n) => n + 1);
    if (status === 'demo') {
      const img = sceneImg.current;
      if (!img?.naturalWidth) return;
      const blob = await toJpeg(img, img.naturalWidth, img.naturalHeight); // canvas, no network
      setShot({ blob, url: URL.createObjectURL(blob), demoPhotoId: scene });
    } else {
      const b = await cam.capture();
      if (b) setShot({ blob: b, url: URL.createObjectURL(b), demoPhotoId: null });
    }
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return; setFileErr(null);
    try { const b = await fileToJpeg(f); setShot({ blob: b, url: URL.createObjectURL(b), demoPhotoId: null }); }
    catch (err) { setFileErr(err.message === 'tooLarge' ? t('imageTooLarge') : t('imageInvalid')); }
  };
  const shareGps = async () => {
    if (gpsMode === 'denied') { setGpsState('denied'); return; }
    if (gpsMode === 'simulated') {
      setGpsState('locating');
      const lm = landmarkById(photoById(scene).landmarkId);
      setTimeout(() => { patchDraft({ gps: { lat: lm.lat - 0.0011, lng: lm.lng + 0.0008, accuracy: 35, demo: true } }); setGpsState('on'); }, 900);
      return;
    }
    setGpsState('locating');
    const p = await geo.request();
    if (p) { patchDraft({ gps: p }); setGpsState('on'); } else setGpsState('denied');
  };
  const usePhoto = () => {
    patchDraft({ image: shot.blob, imageUrl: shot.url, demoPhotoId: shot.demoPhotoId, location: null, confirmedLocation: null, locationDecided: false });
    go('analysis');
  };
  const skip = () => {
    if (draft.gps) { patchDraft({ image: null, imageUrl: null, demoPhotoId: null, location: null, confirmedLocation: null, locationDecided: false }); go('location'); return; }
    patchDraft({ image: null, imageUrl: null, demoPhotoId: null, location: null, confirmedLocation: null, locationDecided: true });
    go(draft.assistance ? 'review' : 'voice');
  };
  const curPhoto = photoById(scene);

  return (
    <Shell showBack nav={false}>
      <section className="v-screen v-cam" aria-labelledby="nd-main-heading">
        <div className="v-screen__head nd-rise" style={stagger(0)}>
          <StepProgress n={2} />
          <h1 id="nd-main-heading" tabIndex={-1} className="v-heading">{t('camTitle')}</h1>
          <p className="v-sub">{t('camSub')}</p>
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={onFile} tabIndex={-1} aria-hidden="true" />

        <div className="v-cam__frame nd-rise" style={stagger(1)} data-mode={status}>
          {!shot && status === 'demo' && <img key={scene} ref={sceneImg} className="v-cam__img v-cam__img--live" src={curPhoto.src} alt={t('demoFeed')} />}
          {!shot && camMode === 'device' && <video ref={cam.videoRef} playsInline muted aria-label={t('camTitle')} />}
          {shot && <img className="v-cam__img v-cam__img--shot" src={shot.url} alt={t('photo')} />}
          {!blocked && (
            <div className="v-cam__hud" aria-hidden="true">
              <div className="v-cam__grid" />
              <div className="v-cam__brackets"><i /><i /><i /><i /></div>
              {!shot && <div className="v-cam__focus" />}
            </div>
          )}
          {!shot && status === 'demo' && <span className="v-cam__tag"><FlaskConical size={13} aria-hidden="true" />{t('demoFeed')}</span>}
          {!shot && status === 'live' && <div className="v-cam__hint">{t('camSub')}</div>}
          {!shot && status === 'starting' && <div className="v-cam__placeholder" role="status">{t('camStarting')}</div>}
          <span key={flash} className={`v-cam__flash ${flash ? 'is-on' : ''}`} aria-hidden="true" />
          {blocked && (
            <div className="v-cam__placeholder">
              <ErrorState icon={CameraOff} title={status === 'denied' ? t('camDeniedTitle') : t('camUnavailable')} message={status === 'denied' ? t('camDeniedMsg') : null}
                actions={[{ label: t('upload'), icon: ImageUp, onClick: () => fileRef.current?.click(), variant: 'gold' }, ...(status === 'denied' && camMode === 'device' ? [{ label: t('retry'), icon: RotateCcw, onClick: cam.start, variant: 'glass' }] : [])]} />
            </div>
          )}
        </div>
        {fileErr && <p className="nd-error-text" role="alert">{fileErr}</p>}

        {!shot && status === 'demo' && (
          <div className="v-scenes nd-rise" style={stagger(2)}>
            <p className="nd-field__label">{t('chooseScene')}</p>
            <div className="v-scenes__row" role="radiogroup" aria-label={t('chooseScene')}>
              {DEMO_PHOTOS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={scene === p.id} className="v-scene" onClick={() => setScene(p.id)}>
                  <img src={p.src} alt="" /><span>{landmarkById(p.landmarkId)?.[document.documentElement.lang === 'ar' ? 'name_ar' : 'name_en']}</span>
                </button>
              ))}
            </div>
            <p className="v-credit">{t('photoBy')}: <a href={curPhoto.url} target="_blank" rel="noreferrer">{curPhoto.author}</a>, {curPhoto.license}, Wikimedia Commons</p>
          </div>
        )}

        {shot ? (
          <div className="v-actions nd-rise">
            <PrimaryButton size="lg" icon={Check} onClick={usePhoto}>{t('usePhoto')}</PrimaryButton>
            <PrimaryButton variant="glass" size="lg" icon={RotateCcw} onClick={() => setShot(null)}>{t('retake')}</PrimaryButton>
          </div>
        ) : !blocked && (
          <GlassSurface pad="none" className="v-cam__bar nd-rise" style={stagger(3)}>
            <PrimaryButton variant="ghost" icon={ImageUp} onClick={() => fileRef.current?.click()}>{t('upload')}</PrimaryButton>
            <button type="button" className="v-shutter" onClick={take} disabled={!(status === 'demo' || status === 'live')} aria-label={t('capture')}><span /></button>
            {isDemo && status === 'demo'
              ? <PrimaryButton variant="ghost" icon={Camera} onClick={() => setDemo({ camera: 'device' })}>{t('useRealCamera')}</PrimaryButton>
              : <span className="v-cam__spacer" aria-hidden="true" />}
          </GlassSurface>
        )}

        {!shot && (
          <>
            <GlassSurface pad="none" className="v-gps nd-rise" style={stagger(4)}>
              <span className="v-gps__icon" data-on={gpsState === 'on'} aria-hidden="true">
                {gpsState === 'locating' ? <Loader2 size={20} className="v-spin" /> : gpsState === 'on' ? <LocateFixed size={20} /> : <LocateOff size={20} />}
              </span>
              <div className="v-gps__text" aria-live="polite">
                <p className="v-gps__title">{gpsState === 'on' ? (draft.gps?.demo ? t('gpsDemo') : t('gpsOn')) : t('gpsTitle')}</p>
                <p className="v-gps__msg">{gpsState === 'denied' ? t('gpsDenied') : gpsState === 'locating' ? t('gpsLocating') : gpsState === 'on' ? <span className="nd-ltr">±{Math.round(draft.gps?.accuracy || 0)} m</span> : t('gpsMsg')}</p>
              </div>
              {gpsState !== 'on' && gpsState !== 'denied' && <PrimaryButton variant="glass" size="sm" onClick={shareGps} loading={gpsState === 'locating'}>{t('gpsAllow')}</PrimaryButton>}
            </GlassSurface>
            <PrimaryButton variant="ghost" iconEnd={ArrowRight} onClick={skip}>{t('skipPhoto')}</PrimaryButton>
            {status === 'demo' && <DemoNote>{t('camPreviewNote')}</DemoNote>}
          </>
        )}
      </section>
    </Shell>
  );
}

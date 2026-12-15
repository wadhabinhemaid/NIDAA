import { useCallback, useEffect, useRef, useState } from 'react';
import { LIMITS } from '../services/contract.js';

/**
 * Rear camera stream. status: idle | starting | live | denied | unavailable | error
 */
export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('idle');

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('unavailable'); return; }
    setStatus('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
      setStatus('live');
    } catch (e) {
      setStatus(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'unavailable' : 'error');
    }
  }, []);

  useEffect(() => stop, [stop]);

  const capture = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    return toJpeg(v, v.videoWidth, v.videoHeight);
  }, []);

  return { videoRef, status, start, stop, capture };
}

/** Downscale + re-encode. Re-encoding through canvas also strips EXIF (incl. embedded GPS). */
export async function toJpeg(source, w, h) {
  const scale = Math.min(1, LIMITS.imageMaxEdge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', LIMITS.imageQuality));
}

export async function fileToJpeg(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('invalid');
  if (file.size > 25 * 1024 * 1024) throw new Error('tooLarge');
  const bmp = await (window.createImageBitmap ? createImageBitmap(file) : loadImg(file));
  const out = await toJpeg(bmp, bmp.width, bmp.height);
  if (out.size > LIMITS.maxFileBytes) throw new Error('tooLarge');
  return out;
}

function loadImg(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

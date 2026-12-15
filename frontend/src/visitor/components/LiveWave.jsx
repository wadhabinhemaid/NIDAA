import { useEffect, useRef } from 'react';
const N = 36;
/** Linear audio waveform. Real analyser amplitude when given; otherwise a labelled simulation. */
export default function LiveWave({ active, analyser, simulated }) {
  const ref = useRef(null);
  useEffect(() => {
    const bars = [...(ref.current?.children || [])];
    if (!active) { bars.forEach((b) => b.style.setProperty('--h', '0.08')); return undefined; }
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let raf; const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      if (data) analyser.getByteFrequencyData(data);
      const env = Math.max(0.08, Math.sin(t * 5.3) * 0.45 + Math.sin(t * 2.1) * 0.3 + 0.3);
      bars.forEach((b, i) => {
        const c = Math.abs(i - N / 2) / (N / 2);
        const v = data ? data[Math.floor((1 - c) * data.length * 0.5)] / 255 : env * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.7 + t * 8))) * (1 - c * 0.6);
        b.style.setProperty('--h', Math.max(0.08, v).toFixed(3));
      });
      raf = requestAnimationFrame(tick);
    };
    if (data || simulated) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, analyser, simulated]);
  return <div className="v-wave" ref={ref} aria-hidden="true">{Array.from({ length: N }, (_, i) => <i key={i} />)}</div>;
}

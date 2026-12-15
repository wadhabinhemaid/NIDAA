import { LIMITS } from '../services/contract.js';

/**
 * Converts any recorded audio Blob (webm/opus, mp4/aac…) into 16 kHz mono 16-bit PCM WAV,
 * which is what the NIDAA backend accepts (≤ 60 s, ≤ 5 MiB → ~1.9 MB at 60 s).
 */
export async function toWav(blob, sampleRate = LIMITS.wavSampleRate) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const seconds = Math.min(decoded.duration, LIMITS.maxAudioSeconds);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new OAC(1, Math.ceil(seconds * sampleRate), sampleRate);
    const src = off.createBufferSource();
    src.buffer = decoded; src.connect(off.destination); src.start(0);
    const rendered = await off.startRendering();
    return encodeWav(rendered.getChannelData(0), sampleRate);
  } finally { ctx.close?.(); }
}

export function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0, o = 44; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

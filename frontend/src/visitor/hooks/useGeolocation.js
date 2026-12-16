import { useCallback, useState } from 'react';

/** One browser permission check per request. No continuous location tracking. */
export function useGeolocation() {
  const [status, setStatus] = useState('idle');
  const [position, setPosition] = useState(null);

  const request = useCallback(() => new Promise((resolve) => {
    if (!navigator.geolocation) { setStatus('unavailable'); resolve(null); return; }
    setStatus('locating');
    try {
      navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        setPosition(pos); setStatus('granted'); resolve(pos);
      },
      (e) => { setStatus(e.code === 1 ? 'denied' : 'unavailable'); resolve(null); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
      );
    } catch {
      setStatus('unavailable'); resolve(null);
    }
  }), []);

  const clear = useCallback(() => { setPosition(null); setStatus('idle'); }, []);
  return { status, position, request, clear };
}

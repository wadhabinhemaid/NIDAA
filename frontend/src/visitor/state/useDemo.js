import { useEffect, useState } from 'react';
import { getDemo, subscribeDemo } from '../demo/settings.js';
export function useDemo() {
  const [s, set] = useState(getDemo);
  useEffect(() => subscribeDemo(set), []);
  return s;
}

import { mapPlacement } from './reports.js';

// Fixed grid, roughly 200 metres per side in Madinah. Suppress sparse cells.
export function density(reports) {
  const cells = new Map();
  for (const r of reports) {
    if (!mapPlacement(r)) continue;
    const x = Math.floor(r.location.lat * 500);
    const y = Math.floor(r.location.lng * 500);
    const key = x + ',' + y;
    if (!cells.has(key)) cells.set(key, { center: [(x + .5) / 500, (y + .5) / 500], count: 0 });
    cells.get(key).count++;
  }
  return [...cells.values()].filter(c => c.count >= 3).sort((a,b) => b.count - a.count);
}

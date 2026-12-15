// Screen-space clustering for map markers. Groups points closer than `radius` pixels at the
// current zoom. Cluster positions are the mean of real report coordinates; individual reports
// are never moved, so nothing is placed by guessing.

/** items: [{id, x, y, ...}] in pixels. Returns [{items, x, y}] (greedy, input-order stable). */
export function clusterByPixels(items, radius = 40) {
  const clusters = [];
  for (const it of items) {
    const c = clusters.find((k) => Math.hypot(k.x - it.x, k.y - it.y) <= radius);
    if (c) {
      c.items.push(it);
      c.x = c.items.reduce((s, i) => s + i.x, 0) / c.items.length;
      c.y = c.items.reduce((s, i) => s + i.y, 0) / c.items.length;
    } else {
      clusters.push({ items: [it], x: it.x, y: it.y });
    }
  }
  return clusters;
}

/** Highest priority in a group, for the cluster color. */
export function topPriority(priorities) {
  if (priorities.includes('urgent')) return 'urgent';
  if (priorities.includes('high')) return 'high';
  return 'normal';
}

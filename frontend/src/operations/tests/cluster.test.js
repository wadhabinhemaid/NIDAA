import { describe, it, expect } from 'vitest';
import { clusterByPixels, topPriority } from '../src/lib/cluster.js';

const pt = (id, x, y) => ({ id, x, y });

describe('clusterByPixels', () => {
  it('groups points within the radius and keeps far points alone', () => {
    const groups = clusterByPixels([pt('a', 0, 0), pt('b', 10, 10), pt('c', 500, 500)], 40);
    expect(groups).toHaveLength(2);
    const sizes = groups.map((g) => g.items.length).sort();
    expect(sizes).toEqual([1, 2]);
  });
  it('places a cluster at the mean of its real points and never changes the points', () => {
    const items = [pt('a', 0, 0), pt('b', 20, 0)];
    const before = structuredClone(items);
    const [g] = clusterByPixels(items, 40);
    expect(g.x).toBe(10);
    expect(g.y).toBe(0);
    expect(items).toEqual(before);
  });
  it('handles identical coordinates and empty input', () => {
    expect(clusterByPixels([pt('a', 5, 5), pt('b', 5, 5)], 40)[0].items).toHaveLength(2);
    expect(clusterByPixels([], 40)).toEqual([]);
  });
  it('returns every input exactly once', () => {
    const items = Array.from({ length: 30 }, (_, i) => pt(String(i), (i * 37) % 200, (i * 53) % 200));
    const ids = clusterByPixels(items, 40).flatMap((g) => g.items.map((i) => i.id)).sort();
    expect(ids).toEqual(items.map((i) => i.id).sort());
  });
});

describe('topPriority', () => {
  it('returns the most urgent priority in a cluster', () => {
    expect(topPriority(['normal', 'urgent', 'high'])).toBe('urgent');
    expect(topPriority(['normal', 'high'])).toBe('high');
    expect(topPriority(['normal'])).toBe('normal');
  });
});

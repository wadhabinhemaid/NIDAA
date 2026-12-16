import {it, expect} from 'vitest';
import {density} from './density.js';
it('omits sparse cells, missing positions and all identifiers',()=>{
  const point={id:'secret',location:{lat:24.4501,lng:39.6501,source:'gps'}};
  expect(density([point,point,{location:{source:'none'}}])).toEqual([]);
  const cells=density([point,point,point,{...point,location:{...point.location,lat:25}}]);
  expect(cells).toHaveLength(1);
  expect(cells[0].count).toBe(3);
  expect(cells[0].center[0]).toBeCloseTo(24.451);
  expect(JSON.stringify(cells)).not.toContain('secret');
});

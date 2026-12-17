import {test} from 'node:test';
import assert from 'node:assert/strict';
import {floodFrom} from '../src/world/walk.js';
import {navigation, start} from '../src/economy/worldData.js';
import {SCENE_LAYOUT, sceneNav} from '../src/economy/expansionWorld.js';

// Count only ground reachable on foot from the actual arrival, not water,
// inaccessible scenery or the art margins. The masks use different cell sizes.
function connected(g, source) {
  const x = source.x - g.x, y = source.y - g.y;
  assert.equal(g.blocked[Math.round(y/g.cell)*g.cols + Math.round(x/g.cell)], 0, 'Unsafe arrival');
  const seen = floodFrom(g, x, y);
  let count=0, isolated=0, left=g.cols, right=0, top=g.rows, bottom=0;
  seen.forEach((v, k) => {
    if (!v) {
      if (!g.blocked[k]) isolated++;
      return;
    }
    const i=k%g.cols, j=Math.floor(k/g.cols);
    count++;
    left=Math.min(i,left); right=Math.max(i,right);
    top=Math.min(j,top); bottom=Math.max(j,bottom);
  });
  return {area:count*g.cell**2, isolated, spanX:(right-left)*g.cell, spanY:(bottom-top)*g.cell};
}

const village = connected(navigation(), start);
const open = {
  forest:{restored:true, done:true, bramble:true, stones:true, veresk:true, trace:true},
  swamp:{water:true, roots:true, herbalist:true, reflected:true, owl:true},
};

for (const scene of ['forest','swamp']) test(scene+' has at least one starter glade of connected terrain, before and after construction', t=>{
  const built={owned:{house:true,stall:true,plot:true,plot2:true}};
  const cases=[['unbuilt',open],['developed',{...open,forestRegion:built,swampRegion:{...built,boards:true}}]];
  for(const [stage,e] of cases){
    const g=sceneNav(scene,e), stats=connected(g,SCENE_LAYOUT[scene].spawn);
    t.diagnostic(scene+' '+stage+': '+stats.area+' vs '+village.area+' starter units²; span '+stats.spanX+' × '+stats.spanY);
    // A zoomed-out picture or a wider bounding box alone fails this test.
    assert.equal(stats.isolated,0,scene+' '+stage+': walkable cells marooned from the entrance');
    assert.ok(stats.area>=village.area, scene+' '+stage+': walkable area smaller than starter');
    assert.ok(stats.spanX>=village.spanX*.85 && stats.spanY>=village.spanY*.85,scene+' '+stage+': narrow playable strip');
    assert.ok(g.cols-1>=3184/g.cell && g.rows-1>=1960/g.cell,'Cropped map');
  }
});

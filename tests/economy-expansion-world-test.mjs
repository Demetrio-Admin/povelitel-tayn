import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPath } from '../src/world/nav.js';
import { SCENE_LAYOUT, SCENE_RESOURCES, sceneApproach, sceneNav, sceneRange, sceneDistance } from '../src/economy/expansionWorld.js';

test('Every regional resource has a finite reachable approach in its unlocked scene', () => {
  const unlocked = { forest: { restored: true }, swamp: { water: true, roots: true } };
  for (const [scene, resources] of Object.entries(SCENE_RESOURCES)) {
    const nav = sceneNav(scene, unlocked);
    for (const resource of resources) {
      const label = scene + '/' + resource.id;
      const target = sceneApproach(resource);
      assert.ok(Number.isFinite(target.x) && Number.isFinite(target.y), label);
      assert.ok(sceneDistance(target, resource) < sceneRange, label + ': out of reach');
      assert.ok(findPath(nav, SCENE_LAYOUT[scene].spawn, target)?.complete, label + ': blocked approach');
    }
  }
});

// Die Landschaft: setzt Gelände, Strasse, Dörfer, Bahn, Wald und Himmel zusammen.
import * as THREE from 'three';
import { RAIL } from './route.js';
import { PAINT } from './geo.js';
import { Sections } from './world/build.js';
import { createSky, withMist } from './world/sky.js';
import { RAIL_FLAT, createTerrain } from './world/terrain.js';
import { createSigns } from './world/signs.js';
import { buildRoad } from './world/road.js';
import { buildRailway } from './world/rail.js';
import { buildStation } from './world/station.js';
import { buildVillages } from './world/houses.js';
import { plantTrees, scatterRocks } from './world/nature.js';

/**
 * quality: 'high' | 'low'
 * → { group, sun, fog, background, heightAt(x, z), update(dt, focus) }
 */
export function createWorld({ quality = 'high' } = {}) {
  const low = quality === 'low';
  const sky = createSky({ low });
  const mist = (material) => withMist(material, sky.mist);
  const material = mist(PAINT.clone());

  const terrain = createTerrain({ material });
  const sections = new Sections(240);
  const solid = (s) => sections.solid(s);
  const ctx = {
    low,
    material,
    sections,
    terrain,
    heightAt: terrain.heightAt,
    signs: createSigns({ low, solid, mist }),
    taken: [], // belegte Kreise { x, z, r }, hier wächst und steht sonst nichts
    railZone: { from: RAIL.from - 2, right: RAIL_FLAT + 1 },
  };

  buildRoad(ctx);
  const wires = buildRailway(ctx);
  buildStation(ctx);
  buildVillages(ctx);
  const trees = plantTrees(ctx);
  scatterRocks(ctx);

  const land = [...terrain.meshes, ...trees, ...sections.meshes(material), ctx.signs.mesh(), wires];
  for (const object of land) {
    object.matrixAutoUpdate = false;
    object.updateMatrix();
  }

  const group = new THREE.Group();
  group.add(...land, ...sky.objects, sky.sun, sky.sun.target);

  return {
    group,
    sun: sky.sun,
    fog: sky.fog,
    background: sky.background,
    heightAt: terrain.heightAt,
    update(dt, focus) {
      sky.update(dt, focus);
      // Was ganz im Dunst liegt, gar nicht erst zeichnen.
      for (const object of land) {
        const ball = object.boundingSphere ?? object.geometry.boundingSphere;
        if (!ball) continue;
        const gap = Math.hypot(ball.center.x - focus.x, ball.center.z - focus.z) - ball.radius;
        object.visible = gap < sky.fog.far;
      }
    },
  };
}

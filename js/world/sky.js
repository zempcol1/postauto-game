// Himmel, Licht, ferne Gipfel und Nebelmeer. Alles hier folgt dem Bus und
// kommt darum nie näher.
import * as THREE from 'three';
import { at, nearest } from '../route.js';
import { COLOR, random } from '../geo.js';
import { Tris, ease, mix, rgb } from './build.js';

/** Richtung zur Sonne: Morgen im Osten, von schräg hinten rechts. */
export const SUN_DIR = new THREE.Vector3(0.67, 0.5, 0.6).normalize();

const HAZE = '#e9cfae'; // Dunst am Horizont, zugleich Nebelfarbe
const SEA_DEPTH = 31; // so tief unter der Strasse liegt das Nebelmeer

/** Farbwerte so, wie sie auf dem Bildschirm stehen (für eigene Shader). */
function screen(hex) {
  const c = new THREE.Color(hex);
  c.getRGB(c, THREE.SRGBColorSpace);
  return c;
}

export function createSky({ low }) {
  const fog = new THREE.Fog(HAZE, 110, 640);
  const background = new THREE.Color(HAZE);

  const backdrop = new THREE.Group();
  backdrop.add(createDome(), createPeaks());
  const sea = createSea(fog);

  const { sun, hemi, follow } = createLight(low);

  // Tiefer liegendes Gelände versinkt im Nebelmeer; Höhe gleitet mit dem Bus.
  const mist = { mistTop: { value: 0 }, mistBottom: { value: -30 }, mistColor: { value: sea.mistColor } };

  return {
    objects: [backdrop, sea.mesh, hemi],
    sun,
    fog,
    background,
    mist,
    update(dt, focus) {
      backdrop.position.set(focus.x, focus.y, focus.z);
      sea.update(dt, focus);
      mist.mistTop.value = focus.y - 13;
      mist.mistBottom.value = focus.y - SEA_DEPTH + 1;
      follow(focus);
    },
  };
}

/** Material, das unterhalb von mistTop in die Farbe des Nebelmeers übergeht. */
export function withMist(material, mist) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mist);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vMistY;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 mistPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mistPosition = instanceMatrix * mistPosition;
        #endif
        vMistY = (modelMatrix * mistPosition).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vMistY;
        uniform float mistTop;
        uniform float mistBottom;
        uniform vec3 mistColor;`)
      .replace('#include <fog_fragment>', `
        gl_FragColor.rgb = mix(mistColor, gl_FragColor.rgb, smoothstep(mistBottom, mistTop, vMistY));
        #include <fog_fragment>`);
  };
  return material;
}

function createLight(low) {
  const sun = new THREE.DirectionalLight('#ffe0b8', 3.5);
  const hemi = new THREE.HemisphereLight('#b4cbdc', '#a39a94', 1.75);
  const range = low ? 48 : 82;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -range;
  cam.right = cam.top = range;
  cam.near = 10;
  cam.far = 420;

  const texel = (range * 2) / sun.shadow.mapSize.x;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
  const up = new THREE.Vector3().crossVectors(SUN_DIR, right);
  const center = new THREE.Vector3();

  /** Schattenbereich etwas vor den Bus legen und auf ganze Texel runden. */
  function follow(focus) {
    center.set(focus.x, focus.y, focus.z);
    const n = nearest(focus.x, focus.z, 60);
    if (n) {
      const h = at(n.s).heading;
      center.x += Math.sin(h) * range * 0.55;
      center.z -= Math.cos(h) * range * 0.55;
    }
    const u = center.dot(right);
    const v = center.dot(up);
    center.addScaledVector(right, Math.round(u / texel) * texel - u);
    center.addScaledVector(up, Math.round(v / texel) * texel - v);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(SUN_DIR, 200);
    sun.target.updateMatrixWorld();
  }
  return { sun, hemi, follow };
}

/** Himmelskuppel: Petrol oben, Pfirsich am Horizont, dazu flache Wolkenbänder. */
function createDome() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      haze: { value: screen(HAZE) },
      horizon: { value: screen('#f6cf98') },
      middle: { value: screen('#b9cbb0') },
      sky: { value: screen('#6ba8a2') },
      top: { value: screen('#2f7480') },
      cloud: { value: screen('#fbe3bd') },
      sunDir: { value: SUN_DIR },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 haze, horizon, middle, sky, top, cloud, sunDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 c = mix(haze, horizon, smoothstep(0.0, 0.07, h));
        c = mix(c, middle, smoothstep(0.08, 0.26, h));
        c = mix(c, sky, smoothstep(0.2, 0.46, h));
        c = mix(c, top, smoothstep(0.42, 0.95, h));
        // Flache Wolkenbänke mit klarer Unterkante, wie auf einem Plakat.
        float az = atan(dir.x, -dir.z);
        for (int i = 0; i < 9; i++) {
          float k = float(i);
          float width = 0.27 + 0.15 * sin(k * 2.3);
          float base = 0.215 + 0.06 * mod(k * 2.0, 5.0) + 0.012 * sin(k * 5.0);
          float u = (mod(az - k * 0.71 + 3.14159, 6.28318) - 3.14159) / width;
          float crown = (1.0 - u * u) * (0.018 + 0.006 * sin(u * 7.0 + k) + 0.004 * sin(u * 15.0));
          float inside = smoothstep(-0.0012, 0.0012, h - base) * smoothstep(-0.0015, 0.0015, crown - (h - base));
          c = mix(c, cloud, inside * step(abs(u), 1.0) * 0.8);
        }
        float glow = max(dot(dir, sunDir), 0.0);
        c = mix(c, vec3(1.0, 0.92, 0.74), pow(glow, 24.0) * 0.6 + smoothstep(0.9975, 0.998, glow) * 0.4);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), material);
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Gipfelkranz aus grossen Facetten. Licht und Schatten sind fest eingefärbt,
 * damit die Flächen so klar bleiben wie auf einem Druck.
 */
function createPeaks() {
  const tris = new Tris();
  const r = random(23);
  // Hintere, blassere Kette.
  for (let i = 0; i < 26; i++) {
    const az = (i / 26) * 360 + (r() - 0.5) * 8;
    peak(tris, r, { az, away: 780, height: 92 + r() * 70, width: 120 + r() * 40, pale: 0.42 });
  }
  // Vordere Kette; rund um das Horn bleibt Platz, damit es allein steht.
  for (let i = 0; i < 17; i++) {
    const az = (i / 17) * 360 + (r() - 0.5) * 10 + 16;
    const gap = Math.abs(((az - HORN.az + 540) % 360) - 180);
    if (gap < 17) continue;
    peak(tris, r, { az, away: 640, height: 88 + r() * 62, width: 112 + r() * 46, pale: 0.12 });
  }
  horn(tris);

  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.Mesh(tris.geometry(), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  // Die Gipfel gehören zum Hintergrund: Danach zählt nur noch das Gelände.
  mesh.onAfterRender = (renderer) => renderer.clearDepth();
  return mesh;
}

const HORN = { az: 7, away: 610, height: 212, width: 118 };

function lit(a, b, c) {
  const u = new THREE.Vector3().subVectors(b, a);
  const v = new THREE.Vector3().subVectors(c, a);
  return u.cross(v).normalize().dot(SUN_DIR);
}

/** Eine Facette in Sonnen-, Schatten- oder Schneefarbe, unten im Dunst. */
function facet(tris, a, b, c, { snowLine, pale, grain }) {
  const light = lit(a, b, c);
  const y = (a.y + b.y + c.y) / 3;
  const sunny = light > 0.16;
  let tone;
  if (y > snowLine + grain) tone = sunny ? COLOR.snow : '#b3a6c4';
  else if (sunny) tone = light > 0.62 ? '#ee8f4c' : COLOR.peakSun;
  else tone = light < -0.25 ? '#54435f' : COLOR.peakShade;
  const base = rgb(tone);
  const haze = rgb(HAZE);
  const start = tris.color.length;
  tris.tri(a.toArray(), b.toArray(), c.toArray(), base);
  [a, b, c].forEach((p, i) => {
    const t = Math.max(pale, 1 - ease(-6, 74, p.y) * (1 - pale));
    for (let k = 0; k < 3; k++) tris.color[start + i * 3 + k] = mix(base[k], haze[k], t);
  });
}

function peak(tris, r, { az, away, height, width, pale }) {
  const a = (az * Math.PI) / 180;
  const cx = Math.sin(a) * away;
  const cz = -Math.cos(a) * away;
  const sides = 9;
  const levels = [0, 0.3, 0.58, 0.82];
  const twist = r() * 6.28;
  // Grate und Rinnen wechseln sich ab, das gibt klare Licht- und Schattenflächen.
  const ridge = Array.from({ length: sides }, (_, i) => (i % 2 ? 0.72 : 1.12) + r() * 0.24);
  const rings = levels.map((t) => ridge.map((m, i) => {
    const angle = twist + ((i + (r() - 0.5) * 0.35) / sides) * Math.PI * 2;
    const radius = width * m * (1 - t) ** 0.9 * (1 + (r() - 0.5) * 0.12);
    return new THREE.Vector3(
      cx + Math.sin(angle) * radius,
      -34 + (height + 34) * t + (t ? (r() - 0.5) * height * 0.09 + (m - 1) * height * 0.12 : 0),
      cz - Math.cos(angle) * radius,
    );
  }));
  const top = new THREE.Vector3(cx + (r() - 0.5) * width * 0.2, height, cz + (r() - 0.5) * width * 0.2);
  const look = () => ({ snowLine: height * 0.64, pale, grain: (r() - 0.5) * height * 0.2 });
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (let k = 0; k < rings.length - 1; k++) {
      // Von oben gesehen im Uhrzeigersinn, also Aussenseite = c, b, a.
      facet(tris, rings[k][j], rings[k][i], rings[k + 1][i], look());
      facet(tris, rings[k][j], rings[k + 1][i], rings[k + 1][j], look());
    }
    const last = rings.at(-1);
    facet(tris, last[j], last[i], top, look());
  }
}

/** Das Horn: eine steile, leicht gekrümmte Vierkantpyramide. */
function horn(tris) {
  const { az, away, height, width } = HORN;
  const a = (az * Math.PI) / 180;
  const cx = Math.sin(a) * away;
  const cz = -Math.cos(a) * away;
  const r = random(5);
  const levels = [0, 0.16, 0.34, 0.52, 0.7, 0.86, 1];
  // Halbe Breite je Stufe: unten ausladend, oben fast senkrecht, mit Schulter.
  const spread = [1.35, 0.92, 0.6, 0.4, 0.27, 0.15, 0.012];
  // Der Gipfel neigt sich nach rechts und hakt oben leicht zurück.
  const lean = [0, 0, 0.015, 0.05, 0.12, 0.24, 0.31];
  const sides = 4;
  const rings = levels.map((t, k) => Array.from({ length: sides * 2 }, (_, i) => {
    const corner = i % 2 === 0;
    const angle = 0.42 + (i / (sides * 2)) * Math.PI * 2;
    const radius = width * spread[k] * (corner ? 1.08 : 0.7) * (1 + (k && k < 6 ? (r() - 0.5) * 0.12 : 0));
    return new THREE.Vector3(
      cx + Math.sin(angle) * radius + lean[k] * width,
      -34 + (height + 34) * t + (k && k < 6 ? (corner ? 5 : -5) + (r() - 0.5) * 6 : 0),
      cz - Math.cos(angle) * radius,
    );
  }));
  const n = sides * 2;
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const look = () => ({ snowLine: height * 0.6, pale: 0.05, grain: (r() - 0.5) * height * 0.42 });
      facet(tris, rings[k][j], rings[k][i], rings[k + 1][i], look());
      facet(tris, rings[k][j], rings[k + 1][i], rings[k + 1][j], look());
    }
  }
}

/** Nebelmeer: eine sanft gewellte Fläche, deren Wellen in der Welt stehen. */
function createSea(fog) {
  const mistColor = screen('#f3dcc6');
  const uniforms = {
    time: { value: 0 },
    light: { value: screen('#fdebd2') },
    base: { value: mistColor },
    shade: { value: screen('#d9bfc0') },
    fogTone: { value: screen(HAZE) },
    fogNear: { value: fog.near },
    fogFar: { value: fog.far },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float time;
      varying vec3 vWorld;
      varying float vDepth;
      float swell(vec2 p) {
        return sin(p.x * 0.021 + time * 0.05) * 1.7 + sin(p.y * 0.017 - time * 0.04 + p.x * 0.008) * 1.9
          + sin((p.x + p.y) * 0.043 + 1.3) * 0.8;
      }
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y += swell(world.xz);
        vWorld = world.xyz;
        vec4 view = viewMatrix * world;
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 light, base, shade, fogTone;
      uniform float fogNear, fogFar;
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (n.y < 0.0) n = -n;
        float side = dot(n.xz, normalize(vec2(${SUN_DIR.x.toFixed(3)}, ${SUN_DIR.z.toFixed(3)})));
        vec3 c = side > 0.0 ? mix(base, light, smoothstep(0.0, 0.07, side)) : mix(base, shade, smoothstep(0.0, 0.09, -side));
        gl_FragColor = vec4(mix(c, fogTone, smoothstep(fogNear, fogFar, vDepth)), 1.0);
      }`,
  });
  const cells = 44;
  const span = 1500;
  const geometry = new THREE.PlaneGeometry(span, span, cells, cells).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const grid = span / cells;
  return {
    mesh,
    mistColor,
    update(dt, focus) {
      uniforms.time.value += dt;
      // In ganzen Zellen mitwandern, damit die Wellen nicht mitrutschen.
      mesh.position.set(Math.round(focus.x / grid) * grid, focus.y - SEA_DEPTH, Math.round(focus.z / grid) * grid);
    },
  };
}

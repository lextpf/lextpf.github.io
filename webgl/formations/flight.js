import { AVATAR, GALAXY_ARMS, GIANT, GIANT_RINGS, MODE, TUNNEL, tunnelSpin } from '../lib/modes.js';
import { TAU, lerp } from '../lib/random.js';
import { progressiveGrid, backdrop } from '../lib/sampling.js';
import { MAIN_PIVOT, PROGRAM_CENTRE } from './code-kit.js';
import { program, programPortrait } from './code.js';
import { FLIGHT_HORIZONS } from './flight-horizons.js';
import { allocate } from './sculpt.js';

// These are drawings in world space. A rail is sampled at bake time, allocated
// by length, and ordered on the same progressive grid as the galaxy's arms.
// The shorter draw ranges therefore keep whole curves. The fourth attribute
// is the existing mode's angular rate, or rock amplitude on the title page.
const { cos, sin, hypot } = Math;
const ICE = 0.18, BLUE = 0.90, GOLD = 2.67, CYAN = 2.19;
const ORIGIN = [0, 0, 0];

class Engraving {
  constructor() {
    this.paths = [];
    this.length = 0;
  }

  path(length, at, size, tint, rate, phase = 0) {
    this.length += length;
    this.paths.push({ end: this.length, at, size, tint, rate, phase });
  }

  line(a, b, size, tint, rate, phase = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    this.path(hypot(dx, dy, dz), t => [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t],
      size, tint, rate, phase);
  }

  chain(points, size, tint, rate, phase = 0) {
    for (let i = 1; i < points.length; i++) {
      this.line(points[i - 1], points[i], size, tint, rate, phase + i * 0.05);
    }
  }

  ring(plane, r, h, size, tint, rate, from = 0, span = TAU) {
    this.path(r * span, t => plane(r, from + span * t, h), size, tint, rate, from / TAU);
  }

  // Divisions cut across the band, with a bright pivot every quarter-turn.
  dial(plane, r, h, divisions, major, width, size, rate) {
    for (let i = 0; i < divisions; i++) {
      const a = i * TAU / divisions;
      const key = i % major === 0;
      const k = key ? 1 : i % 2 ? 0.28 : 0.48;
      this.line(plane(r, a, h), plane(r + width * k, a, h),
        size * (key ? 1.65 : 1), key ? GOLD : ICE, rate, i / divisions);
    }
  }

  write(c, n) {
    const start = c.cursor;
    for (const p of this.paths) {
      const m = start + Math.round(n * p.end / this.length) - c.cursor;
      if (!m) continue;
      const g = progressiveGrid(c.ahead(m));
      for (let j = 0; j < m; j++) {
        const t = (g[j] + 0.5) / m;
        const [x, y, z] = p.at(t);
        const front = 1 + Math.max(-0.25, Math.min(0.18, z * 0.021));
        c.write(x, y, z, p.size * front * c.rng.range(0.86, 1.12), p.tint,
          p.phase + t * Math.min(1, m / 600), p.rate, 1);
      }
    }
  }
}

// Polar coordinates in a plane tipped about X and clocked about Z. h gives
// the band actual thickness along its normal, visible under the orbiting rig.
function planeAt(centre, incline, roll) {
  const [x, y, z] = centre;
  const ca = cos(incline), sa = sin(incline), cb = cos(roll), sb = sin(roll);
  return (r, a, h = 0) => {
    const u = r * cos(a), v = r * sin(a);
    const q = ca * v - sa * h;
    return [x + cb * u - sb * q, y + sb * u + cb * q, z + sa * v + ca * h];
  };
}

function frame(d, x, h, z, r, bevel, size, tint, rate) {
  const k = r - bevel;
  d.chain([[k, r], [r, k], [r, -k], [k, -r], [-k, -r], [-r, -k],
    [-r, k], [-k, r], [k, r]].map(([u, v]) => [x + u, h, z + v]), size, tint, rate);
}

// The Overview computer: exploded wafer, logic gates and substrate, with
// sixty-four continuous bond wires running down to the solder pads. Each
// family of wires carries a pulse in order from the die out to the corners.
function processor(d) {
  const rate = 0.078;
  for (const [h, r, bevel, size, tint] of [
    [-5.5, 8.6, 1.4, 0.38, BLUE], [-5, 8.6, 1.4, 0.54, ICE],
    [-4.7, 7.9, 1.1, 0.36, CYAN], [-2.7, 6.7, 0.9, 0.38, BLUE],
    [-2.3, 6.7, 0.9, 0.54, BLUE], [0.3, 5.2, 0.65, 0.46, ICE],
    [0.8, 5.2, 0.65, 0.4, BLUE], [1, 4.65, 0.65, 0.42, CYAN],
    [3.7, 3.4, 0.52, 0.68, GOLD], [4, 3.4, 0.52, 0.5, ICE],
    [4.1, 3, 0.45, 0.55, BLUE],
  ]) frame(d, 0, h, 0, r, bevel, size, tint, rate);

  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    const pt = (x, y, z) => [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)];
    for (let i = 0; i < 16; i++) {
      const u = i - 7.5;
      const signal = i % 4 === 1;
      const bridge = u * 0.33;
      d.path(3.9, t => pt(bridge + u * 0.2 * t, 3.8 - 3 * t + 0.86 * sin(t * Math.PI),
        3.35 + t * 1.7), signal ? 0.58 : 0.34, signal ? GOLD : BLUE, rate, i / 16);
      const v = u * 0.88;
      d.chain([pt(u * 0.53, 0.8, 5.05), pt(u * 0.53, -1.65, 5.05),
        pt(u * 0.69, -2.3, 5.75), pt(u * 0.69, -2.3, 6.45), pt(u * 0.69, -4.7, 6.45),
        pt(v, -4.7, 7.65), pt(v, -4.7, 8.6)], signal ? 0.51 : 0.28, signal ? CYAN : BLUE, rate, i / 16);
      d.chain([pt(v, -4.7, 8.6), pt(v, -4.7, 9.2), pt(v, -5.8, 9.55), pt(v, -5.8, 10.1)],
        0.51, GOLD, rate, i / 16);
      if (i % 3 === 1) {
        const w = 11 + 0.7 * ((i + k) % 4);
        d.chain([pt(v, -5.8, 10.1), pt(v, -5.8, w), pt(v * 1.3, -5.8, w + 1.2)],
          0.36, BLUE, rate);
        d.line(pt(v * 1.3, -5.8, w + 1.2), pt(v * 1.3, -5.8, w + 1.32), 1.45, ICE, rate);
      }
    }
    const post = pt(5.9, -5, 5.9);
    const socket = planeAt(post, Math.PI / 2, 0);
    d.ring(socket, 0.46, 0, 0.66, GOLD, rate);
    d.ring(socket, 0.46, -2.7, 0.52, ICE, rate);
    for (let i = 0; i < 5; i++) {
      const a = TAU * i / 5;
      d.line(socket(0.4, a), socket(0.4, a, -2.7), 0.35, BLUE, rate);
    }
  }
  // Inset memory banks and a floating, faceted timing crystal.
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const x = 1.42 * u, z = 1.42 * v;
    frame(d, x, 4.14, z, 1.16, 0.15, 0.48, ICE, rate);
    for (let i = 0; i < 8; i++) {
      const w = z - 0.86 + i * 0.24;
      d.line([x - 0.85, 4.15, w], [x + 0.85, 4.15, w], 0.32, BLUE, rate);
    }
  }
  const rim = planeAt([0, 7.3, 0], Math.PI / 2, 0);
  for (let i = 0; i < 8; i++) {
    const p = rim(2.1, i * TAU / 8);
    d.chain([[0, 10.3, 0], p, [0, 4.55, 0]], 0.57, i % 2 ? CYAN : ICE, -0.17);
    d.line(p, rim(2.1, (i + 1) * TAU / 8), 0.62, GOLD, -0.17);
  }
  d.ring(rim, 2.8, 0, 0.38, BLUE, -0.17);
}

// Career: a mechanical escapement. Tilted races counter-rotate around the
// spindle, the teeth and bridge rivets staying rigidly on their own race.
function escapement(d) {
  const races = [
    [13.5, 1.13, -0.33, 0.056, 120],
    [10.4, 0.44, 1.14, -0.094, 96],
    [7.6, -0.86, 0.92, 0.145, 64],
  ];
  for (const [r, tilt, roll, rate, n] of races) {
    const p = planeAt(ORIGIN, tilt, roll);
    for (const h of [-0.3, 0.3]) {
      d.ring(p, r, h, 0.48, BLUE, rate);
      d.ring(p, r - 0.85, h, 0.42, ICE, rate);
    }
    d.dial(p, r - 0.8, 0.32, n, 8, 0.75, 0.38, rate);
    for (let i = 0; i < n; i++) {
      const step = TAU / n, a = i * step;
      const key = i % 8 === 0;
      const tooth = r + (key ? 0.92 : 0.36);
      d.chain([p(r, a), p(tooth, a + step * 0.14), p(tooth, a + step * 0.6),
        p(r, a + step * 0.75)], key ? 0.64 : 0.38, key ? GOLD : BLUE, rate, i / n);
      if (key) {
        d.line(p(r - 0.85, a, -0.3), p(r - 0.85, a, 0.3), 0.74, ICE, rate);
        d.ring(p, r - 1.15, 0, 0.43, GOLD, rate, a + step, step * 6);
      }
    }
    // Two hooked supports run from the race to the central sphere.
    for (const side of [0, Math.PI]) {
      for (const k of [-1, 1]) {
        d.path(r - 4, t => p(lerp(4, r - 0.85, t), side + k * (0.035 + 0.16 * sin(Math.PI * t)), 0),
          0.44, CYAN, rate);
      }
    }
  }
  const globe = planeAt(ORIGIN, Math.PI / 2, 0);
  for (let i = -4; i <= 4; i++) {
    const phi = i * Math.PI / 10;
    d.ring(globe, 3.95 * cos(phi), 3.95 * sin(phi), i ? 0.32 : 0.64, i ? BLUE : GOLD, 0.19);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 8;
    d.path(TAU * 3.95, t => globe(3.95 * cos(TAU * t), a, 3.95 * sin(TAU * t)),
      0.41, i % 2 ? CYAN : ICE, 0.19);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const angle = TAU * i / 6;
      d.chain([globe(0.25, angle, 4 * s), globe(0.25, angle, 12 * s),
        globe(0.68, angle, 13 * s), globe(0, angle, 16 * s)], 0.45, GOLD, 0.11);
      d.ring(globe, 0.8 + (i % 2) * 0.38, (4.1 + i * 0.23) * s, 0.4, ICE, 0.11);
    }
  }
}

function mechanism(draw, cam, seed) {
  return {
    seed, mode: MODE.SPIN_Y,
    build(c) {
      const d = new Engraving();
      draw(d);
      // The filament replaces a few sky points, never a trace on the board.
      d.write(c, Math.floor(c.count * 0.66));
      backdrop(c, Math.floor(c.count * 0.24), {
        cam, tgt: ORIGIN, fov: 44, aspect: 3.2, depth: [86, 164],
        size: [0.14, 0.62], lean: 3, tint: [0.0, 0.73], mode: MODE.SPIN_Y, jitter: 0.65,
      });
      while (c.cursor < c.count) {
        const a = TAU * c.rng.unit(), r = c.rng.range(9, 21);
        const y = c.rng.bell() * 4 + 0.25 * r * sin(a);
        c.write(r * cos(a), y, r * sin(a), c.rng.range(0.05, 0.24), BLUE, a / TAU, 0.05, 0.34);
      }
    },
  };
}

export const FLIGHT_GENERATORS = Object.freeze({
  ...FLIGHT_HORIZONS,
  program: { ...program, pivot: PROGRAM_CENTRE },
  programPortrait: { ...programPortrait, pivot: PROGRAM_CENTRE },
  codex: mechanism(processor, [24, 33, 44], 0xc07e),
  callgraph: mechanism(escapement, [9, 8, 53], 0x7a41),
});

// The cover and the full program share angular slots. Give both the
// narrow rim and its loose dust a uniform spread at every draw count.
function openingOrbit(c, n, emit) {
  const spine = Math.floor(n * 0.56);
  for (const [count, rim] of [[spine, true], [n - spine, false]]) {
    const grid = progressiveGrid(c.ahead(count));
    for (let j = 0; j < count; j++) {
      const t = (grid[j] + c.rng.range(0.24, 0.76)) / count;
      emit(t, TAU * t, rim);
    }
  }
}

// The cover uses an 800-unit square, 2.12 times the width of the code.
// Confine the grains to a single annulus inside the two guide circles
// (r=207 and 270). Only the continuous SVG stroke forms the silhouette.
function codeHalo(c, n) {
  const { rng } = c;
  const [x, y, z] = MAIN_PIVOT;
  const unit = 10 * 2.12 / 400;
  openingOrbit(c, n, (t, a) => {
    const offset = rng.bell();
    const r = (238 + 18 * offset) * unit;
    const tint = rng.chance(0.56) ? ICE : rng.chance(0.98) ? BLUE : GOLD;
    const s = rng.chance(0.004) ? 0.55 : rng.range(0.125, 0.24);
    c.write(x + r * cos(a), y + r * sin(a), z,
      (1 - offset * offset) * s, tint, (t * 4) % 1, 0, 1);
  });
}

// Most of the dust hugs the rim, with occasional points much farther out.
// The two opposed concentrations face the little satellite and its shadow.
// Negative amplitudes keep these points out of the portrait measurement.
function penumbra(c, n) {
  const { rng } = c;
  const [x, y, z] = AVATAR.centre;
  const scale = 6.2;
  openingOrbit(c, n, (t, a) => {
    const concentrate = Math.pow(cos(a - 0.73), 4);
    const layer = rng.unit();
    const spread = rng.unit() ** 2 * (layer < 0.76 ? 0.32 : 0.91);
    const height = rng.bell() * (0.04 + spread * 0.41);
    const radius = scale * (1.38 + spread);
    const strength = 0.31 + concentrate * 0.48;
    const size = (rng.chance(0.012) ? rng.range(0.9, 1.52) : rng.range(0.27, 0.75)) * strength;
    c.write(x + radius * cos(a), y + radius * sin(a),
      z + scale * (height + 0.08 * sin(a)), size,
      layer < 0.55 ? ICE : layer < 0.96 ? BLUE : GOLD, t, -0.04, 0.94);
  });
}

// The full program has its own ring after the cover. Sample one narrow,
// circular spine and a dust skirt independently for even angular coverage
// at every draw count. ROCK_Y tag -1 keeps the ring facing the viewer.
function programRing(c, n) {
  const [x, y, z] = PROGRAM_CENTRE;
  const { rng } = c;
  const gain = Math.sqrt(0.035 * c.count / n);
  openingOrbit(c, n, (t, a, rim) => {
    const offset = rng.bell();
    const r = 15.8 + (rim ? 0.065 : 1.18) * offset;
    const size = rim ? rng.range(0.32, 0.46) : rng.range(0.18, 0.49) * (1 - offset * offset);
    const tint = rng.chance(0.5) ? ICE : rng.chance(0.97) ? BLUE : GOLD;
    c.write(x + r * cos(a), y + r * sin(a), z, gain * size, tint, t * 4 % 1, -1, 1);
  });
}

// The belts and their shadows use the same radial limits. Their separate
// sampling grids keep the dark divisions open at every draw count.
export function flightRings(c, n, belts) {
  const { rng } = c;
  const R = GIANT.radius;
  const [lx, ly, lz] = GIANT_RINGS.sun;
  const counts = allocate(n, [...belts.map(b => b.share), 0.026, 0.043]);
  belts.forEach(({ lo, hi, tint, grain, inclined }, k) => {
    const { incline, roll, tag } = inclined ? GIANT_RINGS.outer : GIANT_RINGS.equator;
    const plane = planeAt(ORIGIN, incline, roll);
    const wake = Math.floor(counts[k] * 0.043);
    const count = counts[k] - wake, grid = progressiveGrid(c.ahead(count));
    for (let j = 0; j < count; j++) {
      const t = (grid[j] + rng.range(0.06, 0.94)) / count;
      const a = TAU * t;
      // Uniform radial sampling avoids a bright line at the last radius.
      // Both edges thin out gradually, especially on the outer dust belt.
      const u = rng.unit(), r = lo + (hi - lo) * u;
      const taper = Math.min(1, Math.min(u, 1 - u) * (inclined ? 3.2 : 8));
      const [x, y, z] = plane(r * R, a, R * (inclined ? 0.022 : 0.01) * rng.bell());
      // Fade the part of the belt eclipsed by the planet. Reduce the
      // light along the tangent too, where many grains share one pixel.
      const facing = (lx * x + ly * y + lz * z) / R;
      const eclipse = facing < 0 ? Math.max(0.44, Math.min(1, (r * r - facing * facing - 0.75) * 2.6)) : 1;
      const light = eclipse * (0.66 + 0.34 * Math.abs(sin(a)));
      const ripples = 0.94 + 0.10 * sin(173 * r) + 0.08 * sin(59 * r + 0.7 * cos(3 * a));
      // Move a scattering of brighter grains through the slower field.
      // Their eclipse and foreshortening are evaluated after rotation.
      const drift = rng.unit();
      const moving = drift < 0.14;
      const spin = moving ? tag + 0.49 / (r * Math.sqrt(r)) : 0;
      const size = grain * (moving ? (drift < 0.006 ? 2.25 : 1.16) : light)
        * ripples * Math.sqrt(taper) * rng.range(0.8, 1.12);
      c.write(x, y, z, size, rng.chance(0.14) ? (k === 0 ? GOLD : ICE) : tint, t, spin, 0.998);
    }

    // Narrow streams of ice. Each travels at the rate of its leading
    // grain, keeping a tapered wake even after many complete orbits.
    const paths = allocate(wake, [0.62, 0.38]);
    for (let b = 0; b < paths.length; b++) {
      const samples = progressiveGrid(c.ahead(paths[b]));
      const mid = lo + (hi - lo) * (b ? 0.74 : 0.38);
      const spin = tag + 0.49 / (mid * Math.sqrt(mid));
      const head = 0.91 + k * 2.31 + b * (2.68 + 0.24 * k);
      for (let i = 0; i < samples.length; i++) {
        const u = (samples[i] + rng.unit()) / samples.length;
        const a = head + u * u * (b ? 0.17 : 0.31);
        const width = 0.004 + 0.021 * u;
        const p = plane(R * (mid + width * rng.bell()), a, R * width * rng.bell());
        const halo = samples[i] % 3 === 1;
        const size = (halo ? 1.17 : u < 0.055 ? 1.98 : 0.83) * (1 - u * u) * rng.range(0.6, 1.08);
        c.write(...p, size, halo ? 0.57 : ICE, head / TAU, spin, halo ? GIANT_RINGS.glowRole : 1);
      }
    }
  });

  // Two moons in an inclined plane, with clear space between them.
  const orbit = planeAt(ORIGIN, Math.PI / 2 - 0.46, -0.37);
  const radius = 1.66 * R;
  for (const [k, a, s] of [[0, 2.62, 0.79], [1, -0.51, 1.15]]) {
    const [x, y, z] = orbit(radius, a);
    const count = counts[belts.length + k];
    const grid = progressiveGrid(c.ahead(count));
    for (let j = 0; j < count; j++) {
      const v = TAU * (grid[j] + rng.unit()) / count;
      const r = Math.sqrt(rng.unit());
      const dx = r * cos(v), dy = r * sin(v), dz = Math.sqrt(1 - r * r);
      const day = Math.max(0, lx * dx + ly * dy + lz * dz);
      const size = (0.12 + 0.69 * Math.sqrt(day)) * rng.range(0.73, 1.14);
      c.write(x + s * dx, y + s * dy, z + s * dz, size, k === 0 ? 0.5 : 0.16, r, 0, 1);
    }
  }
}

// Stitch two ribbons through the existing logarithmic spiral. They share
// its pattern speed, so the wisps stay in the arms as the galaxy turns.
function stardust(c, n) {
  const { pitch, a0, r0, pattern } = GALAXY_ARMS;
  const { rng } = c;
  const order = progressiveGrid(c.ahead(n));
  for (let j = 0; j < n; j++) {
    const t = (order[j] + 0.5) / n;
    const u = 2 * t % 1;
    const r = 3.5 + 17 * u;
    const phase = a0 + (t < 0.5 ? 0 : Math.PI) + pitch * Math.log(r / r0);
    const a = phase - 0.084 + 0.026 * sin(phase * 3 + t * 9) + 0.053 * rng.bell();
    const y = 0.11 * sin(a * 3) + rng.bell() * (0.16 + 0.28 * u * u);
    const b = u < 0.65 ? 1 : (1 - u) / 0.35;
    c.write(r * cos(a), y, r * sin(a) - 6, b * rng.range(0.18, 0.45),
      rng.chance(0.7) ? BLUE : ICE, u, pattern, 0.84);
  }
}

// A short leading filament, with two weaker strands for depth. Gradually
// widen the separation toward its tail so the trajectory catches the light.
function filament(c, n, centre, scale, tilt, roll, tunnel) {
  const p = planeAt(centre, tilt, roll);
  const order = progressiveGrid(c.ahead(n));
  const { rng } = c;
  for (let j = 0; j < n; j++) {
    const t = (order[j] + 0.5) / n;
    const branch = rng.chance(0.53) ? 0 : rng.chance(0.54) ? -1 : 1;
    const a = TAU * (t - 0.22);
    const wave = 2.7 * a + branch;
    const envelope = sin(Math.PI * t);
    const rho = scale * (1.85 - t * 0.86 + 0.12 * sin(2 * a) + branch * 0.035 * sin(wave));
    const height = scale * (t * 0.9 - 0.45 + 0.09 * cos(wave));
    const [x, y, z] = p(rho, a, height);
    const size = (branch ? 0.42 : 0.74) * (0.73 + 0.27 * cos(3 * a)) * envelope;
    const node = order[j] % Math.max(1, Math.round(n / 9)) === 0;
    const depth = tunnel ? TUNNEL.zMin + TUNNEL.length * t : z;
    c.write(x, y, depth, node ? 1.48 : size, node ? ICE : branch ? BLUE : GOLD, t,
      tunnel ? tunnelSpin(0.65) : 0.054, 1);
  }
}

// The first 55% of opening writes are the ordered glyphs. The additional
// drawing occupies part of the shared sky and leaves portrait details alone.
export const INSTRUMENT_START = 0.569;
export const FILAMENT_START = 0.663;

export function drawFlightDetails(c, id) {
  const n = Math.floor(c.count * 0.028);
  switch (id) {
    case 'mainfn':
      codeHalo(c, Math.floor(c.count * FILAMENT_START) - c.cursor + n);
      break;
    case 'avatar':
    case 'program':
    case 'programPortrait': {
      const face = id === 'avatar';
      // The portrait and its program share just 5.5% for all background
      // particles. Never overwrite their continuation of the tone walk.
      const count = face || id === 'programPortrait' ? Math.floor(c.count * 0.035) :
        Math.floor(c.count * FILAMENT_START) - c.cursor + n;
      if (face) penumbra(c, count);
      else programRing(c, count);
      break;
    }
    case 'codex': filament(c, n, ORIGIN, 10.2, Math.PI / 2, -0.32, false); break;
    case 'callgraph': filament(c, n, ORIGIN, 10.4, -0.65, 0.64, false); break;
    case 'galaxy': stardust(c, n); break;
    case 'wormhole': filament(c, n, ORIGIN, 12.3, 0, 0, true); break;
  }
}

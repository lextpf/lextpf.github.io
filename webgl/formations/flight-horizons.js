import { ACCRETION, BIPOLAR_PLUME, MODE } from '../lib/modes.js';
import { TAU, smoothstep } from '../lib/random.js';
import { progressiveGrid } from '../lib/sampling.js';
import { allocate } from './sculpt.js';

// Two views of one disc. Both use the same path counts, slot order, seed
// and angular phases. A point on a filament stays on that filament as the
// horizon opens and the light changes. The black side takes the physical
// lens and its secondary image. The white side opens up towards the viewer.
const { sin, cos, pow } = Math;
const copper = 2.98, amber = 2.69, ice = 0.1, blue = 1, aqua = 2.21;

// Unequal logarithmic spirals. A strand turns at a constant rate per
// change in log radius. Its brightness and thickness vary independently
// so a bright patch never has to bend the spine or reverse its tangent.
const arms = [
  { phase: 0.13, pitch: 4.54, end: 29.5 },
  { phase: 1.65, pitch: 4.95, end: 18.5 },
  { phase: 3.08, pitch: 4.16, end: 23.8 },
  { phase: 4.59, pitch: 5.22, end: 21.3 },
];
const discHeightSquared = ACCRETION.jetThreshold ** 2;

function ribbon(c, count, white, arm, strand, spread) {
  const rng = c.rng;
  const inner = arm < 0;
  const major = arm === 0 || arm === 2;
  const family = arms[arm];
  const width = rng.range(0.74, 1.26) * (spread ? 4.2 : strand % 4 === 1 ? 0.58 : 1);
  const weight = rng.range(0.79, 1.1);
  const phase = inner ? strand * 2.4 : family.phase;
  const angle0 = phase + rng.bell() * (inner ? 0.07 : major ? 0.32 : 0.26);
  const pitch = inner ? 9.25 : family.pitch + rng.range(-0.2, 0.2);
  const edge = inner ? rng.range(9.3, 11.6) : family.end + rng.range(-2.2, 2.2);
  const root = inner ? rng.range(5.16, 5.57) : rng.range(5.9, 7.72);
  const drift = rng.range(0, TAU);
  const frequency = rng.range(10, 16);
  const speed = inner ? rng.range(0.19, 0.38) : major ? 0.104 : 0.088;
  // Only the white disc uses the outflow shader's spin convention.
  const spin = white ? speed / 2.2 : speed;
  const grid = progressiveGrid(c.ahead(count));
  const cold = (!inner && !major) || strand % 6 === 4;
  const span = Math.log(edge / root);
  const wind = pitch * span;
  const lean = rng.range(-1, 1) * (inner ? 0.028 : 0.063);
  const start = white ? root - 3.36 : root;
  const whiteSpan = white ? Math.log(edge / start) : 0;
  for (let j = 0; j < count; j++) {
    // Stratify in distance for even sampling, including the thin tails.
    const u = (grid[j] + rng.range(0.04, 0.96)) / count;
    const s = u * (0.72 + 0.28 * u);
    const radius = root + (edge - root) * s;
    const t = Math.log(radius / root) / span;
    // Unwind the same material from a smaller white core. Keeping the
    // same angle at every slot also preserves the curve between the two.
    const azimuth = angle0 - wind * t;
    const centre = white ? start * Math.exp(t * whiteSpan) : radius;
    const wave = frequency * t + drift;
    const fan = 0.87 + 0.23 * cos(1.34 * wave) + 0.16 * sin(wave + phase);
    const breadth = width * fan * (inner ? 0.094 + 0.15 * u : 0.19 + 0.77 * u);
    const r = centre + rng.bell() * breadth;
    const a = azimuth + rng.bell() * breadth / radius;
    // Each filament lies in a slightly different orbital plane. A few
    // outer fibres lift clear of the surface as the strand fans out.
    const lift = lean * centre * sin(azimuth + drift) * (0.28 + 0.72 * t);
    const loft = lift + rng.bell() * breadth * 0.66;
    const height = white ? loft : loft / Math.sqrt(1 + loft * loft / discHeightSquared);

    const ember = sin(1.73 * wave + phase + 0.41 * cos(wave));
    const fibre = 0.97 + 0.21 * sin(wave + 0.44 * sin(1.9 * wave))
      + 0.14 * cos(wave * 2.87 + strand) + 0.1 * ember;
    const taper = smoothstep(u * (inner ? 13 : 7)) *
      smoothstep((1 - u) * 3.4) * (1 - u * 0.28);
    const star = rng.chance(spread ? 0.013 : 0.001);
    const light = 0.95 + 0.21 * sin(2 * azimuth - phase + 0.4) + 0.12 * sin(wave * 0.62);
    const size = (star ? 1.03 : (inner ? 0.36 : 0.58) * weight * fibre * rng.range(0.76, 1.11)) *
      (spread ? 0.84 : 1) * Math.sqrt(taper) * light;
    const hotTint = strand % 5 === 0 ? ice : inner ? amber : copper;
    const tint = white ? (cold ? amber : strand % 3 === 0 ? aqua : blue) : (cold ? blue : hotTint);
    c.write(r * cos(a), r * sin(a), height, size, tint,
      0.75 * u + 0.04 * strand + 0.05 * sin(wave), spin, spread ? 0.48 : 0.98);
  }
}

// Paired jets share the disc axis. Keep each pole's eddies in phase
// across the transition. Narrow filaments inside a broader spray keep
// the jets legible even at low particle counts.
function polarFans(c, n, white) {
  // A separate progressive grid for every strand keeps it populated
  // when the renderer temporarily draws only the prefix of this buffer.
  const { rng } = c;
  const strands = 17;
  const parts = allocate(n, Array(2 * strands).fill(1));
  for (let k = 0; k < parts.length; k++) {
    const count = parts[k];
    const grid = progressiveGrid(c.ahead(count));
    const hand = (k & 1) ? 1 : -1;
    const strand = Math.floor(k / 2);
    // Interleave diffuse and fine plumes around the whole turning cone.
    const phase = TAU * strand / strands;
    const spray = strand % 2 === 1;
    const turn = 5.2 + 1.1 * sin(phase + 0.37 * hand);
    for (let j = 0; j < count; j++) {
      const t = (grid[j] + rng.unit()) / count;
      const z = white ? 1.02 + t * 25 : 1.16 + t * 25;
      // Leave the common bend to the precessing nozzle in the shader.
      // The strands unfurl around it in a smooth fan of helical paths.
      const angle = phase + turn * t + rng.bell() * (spray ? 0.91 : 0.16);
      const reach = 0.31 + (white ? 4.65 : 3.06) * t * (0.86 + 0.14 * t);
      const radius = reach * (0.81 + 0.29 * cos(phase * 2.0) + rng.bell() * (spray ? 1.33 : 0.22));
      const fade = (1 - t * t) * (1 - 0.34 * t) * (0.8 + 0.2 * sin(12 * t + phase));
      const size = rng.range(0.26, 0.86) * fade * (spray ? 0.8 : 1);
      const base = smoothstep(t * (white ? 6.5 : 4.8));
      c.write(hand * radius * cos(angle), hand * radius * sin(angle), z * hand,
        size * base * (white ? 1.02 : 0.83), strand % 4 ? ice : blue, t, BIPOLAR_PLUME.spin, 0.94);
    }
  }
}

function disc(white) {
  return {
    seed: 0x7f30,
    mode: white ? MODE.OUTFLOW : MODE.ACCRETION,
    tilt: white ? { x: -0.89, y: 0.42 } : { x: -1.195, y: 0.3 },
    touch: { mode: white ? 11 : 2, radius: 9, strength: 1.5 },
    warmRadius: 16,
    build(c) {
      // The soft cloud and the faster hot filaments share each arm's
      // winding. Inner strands turn independently at higher angular rates.
      const families = [
        [-1, 23, 0.26], [0, 11, 0.094], [2, 10, 0.086],
        [1, 6, 0.048], [3, 5, 0.042],
        [-1, 7, 0.085], [0, 5, 0.08], [2, 5, 0.075],
        [1, 4, 0.04], [3, 4, 0.04],
      ];
      const parts = c.split([...families.map(f => f[2]), 0.11, 0.04]);
      families.forEach(([arm, n], i) => {
        const strands = allocate(parts[i], Array.from({ length: n }, (_, j) => 1 + 0.34 * sin(j * 2.4)));
        strands.forEach((m, j) => ribbon(c, m, white, arm, j, i >= 5));
      });
      polarFans(c, parts[families.length], white);
      while (c.cursor < c.count) {
        const rng = c.rng;
        c.write(rng.range(-120, 120), rng.range(-75, 75), rng.range(-84, -25),
          0.12 + pow(rng.unit(), 5) * 0.9, rng.range(0.1, 0.7), rng.unit(), 0, 1);
      }
    },
  };
}

export const FLIGHT_HORIZONS = { blackhole: disc(false), whitehole: disc(true) };

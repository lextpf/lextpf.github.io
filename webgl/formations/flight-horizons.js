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
const armReach = [1.14, 0.94, 0.89, 1.05];
const discHeightSquared = ACCRETION.jetThreshold ** 2;

function ribbon(c, count, white, arm, strand, spread) {
  const rng = c.rng;
  const inner = arm < 0;
  const major = arm === 0 || arm === 2;
  const width = rng.range(0.74, 1.26) * (spread ? 3.8 : 1);
  const weight = rng.range(0.79, 1.1);
  const phase = inner ? strand * 2.4 : arm * TAU / 4 + 0.14 * sin(arm * 5);
  const angle0 = phase + rng.bell() * (inner ? 0.07 : major ? 0.29 : 0.23);
  const pitch = inner ? 8.6 : (major ? 3.56 : 3.94) + rng.range(-0.15, 0.15);
  const edge = inner ? rng.range(9.3, 11.6) : (major ? 26 : 20) + rng.range(-2.2, 2.2);
  const root = inner ? rng.range(5.16, 5.57) : rng.range(5.77, 7.94);
  const drift = rng.range(0, TAU);
  const frequency = rng.range(13, 19);
  const speed = inner ? rng.range(0.19, 0.38) : major ? 0.104 : 0.088;
  // The white disc goes through plumeMotion, which multiplies spin by 2.2.
  const spin = white ? speed / 2.2 : speed;
  const grid = progressiveGrid(c.ahead(count));
  const cold = (!inner && !major) || strand % 6 === 4;
  const reach = inner ? 1 : armReach[arm];
  const wisp = strand % 4 === 1;
  for (let j = 0; j < count; j++) {
    // Stratify distance by slot, then jitter independently along and across
    // the ribbon. A single scatter value shared by radius and height would
    // flatten the dust into sheets that look like tiles when seen edge on.
    const u = (grid[j] + rng.range(0.04, 0.96)) / count;
    const wave = frequency * u + drift;
    const s = u * (0.72 + 0.28 * u);
    const radius = root + (edge - root) * s;
    const breadth = width * (inner ? 0.057 + 0.082 * u : 0.19 + 0.63 * u);
    const radial = rng.bell() * breadth;
    const across = rng.bell() * breadth;
    const vertical = rng.bell() * breadth;

    // Keep the winding monotone. Dense knots came from several arms
    // folding back at the same parameter and abruptly changing direction.
    const weave = 0.073 * sin(8 * u + drift) + 0.026 * sin(wave + phase);
    const azimuth = angle0 - pitch * Math.log(radius / root) + weave;
    const a = azimuth + across / radius;

    // Let neighbouring fibres ride a common swell. A few finer streams
    // shear away and curl back around it in the radial / vertical plane.
    // Leave the throat smooth and keep the same eddies in both scenes.
    const swell = sin(2 * azimuth - 0.47 * radius + sin(azimuth + 0.26 * radius));
    const curl = wave + 1.16 * swell;
    const eddy = sin(curl);
    const wake = smoothstep((radius - 5.16) / 3.4) * (inner ? 0.64 : 0.92 + 1.14 * u);
    const depth = wake * (wisp ? 0.98 : 0.33);
    const r = radius + radial + (radius - root) * (reach - 1)
      + wake * 0.69 * swell + depth * eddy - (white ? 3.36 * (1 - u) : 0);
    const lift = inner ? 0.05 : 0.13 + 0.66 * u;
    const loft = lift * sin(phase + wave * 0.4) + vertical * 0.73
      + depth * cos(curl) * (white ? 1.04 : 0.78);
    // Ease toward the shader's jet boundary without clipping the dust.
    const height = white ? loft : loft / Math.sqrt(1 + loft * loft / discHeightSquared);
    const fibre = 0.88 + 0.22 * sin(wave + sin(wave * 1.61))
      + 0.14 * cos(wave * 2.87 + strand) + 0.07 * sin(wave * 6.1);
    const taper = smoothstep(u * (inner ? 12 : 7)) *
      smoothstep((1 - u) * 3.6) * (1 - u * 0.25);
    const star = rng.chance(spread ? 0.013 : 0.001);
    const light = 0.97 + 0.26 * swell + 0.23 * sin(1.47 * wave - phase + eddy);
    const size = (star ? 1.07 : (inner ? 0.36 : 0.58) * weight * fibre * rng.range(0.76, 1.11)) *
      (spread ? 0.88 : 1) * Math.sqrt(taper) * light;
    const hotTint = strand % 5 === 0 ? ice : inner ? amber : copper;
    const tint = white ? (cold ? amber : strand % 3 === 0 ? aqua : blue) : (cold ? blue : hotTint);
    c.write(r * cos(a), r * sin(a), height, size, tint,
      0.75 * u + 0.04 * strand + 0.05 * weave, spin, spread ? 0.48 : 0.98);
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
    const phase = TAU * strand / strands;
    const spray = strand > 9;
    for (let j = 0; j < count; j++) {
      const t = (grid[j] + rng.unit()) / count;
      const z = white ? 1.02 + t * 25 : 1.16 + t * 25;
      const gust = sin(10 * t + 1.6 * hand + 0.64 * sin(17 * t + phase));
      const wave = 0.59 * sin(7 * t + phase) + 0.09 * sin(16 * t + phase) + 0.36 * gust;
      const angle = t * (white ? 3.85 : 2.4) + phase + 0.44 * wave + rng.bell() * (spray ? 1.24 : 0.32);
      const reach = 0.21 + (white ? 3.6 : 1.75) * t;
      const scatter = rng.bell() * (spray ? 1.42 : 0.13);
      const radius = reach * (1 + scatter + 0.56 * wave + (strand % 3 === 1 ? 0.42 * gust : 0));
      const fade = (1 - t * t) * (1 - 0.34 * t) * (0.76 + 0.24 * sin(19 * t + phase) - 0.16 * gust);
      const size = rng.range(0.26, 0.86) * fade * (spray ? 0.78 : 1);
      const base = smoothstep(t * (white ? 6.5 : 4.8));
      // Both poles use plumeMotion. The reserved spin also tells the
      // shader to light the white jet as a jet throughout the morph.
      c.write(hand * radius * cos(angle) + 0.72 * reach * gust,
        hand * radius * sin(angle) + 0.38 * reach * sin(14 * t - hand), z * hand,
        size * base * (white ? 1.03 : 0.85), strand % 4 ? ice : blue, t, BIPOLAR_PLUME.spin, 0.94);
    }
  }
}

function disc(white) {
  return {
    seed: 0x7f30,
    mode: white ? MODE.OUTFLOW : MODE.ACCRETION,
    tilt: white ? { x: -0.97, y: 0.42 } : { x: -1.29, y: 0.3 },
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

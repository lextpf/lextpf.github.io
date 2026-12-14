import { clamp01, smootherstep } from './lib/random.js';
import { TUNNEL } from './lib/modes.js';
import { galaxy } from './formations/galaxy.js';
import { PROGRAM_CENTRE } from './formations/code-kit.js';

// The shader tilts the galaxy after adding its pivot. The pivot lies on
// the Z axis, so only the X rotation moves the nucleus in world space.
const GALAXY_Z = galaxy.pivot[2];

const ECLIPSE = {
  warm: 0.36, size: 1.03, exposure: 1.65, sat: 0.93, ring: 0.57,
  bloom: 0.49, bloomThreshold: 0.34, bloomMid: 0.52, bloomWide: 0.57,
  pulse: 0.54, pulseRate: 0.27, pulseWidth: 1.2, narrowPull: 1.56,
};

// Keep the score private to this page. In particular, stagePortrait adjusts
// the first two chapters in place, while generators need the original score
// to place their star fields deterministically across viewport changes.
const SHOTS = {
  hero: { fogFar: 240, holdPush: 0 },
  contact: {
    camX: PROGRAM_CENTRE[0], camY: PROGRAM_CENTRE[1], camZ: 57,
    tgtX: PROGRAM_CENTRE[0], tgtY: PROGRAM_CENTRE[1], tgtZ: 0,
    exposure: 1.98, opacity: 1, bloom: 0.38, bloomThreshold: 1.16,
  },
  overview: {
    // Let the processor emerge below the full-width introduction.
    camX: 24, camY: 41, camZ: 44, tgtX: 0, tgtY: 5.3, tgtZ: 0,
    fov: 41, focus: 60, opacity: 1, exposure: 1.82, bloomThreshold: 0.78,
    bloom: 0.66, sat: 1.34,
    pulse: 1.2, pulseRate: 0.35, narrowPull: 1.82,
  },
  career: {
    camX: 9, camY: 8, camZ: 69, tgtX: 0, tgtY: 0, tgtZ: 0,
    fov: 43, focus: 70, opacity: 1, exposure: 2.12, bloomThreshold: 0.61,
    bloom: 0.68, sat: 1.32,
    pulse: 0.85, pulseRate: 0.24, narrowPull: 1.55,
  },
  education: {
    camX: -4, camY: -7, camZ: 82, focus: 82, warm: 0, temp: -0.04,
    size: 1.19, opacity: 0.93, exposure: 1.98, sat: 0.86,
    bloom: 0.14, bloomThreshold: 1.46, bloomMid: 0.26, bloomWide: 0.15,
    pulse: 0.055, pulseRate: 0.08, narrowPull: 1.53,
  },
  projects: {
    tgtX: 0, tgtY: -GALAXY_Z * Math.sin(galaxy.tilt.x), tgtZ: GALAXY_Z * Math.cos(galaxy.tilt.x),
    narrowPull: 1.58, opacity: 1, exposure: 1.82, sat: 1.18, warm: 0.04,
    bloom: 0.15, bloomThreshold: 1.45, bloomMid: 0.2, bloomWide: 0.1,
    noise: 0.1, pulse: 0.13, pulseRate: 0.1,
  },
  opensource: {
    // Aim at the stationary throat so parallax moves only the surrounding wall.
    camY: 0, tgtY: 0, tgtZ: TUNNEL.zMin + TUNNEL.length * TUNNEL.throatAt,
    size: 1.26, exposure: 3.22, sat: 1.34,
    bloom: 0.8, bloomThreshold: 0.56, bloomMid: 0.72, bloomWide: 0.64,
  },
  stack: ECLIPSE,
  hobbies: ECLIPSE,
  closing: {
    size: 1.08, opacity: 1, exposure: 1.75, sat: 0.94,
    bloom: 0.51, bloomThreshold: 0.29, bloomMid: 0.52, bloomWide: 0.57,
    pulse: 0.54, pulseRate: 0.27, pulseWidth: 1.2, narrowPull: 1.62,
  },
};

const MOVES = {
  hero: { morphStart: 0.06, morphEnd: 0.88, camDelay: 0.16 },
  overview: { holdPush: 0.055, holdYaw: 9, arc: 4.8 },
  career: { holdPush: 0.045, holdYaw: -12, arc: 5.2 },
  education: {
    holdPush: 0.06, holdYaw: 5, morphStart: 0.1, morphEnd: 0.9,
    arc: 6, stagger: 0.58, streak: 0.93, camDelay: 0.12,
  },
  projects: { holdYaw: 4, holdPush: 0.045, clockRate: 0.34, spinFromScroll: 1.1 },
  hobbies: {
    holdPush: 0.048, morphStart: 0.09, morphEnd: 0.88,
    pinch: 0, stagger: 0.018, arc: 0, camDelay: 0.1,
  },
};

export function flightScore(source, reduced) {
  return source.map(c => {
    const shot = { ...c, ...SHOTS[c.id], ...(!reduced && MOVES[c.id]) };
    if (reduced) {
      shot.pulse = Math.min(shot.pulse, c.pulse);
      shot.pulseRate = Math.min(shot.pulseRate, c.pulseRate);
    }
    return shot;
  });
}

// Only the cover needs a lens shift to fit its plate. Keep the remaining
// scenes centred while the entries alternate sides.
export function placeFlightColumns(chapters, stacked, aspect = 1) {
  for (const c of chapters) {
    if (c.id !== 'hero') c.frameX = 0;
    if (c.id === 'contact') {
      // Fit the ring to the shorter side. Invert reframe() so rotating a
      // phone or crossing the tablet breakpoint cannot crop the circle.
      const fit = stacked ? Math.max(1, 1 / aspect) : 1;
      c.camX = c.tgtX = PROGRAM_CENTRE[0] / (stacked ? 0.22 : 1);
      c.camY = stacked ? (PROGRAM_CENTRE[1] - 2.2) / 0.7 : PROGRAM_CENTRE[1];
      c.narrowPull = stacked ? fit / (aspect < 0.8 ? 1.34 : 1.16) : 1;
      c.size = 1.06 * Math.pow(fit, 0.65);
    }
    if (c.id === 'projects') c.size = stacked ? 1.38 : 1.15;
    if (c.id === 'stack') {
      // On phones the artwork sits between the heading and the Tools list.
      c.tgtY = stacked ? -13.6 : 0;
      c.camY = stacked ? -17 : 2.5;
    }
  }
}

// On initial scroll the engraved SVG and QR still surround the fixed
// canvas's subject. Follow the actual page displacement while they fade,
// then release the camera smoothly into the first traversal. The distance
// is in CSS pixels, independent of resolution and the particle budget.
export function trackOpening(state, scrollY, heroHeight, height, stacked) {
  if (!heroHeight || scrollY <= 0 || scrollY >= heroHeight * 0.53) return;
  const t = scrollY / heroHeight;
  // Both covers now put the portrait above the title. Bring the face back
  // into the centre as the title clears, before the upper rim leaves view.
  const stop = stacked ? 0.2 : 0.18;
  const release = smootherstep((t - stop) / (0.53 - stop));
  const carried = t + (stop - t) * smootherstep((t - stop + 0.06) / 0.12);
  const pixels = carried * heroHeight * (1 - release);
  const offset = (state.camZ - state.tgtZ) * Math.tan(state.fov * Math.PI / 360) * 2 * pixels / height;
  state.camY -= offset;
  state.tgtY -= offset;
}

// A curved dolly between the two regular camera poses. The same damped
// camera head drives both, so a reversal tracks back along the arc. Position
// and first derivative are zero at both ends, including on an anchor jump.
export function moveFlightCamera(state, timeline, stacked) {
  const p = timeline.camEff;
  const i = Math.floor(p);
  const id = timeline.chapters[i]?.id;
  if (id !== 'hero' && id !== 'education' && id !== 'hobbies') return;
  const t = clamp01(p - i);
  const envelope = Math.sin(Math.PI * t) ** 2;
  // As the two surfaces break into individual streaks, let the scattered
  // light bloom, then return to the destination's grade on approach.
  const light = id === 'education' ? envelope * 0.21 : envelope;
  state.exposure *= 1 + light * (id === 'hobbies' ? 0.42 : 0.78);
  state.bloom += light * 0.36;
  state.bloomThreshold *= 1 - light * 0.54;
  state.bloomWide += light * 0.32;
  if (stacked && timeline.chapters[i].scene === 'avatar') {
    // The eroding face streams to its right. Lead that stream enough for
    // the emerging program to fit on screen before the last points arrive.
    state.frameX -= envelope * 0.22;
  }
  const yaw = envelope * (id === 'education' ? 0.44 : id === 'hobbies' ? -0.33 : 0.12);
  const push = 1 - envelope * (id === 'education' ? 0.23 : id === 'hobbies' ? 0.31 : 0.085);
  const x = state.camX - state.tgtX, z = state.camZ - state.tgtZ;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  state.camX = state.tgtX + (x * c + z * s) * push;
  state.camZ = state.tgtZ + (z * c - x * s) * push;
  state.camY = state.tgtY + (state.camY - state.tgtY) * push;
}

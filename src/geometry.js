import { SURFACE_CHARS, MATRIX_TOKENS, LOVE_STREAM } from "./themes.js?v=13";

// Deterministic PRNG so the bouquet structure is consistent across reloads
function createRng(seed = 20261225) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rotatePoint(x, y, z, rx, ry, rz) {
  // Rotate X
  const cx = Math.cos(rx), sx = Math.sin(rx);
  let y1 = y * cx - z * sx;
  let z1 = y * sx + z * cx;
  // Rotate Y
  const cy = Math.cos(ry), sy = Math.sin(ry);
  let x2 = x * cy + z1 * sy;
  let z2 = -x * sy + z1 * cy;
  // Rotate Z
  const cz = Math.cos(rz), sz = Math.sin(rz);
  let x3 = x2 * cz - y1 * sz;
  let y3 = x2 * sz + y1 * cz;
  return [x3, y3, z2];
}

function pickSurfaceChar(rng, matrixBias = 0.22) {
  if (rng() < matrixBias) {
    return MATRIX_TOKENS[Math.floor(rng() * MATRIX_TOKENS.length)];
  }
  return SURFACE_CHARS[Math.floor(rng() * SURFACE_CHARS.length)];
}

function pickLoveChar(streamIdx, rng, matrixBias = 0.14) {
  if (rng() < matrixBias) {
    return MATRIX_TOKENS[Math.floor(rng() * MATRIX_TOKENS.length)];
  }
  return LOVE_STREAM[streamIdx % LOVE_STREAM.length];
}

/**
 * Generates a single 3D tulip with 2 alternating rings (3 inner + 3 outer cupped petals)
 * forming the classic tall goblet silhouette, transitioning from a tight pointed bud.
 */
function generateTulip(rng, options) {
  const {
    cx,
    cy,
    cz,
    scale = 1.0,
    tiltX = -0.18,
    tiltY = 0,
    tiltZ = 0,
    roseIndex = 0,
    appearStart = 0,
    appearEnd = 0,
  } = options;

  const points = [];
  let streamCursor = Math.floor(rng() * LOVE_STREAM.length);

  // 2 alternating rings of 3 tall, cupped petals (6 petals total per tulip)
  // Classic tulip chalice: rounded bulbous base tapering gently into overlapping upright tips
  const rings = [
    { count: 3, offset: 0, rBase: 2.5, belly: 17, topRadius: 11, height: 60, width: 27, cup: 8.0, isOuter: false },
    { count: 3, offset: Math.PI / 3, rBase: 4.5, belly: 21, topRadius: 15, height: 55, width: 30, cup: 9.0, isOuter: true },
  ];

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];

    for (let p = 0; p < ring.count; p++) {
      const theta = (p / ring.count) * Math.PI * 2 + ring.offset + (rng() - 0.5) * 0.04;
      const petalHeight = ring.height * scale;
      const petalWidth = ring.width * scale;

      const vSteps = 16;
      const uSteps = 13;

      for (let iv = 0; iv < vSteps; iv++) {
        const v = iv / (vSteps - 1); // 0 = base, 1 = tip
        for (let iu = 0; iu < uSteps; iu++) {
          const u = (iu / (uSteps - 1)) * 2 - 1; // -1 to +1

          // Teardrop tulip petal width: broad rounded belly (v~0.42), tapering smoothly to a soft tip at v=1
          const widthProfile = Math.sin(Math.pow(v, 0.58) * Math.PI) * (1 - 0.25 * Math.pow(v, 2));
          const localW = u * petalWidth * 0.52 * (0.14 + 0.86 * widthProfile);

          // Transverse cup curvature
          const cupDepth = (1 - u * u) * ring.cup * scale * Math.sin(v * Math.PI * 0.92);

          // Classic tulip chalice profile:
          // - swells smoothly from narrow stem base (v=0) to widest rounded belly at v~0.42
          // - curves gently inward toward topRadius at v=1 (no boxy flare)
          const bellyCurve = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.82);
          const rOut =
            ring.rBase * scale * (1 - v) +
            bellyCurve * ring.belly * scale +
            Math.pow(v, 2.0) * (ring.topRadius - ring.belly * 0.52) * scale;
          const py = -(Math.pow(v, 0.92) * petalHeight) + 24 * scale;
          const pxLocal = rOut - cupDepth * 0.34;
          const pzLocal = localW;

          // Closed tulip bud profile: sleek, narrow, pointed torpedo bud
          const budSwell = Math.sin(v * Math.PI * 0.96) * (ring.isOuter ? 8.5 : 6.2) * scale;
          const budR = 1.8 * scale + budSwell * (1 - 0.42 * v);
          const budPy = -(v * petalHeight * 1.03) + 25 * scale;
          const budPxLocal = budR - cupDepth * 0.14;
          const budPzLocal = localW * (0.45 - 0.22 * v);

          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const rx = pxLocal * cosT - pzLocal * sinT;
          const rz = pxLocal * sinT + pzLocal * cosT;

          const brx = budPxLocal * cosT - budPzLocal * sinT;
          const brz = budPxLocal * sinT + budPzLocal * cosT;

          const [wx, wy, wz] = rotatePoint(rx, py, rz, tiltX, tiltY, tiltZ);
          const [bwx, bwy, bwz] = rotatePoint(brx, budPy, brz, tiltX, tiltY, tiltZ);

          // Shading: dark base where petals meet the stem, clear inner/outer petal contrast,
          // and crisp bright rim along the top and outer side edges for high visibility.
          const isTopRim = v >= 0.88;
          const isSideRim = v > 0.3 && Math.abs(u) >= 0.86;
          const isRim = isTopRim || isSideRim;

          let colorRole = "mid";
          if (v < 0.2) {
            colorRole = "shadow";
          } else if (isRim) {
            colorRole = "rim";
          } else if (!ring.isOuter) {
            colorRole = v < 0.52 ? "core" : "mid";
          } else {
            colorRole = v < 0.38 ? "core" : v < 0.72 ? "mid" : "outer";
          }

          const alphaBase = isRim ? 0.98 : v < 0.2 ? 0.62 : 0.82 + 0.16 * v;
          const sizeBias = (isRim ? 0.38 : 0.32) * (0.88 + 0.12 * scale);
          const ch = pickLoveChar(streamCursor++, rng, isRim ? 0.05 : 0.09);

          points.push({
            x: cx + wx,
            y: cy + wy,
            z: cz + wz,
            bx: cx + bwx,
            by: cy + bwy,
            bz: cz + bwz,
            ox: cx,
            oy: cy,
            oz: cz,
            kind: "rose",
            roseIndex,
            appearStart,
            appearEnd,
            colorRole,
            char: ch,
            alpha: Math.min(0.98, alphaBase),
            sizeBias,
            phase: rng() * Math.PI * 2,
          });
        }
      }
    }
  }

  // Subtle dark green tulip base/calyx cap where the stem meets the cup
  for (let s = 0; s < 6; s++) {
    const sAng = (s / 6) * Math.PI * 2;
    for (let iv = 0; iv < 3; iv++) {
      const v = iv / 2;
      const rSep = (3 + v * 6) * scale;
      const pySep = (22 + v * 5) * scale;
      const rx = rSep * Math.cos(sAng);
      const rz = rSep * Math.sin(sAng);
      const [wx, wy, wz] = rotatePoint(rx, pySep, rz, tiltX, tiltY, tiltZ);
      points.push({
        x: cx + wx,
        y: cy + wy,
        z: cz + wz,
        bx: cx + wx * 0.6,
        by: cy + wy * 0.6,
        bz: cz + wz * 0.6,
        ox: cx,
        oy: cy,
        oz: cz,
        kind: "rose",
        roseIndex,
        appearStart,
        appearEnd,
        colorRole: "stemDark",
        char: pickSurfaceChar(rng, 0.4),
        alpha: 0.84,
        sizeBias: 0.52 * scale,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  return points;
}

/**
 * Generates stems, leaves, translucent dot-matrix wrapping, ribbon bow, and hanging gift tag.
 */
function generateBouquetBody(rng, tulipSpecs) {
  const points = [];
  const waistY = 112;
  const bottomY = 238;

  // 1. Stems from each tulip converging through the ribbon waist (each stem appears right before its bud)
  tulipSpecs.forEach((rc, idx) => {
    const stemStart = idx === 0 ? 0.1 : Math.max(0.5, rc.appearStart - 0.35);
    const stemEnd = stemStart + 0.65;
    const steps = 38;
    const endX = rc.cx * 0.22 + (idx % 2 === 0 ? -4 : 4);
    const endZ = rc.cz * 0.25;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = rc.cy + 18 + t * (bottomY - (rc.cy + 18));
      // Smooth S-curve through waistY
      const waistFactor = Math.exp(-Math.pow((y - waistY) / 48, 2));
      const x = rc.cx * (1 - t) * (1 - 0.85 * waistFactor) + endX * t;
      const z = rc.cz * (1 - t) * (1 - 0.85 * waistFactor) + endZ * t;

      // 3 points around stem thickness
      for (let s = 0; s < 3; s++) {
        const ang = (s / 3) * Math.PI * 2 + i * 0.4;
        const rad = 2.4;
        points.push({
          x: x + Math.cos(ang) * rad,
          y,
          z: z + Math.sin(ang) * rad,
          kind: "body",
          appearStart: stemStart + t * 0.25,
          appearEnd: stemEnd + t * 0.25,
          colorRole: s === 0 ? "stemLight" : "stemDark",
          char: pickSurfaceChar(rng, 0.35),
          alpha: 0.82,
          sizeBias: 0.82,
          phase: rng() * Math.PI * 2,
        });
      }
    }
  });

  // 2. Long, graceful sword-shaped tulip leaves hugging the stems & framing the blooms
  const leafCount = 16;
  for (let l = 0; l < leafCount; l++) {
    const ang = (l / leafCount) * Math.PI * 2 + rng() * 0.18;
    const baseR = 46 + rng() * 34;
    const bx = Math.cos(ang) * baseR * 0.55;
    const bz = Math.sin(ang) * baseR * 0.45;
    const by = 48 + rng() * 24;
    const leafStart = 1.6 + (l / leafCount) * 5.2;

    for (let iv = 0; iv < 14; iv++) {
      const v = iv / 13; // 0 = lower stem base, 1 = tall pointed tip
      const w = Math.sin(Math.pow(v, 0.65) * Math.PI) * 12;
      const archOut = Math.pow(v, 1.35) * 48;
      for (let iu = -2; iu <= 2; iu++) {
        const u = iu / 2;
        const lx = bx + Math.cos(ang) * archOut - Math.sin(ang) * u * w;
        const lz = bz + Math.sin(ang) * archOut + Math.cos(ang) * u * w;
        const ly = by - v * 128 + Math.pow(v, 2.2) * 18;
        const isVeinOrEdge = iu === 0 || Math.abs(iu) === 2 || v > 0.88;
        points.push({
          x: lx,
          y: ly,
          z: lz,
          kind: "body",
          appearStart: leafStart + v * 0.45,
          appearEnd: leafStart + 0.85 + v * 0.45,
          colorRole: isVeinOrEdge ? "stemLight" : "stemDark",
          char: pickSurfaceChar(rng, 0.28),
          alpha: isVeinOrEdge ? 0.88 : 0.72,
          sizeBias: isVeinOrEdge ? 0.84 : 0.78,
          phase: rng() * Math.PI * 2,
        });
      }
    }
  }

  // 2b. Delicate baby's breath clusters tucked gently between tulips (appears after buds)
  const breathCount = 14;
  for (let b = 0; b < breathCount; b++) {
    const ang = (b / breathCount) * Math.PI * 2 + 0.18;
    const rad = 52 + rng() * 72;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad * 0.76;
    const cy = -86 + rng() * 40;
    const bStart = 6.8 + (b / breathCount) * 1.4;
    for (let f = 0; f < 5; f++) {
      const fx = cx + (rng() - 0.5) * 20;
      const fy = cy + (rng() - 0.5) * 16;
      const fz = cz + (rng() - 0.5) * 20;
      points.push({
        x: fx,
        y: fy,
        z: fz,
        kind: "body",
        appearStart: bStart,
        appearEnd: bStart + 0.9,
        colorRole: "sparkleWarm",
        char: rng() < 0.5 ? "*" : "+",
        alpha: 0.82,
        sizeBias: 0.86,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // 3. Bouquet wrapping: sweeps up and wraps around the bouquet AFTER the buds appear (7.8s..10.5s)
  const wrapRows = 72;
  for (let r = 0; r < wrapRows; r++) {
    const tv = r / (wrapRows - 1); // 0 = top rim (-82), 1 = bottom (234)
    const y = -82 + tv * 316;

    // Hourglass profile pinched at waistY
    let radius;
    if (y < waistY) {
      const k = (waistY - y) / (waistY - -82);
      radius = 28 + Math.pow(k, 0.78) * 144;
    } else {
      const k = (y - waistY) / (234 - waistY);
      radius = 28 + Math.pow(k, 0.9) * 36;
    }

    const cols = Math.floor(38 + radius * 0.42);
    for (let c = 0; c < cols; c++) {
      const theta = (c / cols) * Math.PI * 2 + (r % 2) * 0.08;
      // Pleat folds
      const pleat = Math.sin(theta * 9 + tv * 2.2) * (4 + (1 - tv) * 7);
      const rr = radius + pleat;
      const x = Math.cos(theta) * rr;
      const z = Math.sin(theta) * rr * 0.82;

      // Bottom-to-top + circumferential wrap-around reveal (7.8s -> 10.4s)
      const wrapOrder = (1 - tv) * 0.72 + (c / cols) * 0.28;
      const wStart = 7.8 + wrapOrder * 1.9;
      const wEnd = wStart + 0.75;

      const isEdge = tv < 0.08 || Math.abs(pleat) > 5.0;
      points.push({
        x,
        y,
        z,
        kind: "body",
        appearStart: wStart,
        appearEnd: wEnd,
        colorRole: isEdge ? "wrapHi" : "wrapLo",
        char: pickSurfaceChar(rng, 0.62),
        alpha: isEdge ? 0.84 : 0.58,
        sizeBias: isEdge ? 0.82 : 0.72,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // 4. Silk Ribbon Bow tying around the wrapped bouquet (10.2s..11.8s)
  for (let i = 0; i < 65; i++) {
    const theta = (i / 65) * Math.PI * 2;
    for (let h = -2; h <= 2; h++) {
      const r = 30 + Math.abs(h) * 0.6;
      points.push({
        x: Math.cos(theta) * r,
        y: waistY + h * 3.2,
        z: Math.sin(theta) * r * 0.84,
        kind: "ribbon",
        appearStart: 10.2,
        appearEnd: 11.2,
        colorRole: Math.abs(h) === 2 ? "ribbonCream" : "ribbonShade",
        char: pickSurfaceChar(rng, 0.45),
        alpha: 0.88,
        sizeBias: 0.9,
        phase: rng() * Math.PI * 2,
        twinkle: rng() < 0.22,
      });
    }
  }

  // Left & Right Bow Loops
  [-1, 1].forEach((side) => {
    const loopSteps = 44;
    for (let i = 0; i < loopSteps; i++) {
      const t = (i / (loopSteps - 1)) * Math.PI * 2;
      // Figure-loop parametric curve
      const lx = side * (16 + 38 * Math.sin(t * 0.5) * Math.sin(t * 0.5) + 12 * Math.cos(t));
      const ly = waistY - 8 + Math.sin(t) * 20 - Math.sin(t * 0.5) * 8;
      const lz = 30 + Math.cos(t) * 9;

      for (let w = -3; w <= 3; w++) {
        const isBorder = Math.abs(w) >= 2;
        points.push({
          x: lx + side * w * 0.7,
          y: ly + w * 2.2,
          z: lz + (3 - Math.abs(w)) * 1.4,
          kind: "ribbon",
          appearStart: 10.4,
          appearEnd: 11.5,
          colorRole: isBorder ? "ribbonCream" : "ribbonShade",
          char: pickSurfaceChar(rng, 0.5),
          alpha: isBorder ? 0.95 : 0.74,
          sizeBias: isBorder ? 0.95 : 0.82,
          phase: rng() * Math.PI * 2,
          twinkle: rng() < 0.28,
        });
      }
    }

    // Hanging ribbon tails
    for (let i = 0; i < 42; i++) {
      const t = i / 41;
      const tx = side * (10 + t * 28 + Math.sin(t * 4.5) * 4);
      const ty = waistY + 6 + t * 116;
      const tz = 30 + Math.sin(t * 3.1) * 5;
      for (let w = -3; w <= 3; w++) {
        const isBorder = Math.abs(w) === 3;
        points.push({
          x: tx + w * 2.4,
          y: ty,
          z: tz,
          kind: "ribbon",
          appearStart: 10.6,
          appearEnd: 11.8,
          colorRole: isBorder ? "ribbonCream" : "ribbonShade",
          char: pickSurfaceChar(rng, 0.48),
          alpha: isBorder ? 0.92 : 0.72,
          sizeBias: 0.86,
          phase: rng() * Math.PI * 2,
          twinkle: rng() < 0.2,
        });
      }
    }
  });

  // 5. Hanging Gift Tag (string + tag anchor for crisp dynamic text rendering)
  const tagAnchor = { x: 26, y: waistY + 12, z: 34 };
  const tagCenter = { x: 74, y: waistY + 52, z: 42 };
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    points.push({
      x: tagAnchor.x + (tagCenter.x - 28 - tagAnchor.x) * t,
      y: tagAnchor.y + (tagCenter.y - 10 - tagAnchor.y) * t + Math.sin(t * Math.PI) * 5,
      z: tagAnchor.z + (tagCenter.z - tagAnchor.z) * t,
      kind: "ribbon",
      appearStart: 11.0,
      appearEnd: 12.0,
      colorRole: "ribbonCream",
      char: ".",
      alpha: 0.85,
      sizeBias: 0.8,
      phase: 0,
    });
  }

  return { points, tagCenter };
}

/**
 * Generates ambient floating/drifting petals around the bouquet.
 */
function generateDriftingPetals(rng, count = 26) {
  const petals = [];
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 120 + rng() * 190;
    petals.push({
      baseX: Math.cos(angle) * dist,
      baseY: -220 + rng() * 440,
      baseZ: Math.sin(angle) * dist * 0.7,
      speedY: 12 + rng() * 18,
      swayAmp: 12 + rng() * 18,
      swayFreq: 0.5 + rng() * 0.8,
      phase: rng() * Math.PI * 2,
      rotSpeed: (rng() - 0.5) * 1.4,
      scale: 0.55 + rng() * 0.65,
      chars: Array.from({ length: 7 }, () => pickSurfaceChar(rng, 0.25)),
    });
  }
  return petals;
}

export function createBouquetScene() {
  const rng = createRng(20261225);

  // 19 tulips filling the dome across front, sides, crown, and back—appearing one bud by one bud (0s..7.7s)
  const tulipSpecs = [
    // Center hero tulip
    { cx: 0, cy: -102, cz: 24, scale: 0.96, tiltX: -0.14, tiltY: 0.0, tiltZ: 0.0, appearStart: 0, appearEnd: 0 },
    // Inner-mid ring (6 tulips)
    { cx: -62, cy: -118, cz: 18, scale: 0.84, tiltX: -0.18, tiltY: -0.26, tiltZ: -0.15, appearStart: 1.8, appearEnd: 2.4 },
    { cx: 62, cy: -116, cz: 18, scale: 0.84, tiltX: -0.18, tiltY: 0.26, tiltZ: 0.15, appearStart: 2.15, appearEnd: 2.75 },
    { cx: -42, cy: -156, cz: -14, scale: 0.82, tiltX: -0.1, tiltY: -0.18, tiltZ: -0.1, appearStart: 2.5, appearEnd: 3.1 },
    { cx: 42, cy: -154, cz: -14, scale: 0.82, tiltX: -0.1, tiltY: 0.18, tiltZ: 0.1, appearStart: 2.85, appearEnd: 3.45 },
    { cx: -38, cy: -62, cz: 46, scale: 0.8, tiltX: -0.28, tiltY: -0.18, tiltZ: -0.1, appearStart: 3.2, appearEnd: 3.8 },
    { cx: 38, cy: -60, cz: 46, scale: 0.8, tiltX: -0.28, tiltY: 0.18, tiltZ: 0.1, appearStart: 3.55, appearEnd: 4.15 },
    // Outer ring & upper crown (8 tulips)
    { cx: -102, cy: -94, cz: 2, scale: 0.8, tiltX: -0.2, tiltY: -0.42, tiltZ: -0.24, appearStart: 3.9, appearEnd: 4.5 },
    { cx: 102, cy: -92, cz: 2, scale: 0.8, tiltX: -0.2, tiltY: 0.42, tiltZ: 0.24, appearStart: 4.25, appearEnd: 4.85 },
    { cx: 0, cy: -178, cz: -26, scale: 0.8, tiltX: -0.06, tiltY: 0.0, tiltZ: 0.0, appearStart: 4.6, appearEnd: 5.2 },
    { cx: -86, cy: -148, cz: -24, scale: 0.78, tiltX: -0.12, tiltY: -0.34, tiltZ: -0.2, appearStart: 4.95, appearEnd: 5.55 },
    { cx: 86, cy: -146, cz: -24, scale: 0.78, tiltX: -0.12, tiltY: 0.34, tiltZ: 0.2, appearStart: 5.3, appearEnd: 5.9 },
    { cx: -92, cy: -46, cz: 28, scale: 0.78, tiltX: -0.3, tiltY: -0.4, tiltZ: -0.24, appearStart: 5.65, appearEnd: 6.25 },
    { cx: 92, cy: -44, cz: 28, scale: 0.78, tiltX: -0.3, tiltY: 0.4, tiltZ: 0.24, appearStart: 6.0, appearEnd: 6.6 },
    { cx: 0, cy: -44, cz: 58, scale: 0.78, tiltX: -0.34, tiltY: 0.0, tiltZ: 0.0, appearStart: 6.3, appearEnd: 6.9 },
    // Back-side fill for full 360° volume (4 tulips)
    { cx: -56, cy: -124, cz: -52, scale: 0.78, tiltX: 0.14, tiltY: 2.75, tiltZ: -0.12, appearStart: 6.6, appearEnd: 7.2 },
    { cx: 56, cy: -122, cz: -52, scale: 0.78, tiltX: 0.14, tiltY: -2.75, tiltZ: 0.12, appearStart: 6.85, appearEnd: 7.45 },
    { cx: 0, cy: -144, cz: -62, scale: 0.78, tiltX: 0.16, tiltY: 3.14, tiltZ: 0.0, appearStart: 7.05, appearEnd: 7.65 },
    { cx: 0, cy: -86, cz: -56, scale: 0.76, tiltX: 0.24, tiltY: 3.14, tiltZ: 0.0, appearStart: 7.2, appearEnd: 7.75 },
  ];

  const allPoints = [];
  tulipSpecs.forEach((spec, idx) => {
    const tulipPts = generateTulip(rng, { ...spec, roseIndex: idx });
    allPoints.push(...tulipPts);
  });

  const { points: bodyPts, tagCenter } = generateBouquetBody(rng, tulipSpecs);
  allPoints.push(...bodyPts);

  const driftingPetals = generateDriftingPetals(rng, 24);

  return {
    points: allPoints,
    tagCenter,
    driftingPetals,
    heroCenter: { x: 0, y: -102, z: 22 },
  };
}

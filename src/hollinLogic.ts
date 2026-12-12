export const WASH_RES = 256;
export const WASH_WORLD_SIZE = 128; // -64 .. +64
export const WASH_HALF = WASH_WORLD_SIZE * 0.5;
export const WASH_CELL_SIZE = WASH_WORLD_SIZE / WASH_RES; // 0.5m

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  kind: string;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: string;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function hash2D(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function shoreZ(x: number): number {
  return (
    0.5 +
    1.4 * Math.sin(x * 0.07) -
    0.8 * Math.cos(x * 0.17) +
    0.0018 * x * x
  );
}

export function mainPathX(z: number): number {
  const t = Math.max(0, z - 1.0);
  const ramp = smoothstep(0, 6.0, t);
  return ramp * (2.6 * Math.sin(t * 0.085) + 1.2 * Math.sin(t * 0.032));
}

export function distanceToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-8) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function pathFactor(x: number, z: number): number {
  if (z < -0.5 || z > 95) return 0;
  // Main path from (0, 0.8) wandering south
  const px = mainPathX(z);
  const dMain = Math.abs(x - px);
  const fMain = 1 - smoothstep(0.85, 1.95, dMain);

  // Branch path from main path around z=13 west to cottage gate (-13.5, 18.5) and door (-17.5, 18.5)
  const branchStartX = mainPathX(13.0);
  const dBranch1 = Math.sqrt(
    distanceToSegmentSq(x, z, branchStartX, 13.0, -13.5, 18.5),
  );
  const dBranch2 = Math.sqrt(
    distanceToSegmentSq(x, z, -13.5, 18.5, -17.6, 18.5),
  );
  const fBranch = Math.max(
    1 - smoothstep(0.75, 1.65, dBranch1),
    1 - smoothstep(0.75, 1.55, dBranch2),
  );

  return Math.max(fMain, fBranch);
}

export function groundHeight(x: number, z: number): number {
  const sz = shoreZ(x);

  // Far wooded hills across the lake
  if (z < -72) {
    const hz = -72 - z;
    const base = Math.pow(hz, 1.15) * 0.24;
    const ridge =
      Math.sin(x * 0.045 + 0.5) * 3.8 +
      Math.cos(z * 0.055) * 2.4 +
      Math.sin((x + z) * 0.03) * 2.6;
    const fade = smoothstep(0, 18, hz);
    return Math.max(-1.6, -1.6 + base + ridge * fade);
  }

  // Lakebed
  if (z < sz) {
    const depth = sz - z;
    return -0.22 - Math.min(2.4, depth * 0.14);
  }

  // Land slope rising southward from the shore
  const dz = z - sz;
  let h = 0.0;
  if (dz < 3.5) {
    h = smoothstep(0, 3.5, dz) * 0.45;
  } else {
    const landDz = dz - 3.5;
    h = 0.45 + landDz * 0.052;
    // Gentle meadow undulation
    h +=
      Math.sin(x * 0.06) * Math.cos(z * 0.05) * 0.42 +
      Math.sin(x * 0.13 + z * 0.09) * 0.18;
  }

  // Far rolling fields behind and on flanks
  const farR = Math.max(0, Math.hypot(x, Math.max(0, z - 25)) - 58);
  if (farR > 0) {
    h +=
      Math.pow(farR, 1.12) * 0.08 +
      Math.sin(x * 0.04) * Math.sin(z * 0.035) * 2.1 * smoothstep(0, 25, farR);
  }

  // Flatten slightly under cottage & front garden pad (-25..-14, 15..22)
  const cotX = smoothstep(6.8, 3.2, Math.abs(x + 20.5));
  const cotZ = smoothstep(5.5, 2.8, Math.abs(z - 18.5));
  const cotPad = cotX * cotZ;
  if (cotPad > 0) {
    const targetCotH = 1.25;
    h = h + (targetCotH - h) * cotPad * 0.92;
  }

  // Gently flatten along the sandy path
  const pf = pathFactor(x, z);
  if (pf > 0 && dz > 1.5) {
    const smoothH = 0.45 + Math.max(0, dz - 3.5) * 0.05;
    h = h + (smoothH - h) * pf * 0.45;
  }

  return h;
}

export function jettyDeckY(z: number): number {
  // Smooth ramp from z=1.5 up to z=-0.4 at height 0.68
  const t = smoothstep(1.5, -0.4, z);
  const shoreY = groundHeight(0, 1.5);
  return shoreY + (0.68 - shoreY) * t;
}

export function isOnJettyZone(x: number, z: number): boolean {
  return Math.abs(x) <= 1.1 && z <= 1.5 && z >= -29.8;
}

export function walkSurfaceHeight(x: number, z: number): number {
  const gh = groundHeight(x, z);
  if (isOnJettyZone(x, z)) {
    return Math.max(gh, jettyDeckY(z));
  }
  return gh;
}

export function resolveWalkerConstraints(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  circles: CircleCollider[],
  boxes: BoxCollider[],
  walkerRadius = 0.36,
): { x: number; z: number } {
  let x = clamp(nextX, -58, 58);
  let z = clamp(nextZ, -29.55, 58);

  const wasOnJetty = Math.abs(prevX) <= 1.05 && prevZ < 0.8;
  const inJettyCorridor = Math.abs(x) <= 1.05 && z <= 1.3;

  if (wasOnJetty && z < 0.4) {
    // Keep walker on jetty deck laterally and stop before end post
    x = clamp(x, -0.82, 0.82);
    z = clamp(z, -29.45, 1.5);
  } else if (inJettyCorridor) {
    // Entering or walking on jetty
    if (z < 0.2) {
      x = clamp(x, -0.82, 0.82);
    }
    z = Math.max(z, -29.45);
  } else {
    // Cannot walk into the lake! Keep slightly above shoreline
    const minLandZ = shoreZ(x) + 0.35;
    if (z < minLandZ) {
      z = minLandZ;
    }
  }

  // Push out from boxes
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const exMinX = b.minX - walkerRadius;
    const exMaxX = b.maxX + walkerRadius;
    const exMinZ = b.minZ - walkerRadius;
    const exMaxZ = b.maxZ + walkerRadius;
    if (x > exMinX && x < exMaxX && z > exMinZ && z < exMaxZ) {
      const dxL = x - exMinX;
      const dxR = exMaxX - x;
      const dzT = z - exMinZ;
      const dzB = exMaxZ - z;
      const m = Math.min(dxL, dxR, dzT, dzB);
      if (m === dxL) x = exMinX;
      else if (m === dxR) x = exMaxX;
      else if (m === dzT) z = exMinZ;
      else z = exMaxZ;
    }
  }

  // Push out from circles
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const minDist = c.r + walkerRadius;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq) || 0.001;
      x = c.x + (dx / d) * minDist;
      z = c.z + (dz / d) * minDist;
    }
  }

  return { x, z };
}

export interface WashState {
  data: Float32Array; // 256 * 256 * 4 (cov, firstTime, 0, 1)
  coveredCells: number;
  totalLandCells: number;
}

export function createWashState(): WashState {
  const count = WASH_RES * WASH_RES;
  const data = new Float32Array(count * 4);
  let totalLandCells = 0;
  for (let iy = 0; iy < WASH_RES; iy++) {
    const wz = (iy + 0.5) * WASH_CELL_SIZE - WASH_HALF;
    for (let ix = 0; ix < WASH_RES; ix++) {
      const wx = (ix + 0.5) * WASH_CELL_SIZE - WASH_HALF;
      const idx = (iy * WASH_RES + ix) * 4;
      data[idx] = 0; // coverage
      data[idx + 1] = 1e5; // firstTime
      data[idx + 2] = 0;
      data[idx + 3] = 1;
      if (wz >= shoreZ(wx) && Math.abs(wx) <= 58 && wz <= 58) {
        totalLandCells++;
      }
    }
  }
  return { data, coveredCells: 0, totalLandCells };
}

export function stampWash(
  wash: WashState,
  wx: number,
  wz: number,
  now: number,
  baseRadius = 3.6,
): boolean {
  let changed = false;
  const maxR = baseRadius + 0.85;
  const minIx = Math.max(0, Math.floor((wx - maxR + WASH_HALF) / WASH_CELL_SIZE));
  const maxIx = Math.min(
    WASH_RES - 1,
    Math.ceil((wx + maxR + WASH_HALF) / WASH_CELL_SIZE),
  );
  const minIy = Math.max(0, Math.floor((wz - maxR + WASH_HALF) / WASH_CELL_SIZE));
  const maxIy = Math.min(
    WASH_RES - 1,
    Math.ceil((wz + maxR + WASH_HALF) / WASH_CELL_SIZE),
  );

  for (let iy = minIy; iy <= maxIy; iy++) {
    const cz = (iy + 0.5) * WASH_CELL_SIZE - WASH_HALF;
    const dz = cz - wz;
    for (let ix = minIx; ix <= maxIx; ix++) {
      const cx = (ix + 0.5) * WASH_CELL_SIZE - WASH_HALF;
      const dx = cx - wx;
      const dist = Math.hypot(dx, dz);
      if (dist > maxR) continue;

      const wobble = (valueNoise2D(cx * 0.55 + 11.3, cz * 0.55 - 4.7) - 0.5) * 1.4;
      const rEdge = baseRadius + wobble;
      const cov = smoothstep(rEdge, rEdge - 1.15, dist);
      if (cov <= 0.005) continue;

      const reachTime = now + dist * 0.4;
      const idx = (iy * WASH_RES + ix) * 4;
      const oldCov = wash.data[idx];
      const oldTime = wash.data[idx + 1];

      if (cov > oldCov + 1e-4) {
        if (oldCov <= 0.25 && cov > 0.25) {
          if (cz >= shoreZ(cx) && Math.abs(cx) <= 58 && cz <= 58) {
            wash.coveredCells++;
          }
        }
        wash.data[idx] = cov;
        changed = true;
      }
      if (reachTime < oldTime && cov > 0.04) {
        wash.data[idx + 1] = reachTime;
        changed = true;
      }
    }
  }
  return changed;
}

export function getLocationCaption(x: number, z: number): string {
  if (Math.abs(x) < 3.6 && z < 0.2) {
    return "hollin water, the jetty";
  }
  if (Math.hypot(x - 42.5, z - 29.5) < 9.5) {
    return "hollin water, the beehives";
  }
  if (x > 9.5 && x < 47 && z > 3.5 && z < 36) {
    return "hollin water, the orchard";
  }
  if (x > -32 && x < -10.5 && z > 10.5 && z < 26.5) {
    return "hollin water, the cottage";
  }
  if (z < shoreZ(x) + 4.5) {
    return "hollin water, the shore";
  }
  if (pathFactor(x, z) > 0.35) {
    return "hollin water, the path";
  }
  return "hollin water, the meadow";
}

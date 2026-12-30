import type {
  AABBCollider,
  CompoundData,
  FloorLevel,
  RectBounds,
  Vec2,
} from '../types/compound';
import { extractCompoundColliders } from './collision';

export interface FloorNavGrid {
  floor: FloorLevel;
  bounds: RectBounds;
  cellSize: number;
  cols: number;
  rows: number;
  walkable: Uint8Array;
  regions: Int32Array;
  isWalkableCell(cx: number, cz: number): boolean;
  isWalkableWorld(x: number, z: number): boolean;
  worldToCell(x: number, z: number): { cx: number; cz: number };
  cellToWorld(cx: number, cz: number): Vec2;
  findNearestWalkableCell(
    cx: number,
    cz: number,
    requiredRegion?: number,
    maxRadiusCells?: number,
  ): { cx: number; cz: number } | null;
  findPath(start: Vec2, goal: Vec2, options?: { heuristicWeight?: number }): Vec2[] | null;
}

export interface NavWaypoint {
  x: number;
  z: number;
  floor: FloorLevel;
  rampId?: string;
}

export interface RampPortal {
  rampId: string;
  lowEntry: Vec2;
  lowInner: Vec2;
  highInner: Vec2;
  highEntry: Vec2;
  length: number;
}

export interface CompoundNavGrids {
  0: FloorNavGrid;
  1: FloorNavGrid;
  ramps: readonly RampPortal[];
  findCrossFloorPath(
    start: { x: number; z: number; floor: FloorLevel },
    goal: { x: number; z: number; floor: FloorLevel },
  ): NavWaypoint[] | null;
}

const SQRT2 = Math.SQRT2;
const DIRS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

class MinHeap {
  private readonly items: { idx: number; f: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(idx: number, f: number): void {
    this.items.push({ idx, f });
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].f <= this.items[i].f) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[i];
      this.items[i] = tmp;
      i = parent;
    }
  }

  pop(): { idx: number; f: number } | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const len = this.items.length;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < len && this.items[left].f < this.items[smallest].f) smallest = left;
        if (right < len && this.items[right].f < this.items[smallest].f) smallest = right;
        if (smallest === i) break;
        const tmp = this.items[i];
        this.items[i] = this.items[smallest];
        this.items[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }
}

function octileHeuristic(cx1: number, cz1: number, cx2: number, cz2: number): number {
  const dx = Math.abs(cx1 - cx2);
  const dz = Math.abs(cz1 - cz2);
  const minD = Math.min(dx, dz);
  const maxD = Math.max(dx, dz);
  return maxD + (SQRT2 - 1) * minD;
}

/**
 * Supercover grid line-of-sight test for safe path smoothing.
 * Checks every cell touched by segment (ax, az) -> (bx, bz) so smoothed paths never clip wall corners.
 */
function hasGridLineOfSight(
  grid: FloorNavGrid,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / (grid.cellSize * 0.35)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (!grid.isWalkableWorld(x, z)) {
      return false;
    }
  }
  return true;
}

export function buildFloorNavGrid(
  compound: CompoundData,
  floor: FloorLevel,
  colliders: readonly AABBCollider[],
  agentRadius = 0.42,
  cellSize = 0.5,
): FloorNavGrid {
  const { bounds } = compound;
  const cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cellSize));
  const rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cellSize));
  const total = cols * rows;
  const walkable = new Uint8Array(total);
  const regions = new Int32Array(total);

  const floorColliders = colliders.filter(
    (c) => c.active !== false && (c.floor === 'all' || c.floor === floor),
  );
  const upperSlabs =
    floor === 1
      ? compound.slabs.filter((s) => s.walkableFloor === 1)
      : [];

  const cellToWorld = (cx: number, cz: number): Vec2 => ({
    x: bounds.minX + (cx + 0.5) * cellSize,
    z: bounds.minZ + (cz + 0.5) * cellSize,
  });

  const worldToCell = (x: number, z: number): { cx: number; cz: number } => {
    const cx = Math.max(0, Math.min(cols - 1, Math.floor((x - bounds.minX) / cellSize)));
    const cz = Math.max(0, Math.min(rows - 1, Math.floor((z - bounds.minZ) / cellSize)));
    return { cx, cz };
  };

  for (let cz = 0; cz < rows; cz++) {
    for (let cx = 0; cx < cols; cx++) {
      const { x, z } = cellToWorld(cx, cz);

      // Stay inside outer bounds minus agent radius
      if (
        x < bounds.minX + agentRadius ||
        x > bounds.maxX - agentRadius ||
        z < bounds.minZ + agentRadius ||
        z > bounds.maxZ - agentRadius
      ) {
        continue;
      }

      // Floor 1: entire agent footprint must lie within the UNION of walkable upper slabs
      // (so abutting slabs like mezzanine + east wing connect seamlessly without a seam)
      if (floor === 1) {
        const inset = agentRadius * 0.7;
        const pointOnAnySlab = (px: number, pz: number): boolean => {
          for (const s of upperSlabs) {
            const halfW = s.width / 2;
            const halfD = s.depth / 2;
            if (
              px >= s.x - halfW &&
              px <= s.x + halfW &&
              pz >= s.z - halfD &&
              pz <= s.z + halfD
            ) {
              return true;
            }
          }
          return false;
        };
        const onSlabUnion =
          pointOnAnySlab(x, z) &&
          pointOnAnySlab(x - inset, z) &&
          pointOnAnySlab(x + inset, z) &&
          pointOnAnySlab(x, z - inset) &&
          pointOnAnySlab(x, z + inset);
        if (!onSlabUnion) continue;
      }

      // Keep floor-locked guards off interior stairs/ramps so they don't wander mid-ramp
      let blockedByRamp = false;
      for (const r of compound.ramps) {
        if (
          x >= r.minX - agentRadius * 0.4 &&
          x <= r.maxX + agentRadius * 0.4 &&
          z >= r.minZ - agentRadius * 0.4 &&
          z <= r.maxZ + agentRadius * 0.4
        ) {
          blockedByRamp = true;
          break;
        }
      }
      if (blockedByRamp) continue;

      // Inflate colliders by agentRadius
      let blocked = false;
      for (const box of floorColliders) {
        if (
          x >= box.minX - agentRadius &&
          x <= box.maxX + agentRadius &&
          z >= box.minZ - agentRadius &&
          z <= box.maxZ + agentRadius
        ) {
          blocked = true;
          break;
        }
      }

      if (!blocked) {
        walkable[cz * cols + cx] = 1;
      }
    }
  }

  // Flood-fill connected components (4-connected matches corner-safe reachability)
  let nextRegion = 1;
  const queue = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    if (walkable[i] === 0 || regions[i] !== 0) continue;
    const regionId = nextRegion++;
    let head = 0;
    let tail = 0;
    regions[i] = regionId;
    queue[tail++] = i;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % cols;
      const cz = (cur - cx) / cols;

      const neighbors = [
        [cx + 1, cz],
        [cx - 1, cz],
        [cx, cz + 1],
        [cx, cz - 1],
      ];
      for (const [nx, nz] of neighbors) {
        if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
        const ni = nz * cols + nx;
        if (walkable[ni] === 1 && regions[ni] === 0) {
          regions[ni] = regionId;
          queue[tail++] = ni;
        }
      }
    }
  }

  const isWalkableCell = (cx: number, cz: number): boolean => {
    if (cx < 0 || cx >= cols || cz < 0 || cz >= rows) return false;
    return walkable[cz * cols + cx] === 1;
  };

  const isWalkableWorld = (x: number, z: number): boolean => {
    const { cx, cz } = worldToCell(x, z);
    return isWalkableCell(cx, cz);
  };

  const findNearestWalkableCell = (
    cx: number,
    cz: number,
    requiredRegion?: number,
    maxRadiusCells = 10,
  ): { cx: number; cz: number } | null => {
    const matches = (tx: number, tz: number) => {
      if (!isWalkableCell(tx, tz)) return false;
      if (requiredRegion !== undefined) {
        return regions[tz * cols + tx] === requiredRegion;
      }
      return true;
    };

    if (matches(cx, cz)) return { cx, cz };

    let best: { cx: number; cz: number } | null = null;
    let bestDistSq = Infinity;

    for (let r = 1; r <= maxRadiusCells; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const tx = cx + dx;
          const tz = cz + dz;
          if (!matches(tx, tz)) continue;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = { cx: tx, cz: tz };
          }
        }
      }
      if (best) return best;
    }

    return null;
  };

  // Pre-allocated stamped scratch buffers so every A* search does zero allocations & zero .fill()
  const gScore = new Float64Array(total);
  const cameFrom = new Int32Array(total);
  const closedStamp = new Uint32Array(total);
  const gStamp = new Uint32Array(total);
  let searchStamp = 0;

  const grid: FloorNavGrid = {
    floor,
    bounds,
    cellSize,
    cols,
    rows,
    walkable,
    regions,
    isWalkableCell,
    isWalkableWorld,
    worldToCell,
    cellToWorld,
    findNearestWalkableCell,

    findPath(start: Vec2, goal: Vec2, options?: { heuristicWeight?: number }): Vec2[] | null {
      const hWeight = options?.heuristicWeight ?? 1;
      const rawStart = worldToCell(start.x, start.z);
      const startCell = findNearestWalkableCell(rawStart.cx, rawStart.cz, undefined, 6);
      if (!startCell) return null;

      const startRegion = regions[startCell.cz * cols + startCell.cx];
      const rawGoal = worldToCell(goal.x, goal.z);
      const goalCell = findNearestWalkableCell(rawGoal.cx, rawGoal.cz, startRegion, 10);
      if (!goalCell) return null;

      const startIdx = startCell.cz * cols + startCell.cx;
      const goalIdx = goalCell.cz * cols + goalCell.cx;

      if (startIdx === goalIdx) {
        const pt = isWalkableWorld(goal.x, goal.z) ? goal : cellToWorld(goalCell.cx, goalCell.cz);
        return [pt];
      }

      searchStamp += 1;
      if (searchStamp >= 0xffffffff) {
        searchStamp = 1;
        closedStamp.fill(0);
        gStamp.fill(0);
      }
      const stamp = searchStamp;

      const open = new MinHeap();
      gScore[startIdx] = 0;
      gStamp[startIdx] = stamp;
      cameFrom[startIdx] = -1;
      open.push(
        startIdx,
        hWeight * octileHeuristic(startCell.cx, startCell.cz, goalCell.cx, goalCell.cz),
      );

      let found = false;
      while (open.size > 0) {
        const current = open.pop()!;
        const ci = current.idx;
        if (closedStamp[ci] === stamp) continue;
        if (ci === goalIdx) {
          found = true;
          break;
        }
        closedStamp[ci] = stamp;

        const cx = ci % cols;
        const cz = (ci - cx) / cols;
        const curG = gScore[ci];

        for (const [dx, dz, stepCost] of DIRS) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (!isWalkableCell(nx, nz)) continue;

          // Prevent diagonal corner cutting through solid wall corners
          if (dx !== 0 && dz !== 0) {
            if (!isWalkableCell(cx + dx, cz) || !isWalkableCell(cx, cz + dz)) {
              continue;
            }
          }

          const ni = nz * cols + nx;
          if (closedStamp[ni] === stamp) continue;

          const tentativeG = curG + stepCost;
          const prevG = gStamp[ni] === stamp ? gScore[ni] : Infinity;
          if (tentativeG < prevG) {
            gScore[ni] = tentativeG;
            gStamp[ni] = stamp;
            cameFrom[ni] = ci;
            const h = hWeight * octileHeuristic(nx, nz, goalCell.cx, goalCell.cz);
            open.push(ni, tentativeG + h);
          }
        }
      }

      if (!found) return null;

      // Reconstruct cell centers from start -> goal
      const rawPoints: Vec2[] = [];
      let trace = goalIdx;
      while (trace !== -1 && trace !== startIdx) {
        const tx = trace % cols;
        const tz = (trace - tx) / cols;
        rawPoints.push(cellToWorld(tx, tz));
        trace = cameFrom[trace];
      }
      rawPoints.reverse();

      // Replace final cell center with exact goal if goal is walkable
      if (rawPoints.length > 0 && isWalkableWorld(goal.x, goal.z)) {
        rawPoints[rawPoints.length - 1] = { x: goal.x, z: goal.z };
      }

      // When caller explicitly disables heuristic (Dijkstra admissibility testing),
      // skip string-pulling? No — keep string-pulling on `findPath`, and expose grid-cost helper or keep smooth path valid!
      // Smooth path using greedy supercover grid LOS so guards walk clean diagonals without hugging zig-zags.
      if (rawPoints.length <= 1) return rawPoints;

      const smoothed: Vec2[] = [];
      let anchor: Vec2 = isWalkableWorld(start.x, start.z)
        ? start
        : cellToWorld(startCell.cx, startCell.cz);
      let cursor = 0;

      while (cursor < rawPoints.length) {
        let furthest = cursor;
        for (let probe = rawPoints.length - 1; probe > cursor; probe--) {
          if (hasGridLineOfSight(grid, anchor.x, anchor.z, rawPoints[probe].x, rawPoints[probe].z)) {
            furthest = probe;
            break;
          }
        }
        smoothed.push(rawPoints[furthest]);
        anchor = rawPoints[furthest];
        cursor = furthest + 1;
      }

      return smoothed;
    },
  };

  return grid;
}

function computePathLength(start: Vec2, pts: readonly Vec2[]): number {
  let total = 0;
  let prev = start;
  for (const p of pts) {
    total += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  return total;
}

function appendDedupedWaypoint(out: NavWaypoint[], wp: NavWaypoint): void {
  const prev = out[out.length - 1];
  if (
    prev &&
    prev.floor === wp.floor &&
    Math.hypot(prev.x - wp.x, prev.z - wp.z) < 0.05
  ) {
    if (wp.rampId && !prev.rampId) {
      prev.rampId = wp.rampId;
    }
    return;
  }
  out.push(wp);
}

export function buildCompoundNavGrids(
  compound: CompoundData,
  colliders?: readonly AABBCollider[],
  agentRadius = 0.42,
  cellSize = 0.5,
): CompoundNavGrids {
  const resolved = colliders ?? extractCompoundColliders(compound);
  const grid0 = buildFloorNavGrid(compound, 0, resolved, agentRadius, cellSize);
  const grid1 = buildFloorNavGrid(compound, 1, resolved, agentRadius, cellSize);
  const floorGrids: Record<FloorLevel, FloorNavGrid> = { 0: grid0, 1: grid1 };

  const mouthPad = 0.72;
  const ramps: RampPortal[] = compound.ramps.map((r) => {
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;
    let rawLowEntry: Vec2;
    let lowInner: Vec2;
    let highInner: Vec2;
    let rawHighEntry: Vec2;
    let length: number;

    if (r.axis === 'z') {
      length = Math.max(0.5, r.maxZ - r.minZ);
      if (r.direction === -1) {
        rawLowEntry = { x: cx, z: r.maxZ + mouthPad };
        lowInner = { x: cx, z: r.maxZ - 0.15 };
        highInner = { x: cx, z: r.minZ + 0.15 };
        rawHighEntry = { x: cx, z: r.minZ - mouthPad };
      } else {
        rawLowEntry = { x: cx, z: r.minZ - mouthPad };
        lowInner = { x: cx, z: r.minZ + 0.15 };
        highInner = { x: cx, z: r.maxZ - 0.15 };
        rawHighEntry = { x: cx, z: r.maxZ + mouthPad };
      }
    } else {
      length = Math.max(0.5, r.maxX - r.minX);
      if (r.direction === -1) {
        rawLowEntry = { x: r.maxX + mouthPad, z: cz };
        lowInner = { x: r.maxX - 0.15, z: cz };
        highInner = { x: r.minX + 0.15, z: cz };
        rawHighEntry = { x: r.minX - mouthPad, z: cz };
      } else {
        rawLowEntry = { x: r.minX - mouthPad, z: cz };
        lowInner = { x: r.minX + 0.15, z: cz };
        highInner = { x: r.maxX - 0.15, z: cz };
        rawHighEntry = { x: r.maxX + mouthPad, z: cz };
      }
    }

    const lowCell = grid0.worldToCell(rawLowEntry.x, rawLowEntry.z);
    const snappedLowCell = grid0.findNearestWalkableCell(lowCell.cx, lowCell.cz, undefined, 4);
    const lowEntry = grid0.isWalkableWorld(rawLowEntry.x, rawLowEntry.z)
      ? rawLowEntry
      : snappedLowCell
        ? grid0.cellToWorld(snappedLowCell.cx, snappedLowCell.cz)
        : rawLowEntry;

    const highCell = grid1.worldToCell(rawHighEntry.x, rawHighEntry.z);
    const snappedHighCell = grid1.findNearestWalkableCell(highCell.cx, highCell.cz, undefined, 4);
    const highEntry = grid1.isWalkableWorld(rawHighEntry.x, rawHighEntry.z)
      ? rawHighEntry
      : snappedHighCell
        ? grid1.cellToWorld(snappedHighCell.cx, snappedHighCell.cz)
        : rawHighEntry;

    return {
      rampId: r.id,
      lowEntry,
      lowInner,
      highInner,
      highEntry,
      length,
    };
  });

  const findCrossFloorPath = (
    start: { x: number; z: number; floor: FloorLevel },
    goal: { x: number; z: number; floor: FloorLevel },
  ): NavWaypoint[] | null => {
    const startRampIdx = compound.ramps.findIndex(
      (r) =>
        start.x >= r.minX &&
        start.x <= r.maxX &&
        start.z >= r.minZ &&
        start.z <= r.maxZ,
    );

    // Fast path: same floor and not starting mid-ramp
    if (start.floor === goal.floor && startRampIdx === -1) {
      const sameFloor = floorGrids[start.floor].findPath(start, goal);
      if (sameFloor) {
        return sameFloor.map((pt) => ({ x: pt.x, z: pt.z, floor: start.floor }));
      }
    }

    if (ramps.length === 0) {
      const fallback =
        start.floor === goal.floor
          ? floorGrids[start.floor].findPath(start, goal)
          : null;
      return fallback
        ? fallback.map((pt) => ({ x: pt.x, z: pt.z, floor: start.floor }))
        : null;
    }

    // Build small portal graph:
    // 0 = start, 1 = goal, 2 + 2*i = ramp i low (floor 0), 3 + 2*i = ramp i high (floor 1)
    interface PortalNode {
      x: number;
      z: number;
      floor: FloorLevel;
    }
    interface PortalEdge {
      to: number;
      cost: number;
      waypoints: NavWaypoint[];
    }

    const nodes: PortalNode[] = [
      { x: start.x, z: start.z, floor: start.floor },
      { x: goal.x, z: goal.z, floor: goal.floor },
    ];
    for (const p of ramps) {
      nodes.push({ x: p.lowEntry.x, z: p.lowEntry.z, floor: 0 });
      nodes.push({ x: p.highEntry.x, z: p.highEntry.z, floor: 1 });
    }

    const adj: PortalEdge[][] = Array.from({ length: nodes.length }, () => []);

    // Same-floor edges via per-floor A*
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.floor !== b.floor) continue;
        // Skip direct start->goal if we already failed it above unless starting on a ramp
        if (i === 0 && j === 1 && startRampIdx === -1) continue;
        // If starting inside a ramp, connect start directly to that ramp's two mouths below
        if (i === 0 && startRampIdx !== -1 && (j === 2 + startRampIdx * 2 || j === 3 + startRampIdx * 2)) {
          continue;
        }
        const pathAB = floorGrids[a.floor].findPath(a, b);
        if (!pathAB) continue;
        const cost = computePathLength(a, pathAB);
        adj[i].push({
          to: j,
          cost,
          waypoints: pathAB.map((pt) => ({ x: pt.x, z: pt.z, floor: a.floor })),
        });
        const revPath = [...pathAB.slice(0, -1).reverse(), { x: a.x, z: a.z }];
        adj[j].push({
          to: i,
          cost,
          waypoints: revPath.map((pt) => ({ x: pt.x, z: pt.z, floor: b.floor })),
        });
      }
    }

    // If start is mid-ramp, allow clean direct exit to either end of that ramp
    if (startRampIdx !== -1) {
      const p = ramps[startRampIdx];
      const lowIdx = 2 + startRampIdx * 2;
      const highIdx = 3 + startRampIdx * 2;
      adj[0].push({
        to: lowIdx,
        cost: Math.hypot(p.lowEntry.x - start.x, p.lowEntry.z - start.z),
        waypoints: [
          { x: p.lowInner.x, z: p.lowInner.z, floor: 0, rampId: p.rampId },
          { x: p.lowEntry.x, z: p.lowEntry.z, floor: 0, rampId: p.rampId },
        ],
      });
      adj[0].push({
        to: highIdx,
        cost: Math.hypot(p.highEntry.x - start.x, p.highEntry.z - start.z),
        waypoints: [
          { x: p.highInner.x, z: p.highInner.z, floor: 1, rampId: p.rampId },
          { x: p.highEntry.x, z: p.highEntry.z, floor: 1, rampId: p.rampId },
        ],
      });
    }

    // Cross-floor ramp portal edges
    for (let i = 0; i < ramps.length; i++) {
      const p = ramps[i];
      const lowIdx = 2 + i * 2;
      const highIdx = 3 + i * 2;
      const cost = p.length * 1.15;
      adj[lowIdx].push({
        to: highIdx,
        cost,
        waypoints: [
          { x: p.lowEntry.x, z: p.lowEntry.z, floor: 0, rampId: p.rampId },
          { x: p.lowInner.x, z: p.lowInner.z, floor: 0, rampId: p.rampId },
          { x: p.highInner.x, z: p.highInner.z, floor: 1, rampId: p.rampId },
          { x: p.highEntry.x, z: p.highEntry.z, floor: 1, rampId: p.rampId },
        ],
      });
      adj[highIdx].push({
        to: lowIdx,
        cost,
        waypoints: [
          { x: p.highEntry.x, z: p.highEntry.z, floor: 1, rampId: p.rampId },
          { x: p.highInner.x, z: p.highInner.z, floor: 1, rampId: p.rampId },
          { x: p.lowInner.x, z: p.lowInner.z, floor: 0, rampId: p.rampId },
          { x: p.lowEntry.x, z: p.lowEntry.z, floor: 0, rampId: p.rampId },
        ],
      });
    }

    // Dijkstra on small portal graph
    const dist = new Float64Array(nodes.length);
    dist.fill(Infinity);
    const prevNode = new Int32Array(nodes.length);
    prevNode.fill(-1);
    const prevEdge = new Array<PortalEdge | null>(nodes.length).fill(null);
    const visited = new Uint8Array(nodes.length);
    dist[0] = 0;

    for (let step = 0; step < nodes.length; step++) {
      let best = -1;
      let bestD = Infinity;
      for (let k = 0; k < nodes.length; k++) {
        if (!visited[k] && dist[k] < bestD) {
          bestD = dist[k];
          best = k;
        }
      }
      if (best === -1 || best === 1) break;
      visited[best] = 1;
      for (const edge of adj[best]) {
        const nextD = bestD + edge.cost;
        if (nextD < dist[edge.to]) {
          dist[edge.to] = nextD;
          prevNode[edge.to] = best;
          prevEdge[edge.to] = edge;
        }
      }
    }

    if (!Number.isFinite(dist[1])) return null;

    const edgeChain: PortalEdge[] = [];
    let cur = 1;
    while (cur !== 0 && prevNode[cur] !== -1) {
      const edge = prevEdge[cur];
      if (edge) edgeChain.push(edge);
      cur = prevNode[cur];
    }
    edgeChain.reverse();

    const result: NavWaypoint[] = [];
    for (const edge of edgeChain) {
      for (const wp of edge.waypoints) {
        appendDedupedWaypoint(result, wp);
      }
    }
    return result;
  };

  return {
    0: grid0,
    1: grid1,
    ramps,
    findCrossFloorPath,
  };
}

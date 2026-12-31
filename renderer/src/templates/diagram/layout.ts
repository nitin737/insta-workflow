export type DiagramRole = 'db' | 'cache' | 'queue' | 'api' | 'client';
export type DiagramDirection = 'LR' | 'TB';

export interface DiagramNodeInput {
  id: string;
  label: string;
  sublabel?: string;
  kind?: string;
  role?: string;
  layer?: number;
}

export interface DiagramEdgeInput {
  from: string;
  to: string;
  label?: string;
}

export interface PositionedDiagramNode<T extends DiagramNodeInput = DiagramNodeInput> {
  node: T;
  role: DiagramRole | null;
  layer: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface DiagramLayoutResult<T extends DiagramNodeInput = DiagramNodeInput> {
  direction: DiagramDirection;
  viewBoxWidth: number;
  viewBoxHeight: number;
  positioned: PositionedDiagramNode<T>[];
  byId: Map<string, PositionedDiagramNode<T>>;
  laneCount: number;
}

const VALID_ROLES = new Set<DiagramRole>(['db', 'cache', 'queue', 'api', 'client']);

export function resolveDiagramDirection(raw?: unknown): DiagramDirection {
  if (typeof raw === 'string' && raw.trim().toUpperCase() === 'TB') {
    return 'TB';
  }
  return 'LR';
}

export function resolveDiagramRole(node: Pick<DiagramNodeInput, 'role' | 'kind'>): DiagramRole | null {
  const candidates = [node.role, node.kind];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const lower = raw.trim().toLowerCase();
    if (VALID_ROLES.has(lower as DiagramRole)) return lower as DiagramRole;
    if (lower === 'database' || lower === 'storage' || lower === 'postgres') return 'db';
    if (lower === 'redis' || lower === 'memcached') return 'cache';
    if (lower === 'broker' || lower === 'bus' || lower === 'kafka') return 'queue';
    if (lower === 'service' || lower === 'gateway' || lower === 'server') return 'api';
    if (lower === 'ui' || lower === 'user' || lower === 'browser') return 'client';
  }
  return null;
}

/**
 * Deterministic topological lane assignment using Kahn BFS with cycle fallback.
 * Respects explicit `node.layer` (0..3) when provided.
 */
export function assignDiagramLayers(
  nodes: readonly DiagramNodeInput[],
  edges: readonly DiagramEdgeInput[],
): Map<string, number> {
  const layerMap = new Map<string, number>();
  const idSet = new Set(nodes.map((n) => n.id));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    outgoing.set(n.id, []);
  }

  for (const e of edges) {
    if (!idSet.has(e.from) || !idSet.has(e.to) || e.from === e.to) continue;
    outgoing.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) {
      queue.push(n.id);
      layerMap.set(n.id, 0);
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited.add(curr);
    const currLayer = layerMap.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      const candidate = Math.min(3, currLayer + 1);
      if ((layerMap.get(next) ?? -1) < candidate) {
        layerMap.set(next, candidate);
      }
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0 && !visited.has(next)) {
        queue.push(next);
      }
    }
  }

  // Cycle / disconnected fallback: assign stable monotonically bounded lanes
  nodes.forEach((n, idx) => {
    if (!visited.has(n.id)) {
      if (!layerMap.has(n.id)) {
        layerMap.set(n.id, Math.min(3, idx));
      }
    }
    if (typeof n.layer === 'number' && Number.isFinite(n.layer)) {
      layerMap.set(n.id, Math.min(3, Math.max(0, Math.round(n.layer))));
    }
  });

  // Compact sparse layers to 0..K-1 so lanes never leave empty visual gaps
  const uniqueLayers = Array.from(new Set(layerMap.values())).sort((a, b) => a - b);
  const compact = new Map<number, number>();
  uniqueLayers.forEach((l, i) => compact.set(l, i));
  for (const [id, l] of layerMap.entries()) {
    layerMap.set(id, compact.get(l) ?? 0);
  }

  return layerMap;
}

export function computeLayeredDiagramLayout<T extends DiagramNodeInput>(
  nodes: readonly T[],
  edges: readonly DiagramEdgeInput[],
  rawDirection?: unknown,
  viewBoxWidth = 880,
  minViewBoxHeight = 400,
): DiagramLayoutResult<T> {
  const direction = resolveDiagramDirection(rawDirection);
  const byId = new Map<string, PositionedDiagramNode<T>>();

  if (nodes.length === 0) {
    return {
      direction,
      viewBoxWidth,
      viewBoxHeight: minViewBoxHeight,
      positioned: [],
      byId,
      laneCount: 0,
    };
  }

  const layers = assignDiagramLayers(nodes, edges);
  const lanes = new Map<number, T[]>();
  for (const node of nodes) {
    const laneIdx = layers.get(node.id) ?? 0;
    const bucket = lanes.get(laneIdx) ?? [];
    bucket.push(node);
    lanes.set(laneIdx, bucket);
  }

  const sortedLaneKeys = Array.from(lanes.keys()).sort((a, b) => a - b);
  const laneCount = sortedLaneKeys.length;
  const maxNodesInLane = Math.max(...Array.from(lanes.values()).map((b) => b.length));
  const positioned: PositionedDiagramNode<T>[] = [];

  if (direction === 'LR') {
    const padX = 28;
    const padY = 44;
    const gapX = laneCount >= 4 ? 54 : 74;
    const gapY = 46;
    const boxW = Math.min(
      270,
      Math.max(170, Math.floor((viewBoxWidth - padX * 2 - gapX * (laneCount - 1)) / laneCount)),
    );
    const boxH = maxNodesInLane >= 3 ? 98 : 112;
    const contentH = maxNodesInLane * boxH + (maxNodesInLane - 1) * gapY;
    const viewBoxHeight = Math.max(minViewBoxHeight, contentH + padY * 2);
    const totalW = laneCount * boxW + (laneCount - 1) * gapX;
    const startX = Math.round((viewBoxWidth - totalW) / 2);

    sortedLaneKeys.forEach((laneKey, lanePos) => {
      const bucket = lanes.get(laneKey)!;
      const colH = bucket.length * boxH + (bucket.length - 1) * gapY;
      const startY = Math.round((viewBoxHeight - colH) / 2);
      const x = startX + lanePos * (boxW + gapX);
      bucket.forEach((node, idx) => {
        const y = startY + idx * (boxH + gapY);
        const placed: PositionedDiagramNode<T> = {
          node,
          role: resolveDiagramRole(node),
          layer: lanePos,
          x,
          y,
          w: boxW,
          h: boxH,
          cx: x + boxW / 2,
          cy: y + boxH / 2,
        };
        positioned.push(placed);
        if (!byId.has(node.id)) byId.set(node.id, placed);
      });
    });

    return { direction, viewBoxWidth, viewBoxHeight, positioned, byId, laneCount };
  }

  // TB (Top -> Bottom) layered lanes
  const padX = 32;
  const padY = 34;
  const gapX = 56;
  const gapY = laneCount >= 4 ? 54 : 74;
  const boxW = Math.min(
    280,
    Math.max(185, Math.floor((viewBoxWidth - padX * 2 - gapX * (maxNodesInLane - 1)) / maxNodesInLane)),
  );
  const boxH = laneCount >= 4 ? 86 : 102;
  const contentH = laneCount * boxH + (laneCount - 1) * gapY;
  const viewBoxHeight = Math.max(minViewBoxHeight, contentH + padY * 2);
  const startY = Math.round((viewBoxHeight - contentH) / 2);

  sortedLaneKeys.forEach((laneKey, lanePos) => {
    const bucket = lanes.get(laneKey)!;
    const rowW = bucket.length * boxW + (bucket.length - 1) * gapX;
    const startX = Math.round((viewBoxWidth - rowW) / 2);
    const y = startY + lanePos * (boxH + gapY);
    bucket.forEach((node, idx) => {
      const x = startX + idx * (boxW + gapX);
      const placed: PositionedDiagramNode<T> = {
        node,
        role: resolveDiagramRole(node),
        layer: lanePos,
        x,
        y,
        w: boxW,
        h: boxH,
        cx: x + boxW / 2,
        cy: y + boxH / 2,
      };
      positioned.push(placed);
      if (!byId.has(node.id)) byId.set(node.id, placed);
    });
  });

  return { direction, viewBoxWidth, viewBoxHeight, positioned, byId, laneCount };
}

export function clipEdgeToBoxEdge(
  from: { cx: number; cy: number; w: number; h: number },
  to: { cx: number; cy: number; w: number; h: number },
  pad = 6,
): { x: number; y: number } {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  if (dx === 0 && dy === 0) return { x: from.cx, y: from.cy };
  const hw = from.w / 2 + pad;
  const hh = from.h / 2 + pad;
  const scaleX = dx !== 0 ? hw / Math.abs(dx) : Infinity;
  const scaleY = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY);
  return { x: from.cx + dx * t, y: from.cy + dy * t };
}

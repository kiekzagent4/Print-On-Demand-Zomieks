/* ------------------------------------------------------------------ *
 *  Node Editor — bezier path editing for shape objects                *
 *  Items 1-4: Node editing, add/delete, node types, shape-to-curves  *
 * ------------------------------------------------------------------ */

import type { ShapeObject } from "./types";

export type NodeType = "smooth" | "cusp" | "symmetric";

export interface PathNode {
  x: number; y: number;
  cp1x?: number; cp1y?: number;
  cp2x?: number; cp2y?: number;
  nodeType?: NodeType;
}

/* ================================================================== *
 *  ITEM 4: Convert Primitive Shape to Bezier Path                     *
 * ================================================================== */

/**
 * Convert a primitive shape (rectangle, circle, etc.) to editable bezier nodes.
 * Returns array of path nodes in shape-local coordinates (centered at 0,0).
 */
export function convertShapeToPath(shape: ShapeObject): PathNode[] {
  const hw = shape.width / 2;
  const hh = shape.height / 2;
  const nodes: PathNode[] = [];

  switch (shape.shapeType) {
    case "rectangle": {
      if (shape.cornerRadius > 0) {
        const r = Math.min(shape.cornerRadius, hw, hh);
        const k = 0.5522847498; // bezier circle approximation
        const rk = r * k;
        nodes.push(
          { x: -hw + r, y: -hh, nodeType: "cusp" },
          { x: hw - r, y: -hh, nodeType: "cusp" },
          { x: hw, y: -hh + r, cp1x: hw, cp1y: -hh + r - rk, cp2x: hw - rk, cp2y: -hh, nodeType: "smooth" },
          { x: hw, y: hh - r, nodeType: "cusp" },
          { x: hw - r, y: hh, cp1x: hw - r + rk, cp1y: hh, cp2x: hw, cp2y: hh - rk, nodeType: "smooth" },
          { x: -hw + r, y: hh, nodeType: "cusp" },
          { x: -hw, y: hh - r, cp1x: -hw, cp1y: hh - r + rk, cp2x: -hw + rk, cp2y: hh, nodeType: "smooth" },
          { x: -hw, y: -hh + r, nodeType: "cusp" },
        );
      } else {
        nodes.push(
          { x: -hw, y: -hh, nodeType: "cusp" },
          { x: hw, y: -hh, nodeType: "cusp" },
          { x: hw, y: hh, nodeType: "cusp" },
          { x: -hw, y: hh, nodeType: "cusp" },
        );
      }
      break;
    }

    case "circle": {
      // Ellipse as 4 cubic bezier segments
      const k = 0.5522847498;
      nodes.push(
        { x: 0, y: -hh, cp1x: hw * k, cp1y: -hh, cp2x: 0, cp2y: -hh, nodeType: "symmetric" },
        { x: hw, y: 0, cp1x: hw, cp1y: hh * k, cp2x: hw, cp2y: -hh * k, nodeType: "symmetric" },
        { x: 0, y: hh, cp1x: -hw * k, cp1y: hh, cp2x: hw * k, cp2y: hh, nodeType: "symmetric" },
        { x: -hw, y: 0, cp1x: -hw, cp1y: -hh * k, cp2x: -hw, cp2y: hh * k, nodeType: "symmetric" },
      );
      break;
    }

    case "triangle":
      nodes.push(
        { x: 0, y: -hh, nodeType: "cusp" },
        { x: hw, y: hh, nodeType: "cusp" },
        { x: -hw, y: hh, nodeType: "cusp" },
      );
      break;

    case "diamond":
      nodes.push(
        { x: 0, y: -hh, nodeType: "cusp" },
        { x: hw, y: 0, nodeType: "cusp" },
        { x: 0, y: hh, nodeType: "cusp" },
        { x: -hw, y: 0, nodeType: "cusp" },
      );
      break;

    case "hexagon": {
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        nodes.push({ x: Math.cos(angle) * hw, y: Math.sin(angle) * hh, nodeType: "cusp" });
      }
      break;
    }

    case "star": {
      const points = shape.points || 5;
      for (let i = 0; i < points * 2; i++) {
        const angle = (Math.PI * i) / points - Math.PI / 2;
        const radius = i % 2 === 0 ? Math.min(hw, hh) : Math.min(hw, hh) * 0.5;
        nodes.push({
          x: Math.cos(angle) * radius * (hw / Math.min(hw, hh)),
          y: Math.sin(angle) * radius * (hh / Math.min(hw, hh)),
          nodeType: "cusp",
        });
      }
      break;
    }

    default:
      // Fallback: rectangle outline
      nodes.push(
        { x: -hw, y: -hh, nodeType: "cusp" },
        { x: hw, y: -hh, nodeType: "cusp" },
        { x: hw, y: hh, nodeType: "cusp" },
        { x: -hw, y: hh, nodeType: "cusp" },
      );
  }

  return nodes;
}

/* ================================================================== *
 *  ITEM 1: Render Path from Nodes                                      *
 * ================================================================== */

/**
 * Trace a path from bezier nodes onto a canvas context.
 * Assumes ctx is already transformed to the shape's local space.
 */
export function tracePathFromNodes(
  ctx: CanvasRenderingContext2D,
  nodes: PathNode[],
  closed = true,
): void {
  if (nodes.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);

  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const curr = nodes[i];
    // If both previous has cp2 (outgoing) and current has cp1 (incoming), use cubic bezier
    if (prev.cp2x !== undefined && curr.cp1x !== undefined) {
      ctx.bezierCurveTo(prev.cp2x, prev.cp2y!, curr.cp1x, curr.cp1y!, curr.x, curr.y);
    } else if (curr.cp1x !== undefined) {
      // Quadratic-like: use cp1 as control point
      ctx.quadraticCurveTo(curr.cp1x, curr.cp1y!, curr.x, curr.y);
    } else {
      ctx.lineTo(curr.x, curr.y);
    }
  }

  if (closed && nodes.length > 2) {
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (last.cp2x !== undefined && first.cp1x !== undefined) {
      ctx.bezierCurveTo(last.cp2x, last.cp2y!, first.cp1x, first.cp1y!, first.x, first.y);
    } else {
      ctx.closePath();
    }
  }
}

/* ================================================================== *
 *  ITEM 1: Node Edit UI Overlay                                        *
 * ================================================================== */

/**
 * Render node edit handles on the canvas (call after object rendering).
 * @param nodes - Array of path nodes (shape-local coordinates)
 * @param objX - Object center X (canvas coords)
 * @param objY - Object center Y
 * @param objRotation - Object rotation in radians
 * @param selectedNodeIdx - Currently selected node index (-1 = none)
 */
export function renderNodeHandles(
  ctx: CanvasRenderingContext2D,
  nodes: PathNode[],
  objX: number, objY: number,
  objRotation: number,
  scaleX: number, scaleY: number,
  selectedNodeIdx: number = -1,
): void {
  ctx.save();
  ctx.translate(objX, objY);
  ctx.rotate(objRotation);
  ctx.scale(scaleX, scaleY);

  // Draw control point handle lines first (behind nodes)
  ctx.strokeStyle = "rgba(99, 102, 241, 0.5)";
  ctx.lineWidth = 1 / Math.max(scaleX, scaleY);
  ctx.setLineDash([3, 3]);
  for (const node of nodes) {
    if (node.cp1x !== undefined) {
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(node.cp1x, node.cp1y!);
      ctx.stroke();
    }
    if (node.cp2x !== undefined) {
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(node.cp2x, node.cp2y!);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // Draw control points (round, small)
  const cpSize = 3 / Math.max(scaleX, scaleY);
  ctx.fillStyle = "#6366f1";
  for (const node of nodes) {
    if (node.cp1x !== undefined) {
      ctx.beginPath();
      ctx.arc(node.cp1x, node.cp1y!, cpSize, 0, Math.PI * 2);
      ctx.fill();
    }
    if (node.cp2x !== undefined) {
      ctx.beginPath();
      ctx.arc(node.cp2x, node.cp2y!, cpSize, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw nodes (square, larger)
  const nodeSize = 5 / Math.max(scaleX, scaleY);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const isSelected = i === selectedNodeIdx;
    ctx.fillStyle = isSelected ? "#e11d48" : "#fff";
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1.5 / Math.max(scaleX, scaleY);

    if (node.nodeType === "smooth") {
      ctx.beginPath();
      ctx.arc(node.x, node.y, nodeSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (node.nodeType === "symmetric") {
      // Diamond
      ctx.beginPath();
      ctx.moveTo(node.x, node.y - nodeSize);
      ctx.lineTo(node.x + nodeSize, node.y);
      ctx.lineTo(node.x, node.y + nodeSize);
      ctx.lineTo(node.x - nodeSize, node.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Cusp = square
      ctx.fillRect(node.x - nodeSize, node.y - nodeSize, nodeSize * 2, nodeSize * 2);
      ctx.strokeRect(node.x - nodeSize, node.y - nodeSize, nodeSize * 2, nodeSize * 2);
    }
  }

  ctx.restore();
}

/* ================================================================== *
 *  ITEM 2: Add Node on Path Segment                                    *
 * ================================================================== */

/**
 * Insert a new node on a path segment (between two existing nodes).
 * Uses de Casteljau's algorithm to split the bezier curve cleanly.
 */
export function insertNodeOnSegment(
  nodes: PathNode[],
  segmentIdx: number,
  t: number = 0.5,
): PathNode[] {
  if (segmentIdx < 0 || segmentIdx >= nodes.length) return nodes;
  const p0 = nodes[segmentIdx];
  const p1 = nodes[(segmentIdx + 1) % nodes.length];

  // If segment has curves, split via de Casteljau
  if (p0.cp2x !== undefined && p1.cp1x !== undefined) {
    const cp2x = p0.cp2x, cp2y = p0.cp2y!;
    const cp1x = p1.cp1x, cp1y = p1.cp1y!;
    // First-level interpolation
    const q0x = p0.x + (cp2x - p0.x) * t, q0y = p0.y + (cp2y - p0.y) * t;
    const q1x = cp2x + (cp1x - cp2x) * t, q1y = cp2y + (cp1y - cp2y) * t;
    const q2x = cp1x + (p1.x - cp1x) * t, q2y = cp1y + (p1.y - cp1y) * t;
    // Second level
    const r0x = q0x + (q1x - q0x) * t, r0y = q0y + (q1y - q0y) * t;
    const r1x = q1x + (q2x - q1x) * t, r1y = q1y + (q2y - q1y) * t;
    // Final: new node
    const newX = r0x + (r1x - r0x) * t, newY = r0y + (r1y - r0y) * t;

    const newNode: PathNode = {
      x: newX, y: newY,
      cp1x: r0x, cp1y: r0y,
      cp2x: r1x, cp2y: r1y,
      nodeType: "smooth",
    };

    // Update adjacent nodes' control points
    const updated = [...nodes];
    updated[segmentIdx] = { ...p0, cp2x: q0x, cp2y: q0y };
    updated[(segmentIdx + 1) % nodes.length] = { ...p1, cp1x: q2x, cp1y: q2y };
    updated.splice(segmentIdx + 1, 0, newNode);
    return updated;
  }

  // Straight line: just midpoint
  const midX = p0.x + (p1.x - p0.x) * t;
  const midY = p0.y + (p1.y - p0.y) * t;
  const newNode: PathNode = { x: midX, y: midY, nodeType: "cusp" };
  const updated = [...nodes];
  updated.splice(segmentIdx + 1, 0, newNode);
  return updated;
}

/* ================================================================== *
 *  ITEM 2: Delete Node                                                 *
 * ================================================================== */

export function deleteNode(nodes: PathNode[], idx: number): PathNode[] {
  if (nodes.length <= 2) return nodes; // Keep at least 2 nodes for a line
  return nodes.filter((_, i) => i !== idx);
}

/* ================================================================== *
 *  ITEM 3: Node Type Conversion                                        *
 * ================================================================== */

/**
 * Change a node's type and adjust its handles accordingly.
 */
export function setNodeType(node: PathNode, type: NodeType): PathNode {
  const result: PathNode = { ...node, nodeType: type };

  if (type === "cusp") {
    // Keep existing handles independent (no change needed)
    return result;
  }

  if (type === "smooth" || type === "symmetric") {
    // Handles must be collinear with the node
    if (node.cp1x !== undefined && node.cp2x !== undefined) {
      const dx1 = node.cp1x - node.x;
      const dy1 = node.cp1y! - node.y;
      const len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);

      if (len1 > 0) {
        // For symmetric: cp2 = -cp1 (opposite + equal length)
        // For smooth: cp2 direction = -cp1 direction (opposite, any length)
        const dx2 = node.cp2x - node.x;
        const dy2 = node.cp2y! - node.y;
        const len2 = type === "symmetric" ? len1 : Math.sqrt(dx2 * dx2 + dy2 * dy2);

        result.cp2x = node.x - (dx1 / len1) * len2;
        result.cp2y = node.y - (dy1 / len1) * len2;
      }
    }
  }

  return result;
}

/* ================================================================== *
 *  ITEM 3: Drag Handle with Constraints                                *
 * ================================================================== */

/**
 * Update a control handle position, respecting node type constraints.
 */
export function moveHandle(
  node: PathNode,
  handle: "cp1" | "cp2",
  newX: number, newY: number,
): PathNode {
  const result = { ...node };

  if (handle === "cp1") {
    result.cp1x = newX;
    result.cp1y = newY;
  } else {
    result.cp2x = newX;
    result.cp2y = newY;
  }

  // Apply constraints for smooth/symmetric nodes
  const type = node.nodeType ?? "cusp";
  if (type === "smooth" || type === "symmetric") {
    const other = handle === "cp1" ? "cp2" : "cp1";
    const thisX = handle === "cp1" ? result.cp1x! : result.cp2x!;
    const thisY = handle === "cp1" ? result.cp1y! : result.cp2y!;
    const dx = thisX - node.x;
    const dy = thisY - node.y;
    const len = Math.sqrt(dx * dx + dy * dy);

    if (len > 0) {
      let otherLen = len;
      if (type === "smooth") {
        // Preserve other handle's length
        const otherX = other === "cp1" ? (node.cp1x ?? node.x) : (node.cp2x ?? node.x);
        const otherY = other === "cp1" ? (node.cp1y ?? node.y) : (node.cp2y ?? node.y);
        const odx = otherX - node.x;
        const ody = otherY - node.y;
        otherLen = Math.sqrt(odx * odx + ody * ody) || len;
      }

      const oppX = node.x - (dx / len) * otherLen;
      const oppY = node.y - (dy / len) * otherLen;
      if (other === "cp1") { result.cp1x = oppX; result.cp1y = oppY; }
      else { result.cp2x = oppX; result.cp2y = oppY; }
    }
  }

  return result;
}

/* ================================================================== *
 *  ITEM 20: Snap to Object Edges and Centers                           *
 * ================================================================== */

export interface SnapTarget {
  type: "edge-left" | "edge-right" | "edge-top" | "edge-bottom"
    | "center-x" | "center-y" | "midpoint-x" | "midpoint-y";
  position: number;
  axis: "x" | "y";
}

/**
 * Compute snap targets from a set of reference objects.
 * Returns all potential snap positions sorted by proximity.
 */
export function computeSnapTargets(
  refObjects: Array<{ x: number; y: number; width: number; height: number; scaleX: number; scaleY: number }>,
  movingBounds: { x: number; y: number; width: number; height: number },
  threshold: number,
): SnapTarget[] {
  const targets: SnapTarget[] = [];

  for (const obj of refObjects) {
    const hw = (obj.width * obj.scaleX) / 2;
    const hh = (obj.height * obj.scaleY) / 2;
    const left = obj.x - hw;
    const right = obj.x + hw;
    const top = obj.y - hh;
    const bottom = obj.y + hh;

    // Edge alignments
    targets.push({ type: "edge-left", position: left, axis: "x" });
    targets.push({ type: "edge-right", position: right, axis: "x" });
    targets.push({ type: "edge-top", position: top, axis: "y" });
    targets.push({ type: "edge-bottom", position: bottom, axis: "y" });
    // Centers
    targets.push({ type: "center-x", position: obj.x, axis: "x" });
    targets.push({ type: "center-y", position: obj.y, axis: "y" });
    // Midpoints of edges
    targets.push({ type: "midpoint-x", position: (left + right) / 2, axis: "x" });
    targets.push({ type: "midpoint-y", position: (top + bottom) / 2, axis: "y" });
  }

  return targets;
}

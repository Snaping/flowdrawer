import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition, Point } from '../core/types';

/**
 * AutoRouter: Routes connections to avoid passing through other nodes.
 * Does NOT move nodes — only modifies connection waypoints and anchors.
 */
export class AutoRouter {
  private padding = 20;

  execute(nodes: FlowNode[], connections: Connection[]): void {
    for (const conn of connections) {
      const srcNode = nodes.find((n) => n.id === conn.sourceNodeId);
      const tgtNode = nodes.find((n) => n.id === conn.targetNodeId);
      if (!srcNode || !tgtNode) continue;

      const otherNodes = nodes.filter(
        (n) => n.id !== srcNode.id && n.id !== tgtNode.id
      );

      // Re-select best anchors for routing
      const { sourceAnchor, targetAnchor } = this.selectBestAnchors(
        srcNode, tgtNode, otherNodes
      );
      conn.sourceAnchor = sourceAnchor;
      conn.targetAnchor = targetAnchor;

      const srcPt = srcNode.getAnchorPoint(conn.sourceAnchor);
      const tgtPt = tgtNode.getAnchorPoint(conn.targetAnchor);

      // Check if direct line is blocked
      if (!this.isLineBlocked(srcPt, tgtPt, otherNodes)) {
        conn.waypoints = [];
        conn.useBezier = true;
        continue;
      }

      // Calculate orthogonal route with waypoints
      const waypoints = this.calculateOrthogonalRoute(
        srcPt, tgtPt, otherNodes, srcNode, tgtNode
      );
      conn.waypoints = waypoints;
      conn.useBezier = false; // Use polyline for routed paths
    }
  }

  private selectBestAnchors(
    srcNode: FlowNode,
    tgtNode: FlowNode,
    _obstacles: FlowNode[]
  ): { sourceAnchor: AnchorPosition; targetAnchor: AnchorPosition } {
    const dx = tgtNode.centerX - srcNode.centerX;
    const dy = tgtNode.centerY - srcNode.centerY;

    if (Math.abs(dx) >= Math.abs(dy)) {
      return {
        sourceAnchor: dx > 0 ? AnchorPosition.Right : AnchorPosition.Left,
        targetAnchor: dx > 0 ? AnchorPosition.Left : AnchorPosition.Right,
      };
    }
    return {
      sourceAnchor: dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top,
      targetAnchor: dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom,
    };
  }

  private isLineBlocked(start: Point, end: Point, obstacles: FlowNode[]): boolean {
    for (const obs of obstacles) {
      if (this.lineIntersectsRect(start, end, obs)) {
        return true;
      }
    }
    return false;
  }

  private lineIntersectsRect(start: Point, end: Point, node: FlowNode): boolean {
    const b = node.getBounds();
    const p = this.padding;
    const left = b.x - p;
    const right = b.x + b.width + p;
    const top = b.y - p;
    const bottom = b.y + b.height + p;

    // Check if either endpoint is inside the padded rect
    if (this.pointInRect(start, left, top, right, bottom)) return true;
    if (this.pointInRect(end, left, top, right, bottom)) return true;

    // Check line-segment vs rect edges
    return (
      this.segmentsIntersect(start, end, { x: left, y: top }, { x: right, y: top }) ||
      this.segmentsIntersect(start, end, { x: right, y: top }, { x: right, y: bottom }) ||
      this.segmentsIntersect(start, end, { x: right, y: bottom }, { x: left, y: bottom }) ||
      this.segmentsIntersect(start, end, { x: left, y: bottom }, { x: left, y: top })
    );
  }

  private pointInRect(pt: Point, left: number, top: number, right: number, bottom: number): boolean {
    return pt.x >= left && pt.x <= right && pt.y >= top && pt.y <= bottom;
  }

  private segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
    const d1 = this.cross(b1, b2, a1);
    const d2 = this.cross(b1, b2, a2);
    const d3 = this.cross(a1, a2, b1);
    const d4 = this.cross(a1, a2, b2);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
      return true;
    }
    return false;
  }

  private cross(o: Point, a: Point, b: Point): number {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  private calculateOrthogonalRoute(
    start: Point,
    end: Point,
    obstacles: FlowNode[],
    srcNode: FlowNode,
    tgtNode: FlowNode
  ): Point[] {
    const p = this.padding;

    // Collect obstacle boundaries
    const rects = obstacles.map((obs) => {
      const b = obs.getBounds();
      return {
        left: b.x - p,
        right: b.x + b.width + p,
        top: b.y - p,
        bottom: b.y + b.height + p,
      };
    });

    // Try multiple routing strategies and pick the shortest valid one
    const candidates: Point[][] = [];

    // Strategy 1: Horizontal-then-vertical (L-shape)
    candidates.push([{ x: end.x, y: start.y }]);

    // Strategy 2: Vertical-then-horizontal (L-shape)
    candidates.push([{ x: start.x, y: end.y }]);

    // Strategy 3: Midpoint routing (Z-shape)
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    candidates.push([
      { x: midX, y: start.y },
      { x: midX, y: end.y },
    ]);
    candidates.push([
      { x: start.x, y: midY },
      { x: end.x, y: midY },
    ]);

    // Strategy 4: Route around obstacles using their boundaries
    for (const rect of rects) {
      // Go above
      candidates.push([
        { x: start.x, y: rect.top - p },
        { x: end.x, y: rect.top - p },
      ]);
      // Go below
      candidates.push([
        { x: start.x, y: rect.bottom + p },
        { x: end.x, y: rect.bottom + p },
      ]);
      // Go left
      candidates.push([
        { x: rect.left - p, y: start.y },
        { x: rect.left - p, y: end.y },
      ]);
      // Go right
      candidates.push([
        { x: rect.right + p, y: start.y },
        { x: rect.right + p, y: end.y },
      ]);
    }

    // Filter candidates: check that the full path doesn't intersect any obstacle
    let bestRoute: Point[] | null = null;
    let bestLength = Infinity;

    for (const route of candidates) {
      const fullPath = [start, ...route, end];
      let valid = true;
      let totalLength = 0;

      for (let i = 0; i < fullPath.length - 1; i++) {
        const segStart = fullPath[i];
        const segEnd = fullPath[i + 1];
        totalLength += Math.abs(segEnd.x - segStart.x) + Math.abs(segEnd.y - segStart.y);

        if (this.isLineBlocked(segStart, segEnd, obstacles)) {
          valid = false;
          break;
        }
      }

      if (valid && totalLength < bestLength) {
        bestLength = totalLength;
        bestRoute = route;
      }
    }

    if (!bestRoute) {
      // Fallback: use midpoint routing even if slightly blocked
      return [
        { x: midX, y: start.y },
        { x: midX, y: end.y },
      ];
    }

    // Simplify: remove waypoints that don't change direction
    return this.simplifyRoute(bestRoute, start, end);
  }

  private simplifyRoute(waypoints: Point[], start: Point, end: Point): Point[] {
    const full = [start, ...waypoints, end];
    const simplified: Point[] = [];

    for (let i = 1; i < full.length - 1; i++) {
      const prev = full[i - 1];
      const curr = full[i];
      const next = full[i + 1];

      // Keep waypoint if direction changes
      const dx1 = curr.x - prev.x;
      const dy1 = curr.y - prev.y;
      const dx2 = next.x - curr.x;
      const dy2 = next.y - curr.y;

      // Normalize directions
      const dir1 = this.direction(dx1, dy1);
      const dir2 = this.direction(dx2, dy2);

      if (dir1 !== dir2) {
        simplified.push(curr);
      }
    }

    return simplified;
  }

  private direction(dx: number, dy: number): string {
    if (Math.abs(dx) > Math.abs(dy)) {
      return dx > 0 ? 'right' : 'left';
    }
    return dy > 0 ? 'down' : 'up';
  }
}

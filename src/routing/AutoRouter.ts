import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition, Point } from '../core/types';

export class AutoRouter {
  private margin = 25;

  execute(nodes: FlowNode[], connections: Connection[]): void {
    const nodeMap = new Map<string, FlowNode>();
    for (const node of nodes) {
      nodeMap.set(node.id, node);
    }

    // First, update anchors based on relative node positions
    for (const conn of connections) {
      const src = nodeMap.get(conn.sourceNodeId);
      const tgt = nodeMap.get(conn.targetNodeId);
      if (!src || !tgt) continue;

      const dx = tgt.centerX - src.centerX;
      const dy = tgt.centerY - src.centerY;

      if (Math.abs(dx) > Math.abs(dy)) {
        conn.sourceAnchor = dx > 0 ? AnchorPosition.Right : AnchorPosition.Left;
        conn.targetAnchor = dx > 0 ? AnchorPosition.Left : AnchorPosition.Right;
      } else {
        conn.sourceAnchor = dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top;
        conn.targetAnchor = dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom;
      }
    }

    // Then, route each connection with orthogonal paths avoiding obstacles
    for (const conn of connections) {
      const src = nodeMap.get(conn.sourceNodeId);
      const tgt = nodeMap.get(conn.targetNodeId);
      if (!src || !tgt) continue;

      const obstacles = nodes.filter((n) => n.id !== src.id && n.id !== tgt.id);
      const srcPt = src.getAnchorPoint(conn.sourceAnchor);
      const tgtPt = tgt.getAnchorPoint(conn.targetAnchor);

      conn.waypoints = this.buildOrthogonalRoute(
        srcPt, tgtPt, conn.sourceAnchor, conn.targetAnchor, obstacles
      );
      conn.useBezier = false;
    }
  }

  private buildOrthogonalRoute(
    start: Point,
    end: Point,
    srcAnchor: AnchorPosition,
    tgtAnchor: AnchorPosition,
    obstacles: FlowNode[],
  ): Point[] {
    const m = this.margin;

    // Extend outward from anchor points
    const s = this.extendFromAnchor(start, srcAnchor, m);
    const t = this.extendFromAnchor(end, tgtAnchor, m);

    const srcH = this.isHorizontalAnchor(srcAnchor);
    const tgtH = this.isHorizontalAnchor(tgtAnchor);

    let waypoints: Point[];

    if (srcH && tgtH) {
      // Both horizontal: create S-shape through midX
      const midX = (s.x + t.x) / 2;
      waypoints = [s, { x: midX, y: s.y }, { x: midX, y: t.y }, t];
    } else if (!srcH && !tgtH) {
      // Both vertical: create S-shape through midY
      const midY = (s.y + t.y) / 2;
      waypoints = [s, { x: s.x, y: midY }, { x: t.x, y: midY }, t];
    } else if (srcH && !tgtH) {
      // Source horizontal, target vertical: L-shape
      waypoints = [s, { x: t.x, y: s.y }, t];
    } else {
      // Source vertical, target horizontal: L-shape
      waypoints = [s, { x: s.x, y: t.y }, t];
    }

    // Push waypoints outside any obstacles they overlap with
    waypoints = this.adjustForObstacles(waypoints, obstacles);

    return waypoints;
  }

  private extendFromAnchor(point: Point, anchor: AnchorPosition, distance: number): Point {
    switch (anchor) {
      case AnchorPosition.Top:
        return { x: point.x, y: point.y - distance };
      case AnchorPosition.Bottom:
        return { x: point.x, y: point.y + distance };
      case AnchorPosition.Left:
        return { x: point.x - distance, y: point.y };
      case AnchorPosition.Right:
        return { x: point.x + distance, y: point.y };
    }
  }

  private isHorizontalAnchor(anchor: AnchorPosition): boolean {
    return anchor === AnchorPosition.Left || anchor === AnchorPosition.Right;
  }

  private adjustForObstacles(waypoints: Point[], obstacles: FlowNode[]): Point[] {
    const m = this.margin;
    const result = waypoints.map((wp) => ({ x: wp.x, y: wp.y }));

    for (const obs of obstacles) {
      const b = obs.getBounds();
      const left = b.x - m;
      const right = b.x + b.width + m;
      const top = b.y - m;
      const bottom = b.y + b.height + m;

      for (let i = 0; i < result.length; i++) {
        const pt = result[i];
        if (pt.x > left && pt.x < right && pt.y > top && pt.y < bottom) {
          // Push point to nearest edge
          const dL = Math.abs(pt.x - left);
          const dR = Math.abs(pt.x - right);
          const dT = Math.abs(pt.y - top);
          const dB = Math.abs(pt.y - bottom);
          const minD = Math.min(dL, dR, dT, dB);

          if (minD === dL) pt.x = left;
          else if (minD === dR) pt.x = right;
          else if (minD === dT) pt.y = top;
          else pt.y = bottom;
        }
      }
    }

    return result;
  }
}

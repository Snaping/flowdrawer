import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition, Point } from '../core/types';

export class AutoRouter {
  execute(nodes: FlowNode[], connections: Connection[]): void {
    for (const conn of connections) {
      const srcNode = nodes.find((n) => n.id === conn.sourceNodeId);
      const tgtNode = nodes.find((n) => n.id === conn.targetNodeId);
      if (!srcNode || !tgtNode) continue;

      const otherNodes = nodes.filter(
        (n) => n.id !== srcNode.id && n.id !== tgtNode.id
      );

      const srcPt = srcNode.getAnchorPoint(conn.sourceAnchor);
      const tgtPt = tgtNode.getAnchorPoint(conn.targetAnchor);

      const waypoints = this.calculateRoute(srcPt, tgtPt, otherNodes, srcNode, tgtNode);
      conn.waypoints = waypoints;
      conn.useBezier = true;
    }
  }

  private calculateRoute(
    start: Point,
    end: Point,
    obstacles: FlowNode[],
    srcNode: FlowNode,
    tgtNode: FlowNode,
  ): Point[] {
    const waypoints: Point[] = [];

    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;

    const candidatePoints: Point[] = [
      start,
      { x: midX, y: start.y },
      { x: midX, y: midY },
      { x: midX, y: end.y },
      { x: start.x, y: midY },
      { x: end.x, y: midY },
      end,
    ];

    const filtered: Point[] = [];
    for (const pt of candidatePoints) {
      let blocked = false;
      for (const obs of obstacles) {
        const padding = 10;
        if (this.pointInRect(pt, obs, padding)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        filtered.push(pt);
      }
    }

    if (filtered.length > 2) {
      filtered.forEach((pt, i) => {
        if (i > 0 && i < filtered.length - 1) {
          waypoints.push(pt);
        }
      });
    }

    return this.simplifyWaypoints(waypoints, start, end);
  }

  private pointInRect(pt: Point, node: FlowNode, padding: number): boolean {
    const bounds = node.getBounds();
    return (
      pt.x >= bounds.x - padding &&
      pt.x <= bounds.x + bounds.width + padding &&
      pt.y >= bounds.y - padding &&
      pt.y <= bounds.y + bounds.height + padding
    );
  }

  private simplifyWaypoints(waypoints: Point[], start: Point, end: Point): Point[] {
    if (waypoints.length === 0) return [];

    const simplified: Point[] = [];
    let prev = start;

    for (const wp of waypoints) {
      const dist = Math.sqrt((wp.x - prev.x) ** 2 + (wp.y - prev.y) ** 2);
      if (dist > 20) {
        simplified.push(wp);
        prev = wp;
      }
    }

    if (
      simplified.length > 0 &&
      Math.sqrt((end.x - prev.x) ** 2 + (end.y - prev.y) ** 2) < 20
    ) {
      simplified.pop();
    }

    return simplified;
  }
}
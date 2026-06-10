import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition } from '../core/types';

/**
 * Tree Layout: DFS-based layout where parents are vertically centered over their children.
 * Each subtree occupies a vertical band.
 */
export class TreeLayout {
  private hSpacing = 200;
  private vSpacing = 80;
  private startX = 60;
  private startY = 60;

  execute(nodes: FlowNode[], connections: Connection[]): void {
    if (nodes.length === 0) return;

    const adjacency = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    for (const node of nodes) {
      adjacency.set(node.id, []);
      inDegree.set(node.id, 0);
    }

    for (const conn of connections) {
      const children = adjacency.get(conn.sourceNodeId);
      if (children) {
        children.push(conn.targetNodeId);
      }
      inDegree.set(conn.targetNodeId, (inDegree.get(conn.targetNodeId) || 0) + 1);
    }

    const roots: string[] = [];
    for (const [id, degree] of inDegree) {
      if (degree === 0) roots.push(id);
    }
    if (roots.length === 0 && nodes.length > 0) {
      roots.push(nodes[0].id);
    }

    const nodeMap = new Map<string, FlowNode>();
    for (const node of nodes) {
      nodeMap.set(node.id, node);
    }

    const visited = new Set<string>();
    let globalY = this.startY;

    // Returns [topY, bottomY] of the subtree's bounding box
    const layoutSubtree = (nodeId: string, depth: number): [number, number] => {
      if (visited.has(nodeId)) return [globalY, globalY];
      visited.add(nodeId);

      const node = nodeMap.get(nodeId);
      if (!node) return [globalY, globalY];

      const x = this.startX + depth * this.hSpacing;
      const children = (adjacency.get(nodeId) || []).filter((cid) => !visited.has(cid));

      if (children.length === 0) {
        // Leaf node: place at current globalY
        node.x = x;
        node.y = globalY;
        const top = globalY;
        globalY += node.height + this.vSpacing;
        return [top, top + node.height];
      }

      // Layout children first
      let firstChildCenterY = 0;
      let lastChildCenterY = 0;
      for (let i = 0; i < children.length; i++) {
        const [childTop, childBottom] = layoutSubtree(children[i], depth + 1);
        if (i === 0) firstChildCenterY = (childTop + childBottom) / 2;
        if (i === children.length - 1) lastChildCenterY = (childTop + childBottom) / 2;
      }

      // Center parent vertically between first and last child
      const parentCenterY = (firstChildCenterY + lastChildCenterY) / 2;
      node.x = x;
      node.y = parentCenterY - node.height / 2;

      return [
        Math.min(node.y, firstChildCenterY - (nodeMap.get(children[0])?.height || 0) / 2),
        Math.max(
          node.y + node.height,
          lastChildCenterY + (nodeMap.get(children[children.length - 1])?.height || 0) / 2
        ),
      ];
    };

    for (const rootId of roots) {
      if (!visited.has(rootId)) {
        layoutSubtree(rootId, 0);
        globalY += this.vSpacing;
      }
    }

    // Place any unvisited nodes (disconnected components)
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        node.x = this.startX;
        node.y = globalY;
        globalY += node.height + this.vSpacing;
      }
    }

    this.updateConnectionAnchors(nodes, connections);
  }

  private updateConnectionAnchors(nodes: FlowNode[], connections: Connection[]): void {
    for (const conn of connections) {
      const src = nodes.find((n) => n.id === conn.sourceNodeId);
      const tgt = nodes.find((n) => n.id === conn.targetNodeId);
      if (!src || !tgt) continue;

      const dx = tgt.centerX - src.centerX;
      const dy = tgt.centerY - src.centerY;

      if (Math.abs(dx) >= Math.abs(dy)) {
        conn.sourceAnchor = dx > 0 ? AnchorPosition.Right : AnchorPosition.Left;
        conn.targetAnchor = dx > 0 ? AnchorPosition.Left : AnchorPosition.Right;
      } else {
        conn.sourceAnchor = dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top;
        conn.targetAnchor = dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom;
      }
      conn.waypoints = [];
    }
  }
}

/**
 * Topological Layout: BFS-based level assignment.
 * Nodes at the same level are arranged vertically and centered as a group.
 */
export class TopologicalLayout {
  private hSpacing = 220;
  private vSpacing = 80;
  private startX = 60;

  execute(nodes: FlowNode[], connections: Connection[]): void {
    if (nodes.length === 0) return;

    const adjacency = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    for (const node of nodes) {
      adjacency.set(node.id, []);
      inDegree.set(node.id, 0);
    }

    for (const conn of connections) {
      const children = adjacency.get(conn.sourceNodeId);
      if (children) {
        children.push(conn.targetNodeId);
      }
      inDegree.set(conn.targetNodeId, (inDegree.get(conn.targetNodeId) || 0) + 1);
    }

    // BFS to assign levels
    const queue: string[] = [];
    for (const [id, degree] of inDegree) {
      if (degree === 0) queue.push(id);
    }

    const levels: Map<string, number> = new Map();
    const levelNodes: Map<number, string[]> = new Map();

    // Copy inDegree so we don't mutate the original for later use
    const remainingInDegree = new Map(inDegree);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const level = levels.get(current) || 0;

      if (!levelNodes.has(level)) {
        levelNodes.set(level, []);
      }
      levelNodes.get(level)!.push(current);

      const children = adjacency.get(current) || [];
      for (const child of children) {
        const childLevel = Math.max(levels.get(child) || 0, level + 1);
        levels.set(child, childLevel);
        remainingInDegree.set(child, (remainingInDegree.get(child) || 1) - 1);
        if (remainingInDegree.get(child) === 0) {
          queue.push(child);
        }
      }
    }

    const nodeMap = new Map<string, FlowNode>();
    for (const node of nodes) {
      nodeMap.set(node.id, node);
    }

    // Calculate total canvas height for centering
    let maxLevel = 0;
    for (const [level] of levelNodes) {
      maxLevel = Math.max(maxLevel, level);
    }

    // Position nodes level by level, centered vertically
    for (let level = 0; level <= maxLevel; level++) {
      const nodeIds = levelNodes.get(level) || [];
      const levelNodeObjs = nodeIds.map((id) => nodeMap.get(id)!).filter(Boolean);

      // Calculate total height of this level
      const totalHeight = levelNodeObjs.reduce(
        (sum, n) => sum + n.height,
        0
      ) + (levelNodeObjs.length - 1) * this.vSpacing;

      // Start Y to center this level vertically around y=300 (approximate center)
      const centerY = 300;
      let y = centerY - totalHeight / 2;

      for (const nodeId of nodeIds) {
        const node = nodeMap.get(nodeId);
        if (node) {
          node.x = this.startX + level * this.hSpacing;
          node.y = y;
          y += node.height + this.vSpacing;
        }
      }
    }

    // Place unvisited nodes (disconnected)
    let extraY = 500;
    for (const node of nodes) {
      if (!levels.has(node.id)) {
        node.x = this.startX + (maxLevel + 1) * this.hSpacing;
        node.y = extraY;
        extraY += node.height + this.vSpacing;
      }
    }

    this.updateConnectionAnchors(nodes, connections);
  }

  private updateConnectionAnchors(nodes: FlowNode[], connections: Connection[]): void {
    for (const conn of connections) {
      const src = nodes.find((n) => n.id === conn.sourceNodeId);
      const tgt = nodes.find((n) => n.id === conn.targetNodeId);
      if (!src || !tgt) continue;

      const dx = tgt.centerX - src.centerX;
      const dy = tgt.centerY - src.centerY;

      if (Math.abs(dx) >= Math.abs(dy)) {
        conn.sourceAnchor = dx > 0 ? AnchorPosition.Right : AnchorPosition.Left;
        conn.targetAnchor = dx > 0 ? AnchorPosition.Left : AnchorPosition.Right;
      } else {
        conn.sourceAnchor = dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top;
        conn.targetAnchor = dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom;
      }
      conn.waypoints = [];
    }
  }
}

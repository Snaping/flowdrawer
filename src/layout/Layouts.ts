import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition } from '../core/types';

export class TreeLayout {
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

    const hSpacing = 180;
    const vSpacing = 100;
    const startX = 50;
    const startY = 50;

    const visited = new Set<string>();
    let yOffset = startY;

    const layoutSubtree = (rootId: string, depth: number, currentY: number): number => {
      if (visited.has(rootId)) return currentY;
      visited.add(rootId);

      const node = nodeMap.get(rootId);
      if (!node) return currentY;

      node.x = startX + depth * hSpacing;
      node.y = currentY;

      const children = adjacency.get(rootId) || [];
      let nextY = currentY + node.height + vSpacing;

      for (const childId of children) {
        nextY = layoutSubtree(childId, depth + 1, nextY);
      }

      return nextY;
    };

    for (const rootId of roots) {
      yOffset = layoutSubtree(rootId, 0, yOffset) + vSpacing;
    }

    for (const node of nodes) {
      if (!visited.has(node.id)) {
        node.x = startX;
        node.y = yOffset;
        yOffset += node.height + vSpacing;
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

      if (Math.abs(dx) > Math.abs(dy)) {
        conn.sourceAnchor = dx > 0 ? AnchorPosition.Right : AnchorPosition.Left;
        conn.targetAnchor = dx > 0 ? AnchorPosition.Left : AnchorPosition.Right;
      } else {
        conn.sourceAnchor = dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top;
        conn.targetAnchor = dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom;
      }
    }
  }
}

export class TopologicalLayout {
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

    const queue: string[] = [];
    for (const [id, degree] of inDegree) {
      if (degree === 0) queue.push(id);
    }

    const levels: Map<string, number> = new Map();
    const levelNodes: Map<number, string[]> = new Map();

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
        inDegree.set(child, (inDegree.get(child) || 1) - 1);
        if (inDegree.get(child) === 0) {
          queue.push(child);
        }
      }
    }

    const nodeMap = new Map<string, FlowNode>();
    for (const node of nodes) {
      nodeMap.set(node.id, node);
    }

    const hSpacing = 200;
    const vSpacing = 100;
    const startX = 50;
    const startY = 50;

    let maxLevel = 0;
    for (const [level] of levelNodes) {
      maxLevel = Math.max(maxLevel, level);
    }

    for (let level = 0; level <= maxLevel; level++) {
      const nodeIds = levelNodes.get(level) || [];
      let y = startY;

      for (const nodeId of nodeIds) {
        const node = nodeMap.get(nodeId);
        if (node) {
          node.x = startX + level * hSpacing;
          node.y = y;
          y += node.height + vSpacing;
        }
      }
    }

    for (const node of nodes) {
      if (!levels.has(node.id)) {
        node.x = startX + maxLevel * hSpacing + hSpacing;
        node.y = startY + nodes.indexOf(node) * (node.height + vSpacing);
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

      if (Math.abs(dx) > Math.abs(dy)) {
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
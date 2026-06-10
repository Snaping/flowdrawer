import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { AnchorPosition } from '../core/types';

export class TreeLayout {
  execute(nodes: FlowNode[], connections: Connection[]): void {
    if (nodes.length === 0) return;

    const adjacency = new Map<string, string[]>();
    const inDegree = new Map<string, number>();
    const nodeMap = new Map<string, FlowNode>();

    for (const node of nodes) {
      adjacency.set(node.id, []);
      inDegree.set(node.id, 0);
      nodeMap.set(node.id, node);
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

    const vSpacing = 100;
    const hSpacing = 40;
    const startX = 50;
    const startY = 50;

    // Pass 1: compute subtree widths (bottom-up)
    const subtreeWidth = new Map<string, number>();
    const visited = new Set<string>();

    const computeWidth = (nodeId: string): number => {
      if (visited.has(nodeId)) return 0;
      visited.add(nodeId);

      const node = nodeMap.get(nodeId);
      if (!node) return 0;

      const children = (adjacency.get(nodeId) || []).filter((c) => !visited.has(c));

      if (children.length === 0) {
        subtreeWidth.set(nodeId, node.width);
        return node.width;
      }

      let totalChildWidth = 0;
      for (const childId of children) {
        totalChildWidth += computeWidth(childId);
      }
      totalChildWidth += (children.length - 1) * hSpacing;

      const w = Math.max(node.width, totalChildWidth);
      subtreeWidth.set(nodeId, w);
      return w;
    };

    for (const rootId of roots) {
      computeWidth(rootId);
    }
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        computeWidth(node.id);
      }
    }

    // Pass 2: position nodes (top-down), centering parents above children
    visited.clear();

    const positionSubtree = (nodeId: string, left: number, top: number): void => {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);

      const node = nodeMap.get(nodeId);
      if (!node) return;

      const myWidth = subtreeWidth.get(nodeId) || node.width;
      node.x = left + (myWidth - node.width) / 2;
      node.y = top;

      const children = (adjacency.get(nodeId) || []).filter((c) => !visited.has(c));
      let childLeft = left;
      for (const childId of children) {
        const childW = subtreeWidth.get(childId) || 0;
        positionSubtree(childId, childLeft, top + node.height + vSpacing);
        childLeft += childW + hSpacing;
      }
    };

    let currentLeft = startX;
    for (const rootId of roots) {
      positionSubtree(rootId, currentLeft, startY);
      currentLeft += (subtreeWidth.get(rootId) || 0) + hSpacing * 3;
    }

    // Position orphan nodes
    let orphanY = startY;
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        node.x = currentLeft;
        node.y = orphanY;
        orphanY += node.height + vSpacing;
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

      // Tree is top-to-bottom, prefer vertical anchors
      if (Math.abs(dy) >= Math.abs(dx) * 0.3) {
        conn.sourceAnchor = dy > 0 ? AnchorPosition.Bottom : AnchorPosition.Top;
        conn.targetAnchor = dy > 0 ? AnchorPosition.Top : AnchorPosition.Bottom;
      } else {
        conn.sourceAnchor = dx > 0 ? AnchorPosition.Right : AnchorPosition.Left;
        conn.targetAnchor = dx > 0 ? AnchorPosition.Left : AnchorPosition.Right;
      }
      conn.waypoints = [];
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

    // Kahn's algorithm - BFS topological sort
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
    const vSpacing = 80;
    const startX = 50;
    const startY = 50;

    let maxLevel = 0;
    for (const [level] of levelNodes) {
      maxLevel = Math.max(maxLevel, level);
    }

    // Left-to-right layout, vertically center each level
    for (let level = 0; level <= maxLevel; level++) {
      const nodeIds = levelNodes.get(level) || [];
      const totalHeight = nodeIds.reduce((sum, id) => {
        const n = nodeMap.get(id);
        return sum + (n ? n.height : 0);
      }, 0) + (nodeIds.length - 1) * vSpacing;

      let y = startY + Math.max(0, (300 - totalHeight) / 2);

      for (const nodeId of nodeIds) {
        const node = nodeMap.get(nodeId);
        if (node) {
          node.x = startX + level * hSpacing;
          node.y = y;
          y += node.height + vSpacing;
        }
      }
    }

    // Position orphan nodes (not reached by BFS, e.g. in cycles)
    for (const node of nodes) {
      if (!levels.has(node.id)) {
        node.x = startX + (maxLevel + 1) * hSpacing;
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

      // Left-to-right layout, prefer horizontal anchors
      if (Math.abs(dx) >= Math.abs(dy) * 0.3) {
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

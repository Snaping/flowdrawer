import {
  AnchorPosition,
  Point,
  NodeShape,
  Viewport,
  DragState,
  WaypointDragState,
  ConnectionMode,
  FlowChartData,
  ConnectionData,
  FlowNodeData,
  generateId,
  DEFAULT_NODE_COLORS,
  deepClone,
} from './types';
import { FlowNode } from './Node';
import { Connection } from './Connection';
import { SVGCanvas } from './Canvas';
import { CommandManager } from './CommandManager';
import {
  AddNodeCommand,
  DeleteNodeCommand,
  MoveNodeCommand,
  AddConnectionCommand,
  DeleteConnectionCommand,
  UpdateWaypointsCommand,
} from '../commands/FlowCommands';

export type ChangeCallback = () => void;

export class FlowEditor {
  private nodes: Map<string, FlowNode> = new Map();
  private connections: Map<string, Connection> = new Map();
  private canvas: SVGCanvas;
  private commandManager: CommandManager;

  private dragState: DragState = { nodeId: null, startX: 0, startY: 0, offsetX: 0, offsetY: 0 };
  private waypointDragState: WaypointDragState | null = null;
  private waypointDragOldWaypoints: Point[] = [];
  private connectionMode: ConnectionMode = ConnectionMode.None;
  private connectingSource: { nodeId: string; anchor: AnchorPosition } | null = null;
  private connectingStartPoint: Point | null = null;
  private selectedConnectionId: string | null = null;
  private selectedNodeId: string | null = null;

  private changeCallbacks: ChangeCallback[] = [];
  private onSelectionChangeCallbacks: ((nodeId: string | null, connId: string | null) => void)[] = [];

  constructor(container: HTMLElement, width: number, height: number) {
    this.canvas = new SVGCanvas(container, width, height);
    this.commandManager = new CommandManager(0);
    this.setupEventListeners();
    this.renderAll();
  }

  private setupEventListeners(): void {
    const svg = this.canvas.getSVGElement();

    svg.addEventListener('mousedown', this.onMouseDown.bind(this));
    svg.addEventListener('mousemove', this.onMouseMove.bind(this));
    svg.addEventListener('mouseup', this.onMouseUp.bind(this));
    svg.addEventListener('dblclick', this.onDoubleClick.bind(this));

    document.addEventListener('keydown', this.onKeyDown.bind(this));

    svg.addEventListener('wheel', this.onWheel.bind(this), { passive: false });
  }

  private onMouseDown(e: MouseEvent): void {
    const pos = this.canvas.screenToCanvas(e.clientX, e.clientY);
    const target = e.target as SVGElement;

    if (target.classList.contains('waypoint-handle')) {
      this.handleWaypointMouseDown(target, pos, e);
      return;
    }

    const connectionEl = target.closest('[data-connection-id]') as SVGElement;
    if (connectionEl) {
      const connId = connectionEl.getAttribute('data-connection-id');
      if (connId) {
        this.handleConnectionClick(connId, pos, e);
        return;
      }
    }

    const nodeEl = target.closest('[data-node-id]') as SVGElement;
    if (nodeEl) {
      const nodeId = nodeEl.getAttribute('data-node-id');
      if (nodeId) {
        this.handleNodeMouseDown(nodeId, pos, e);
        return;
      }
    }

    this.selectNode(null);
    this.selectConnection(null);
    this.dragState = {
      nodeId: null,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: this.canvas.viewport.offsetX,
      offsetY: this.canvas.viewport.offsetY,
    };
  }

  private handleNodeMouseDown(nodeId: string, pos: Point, e: MouseEvent): void {
    const node = this.nodes.get(nodeId);
    if (!node) return;

    if (e.altKey || e.ctrlKey) {
      const anchor = this.findNearestAnchor(node, pos);
      this.connectionMode = ConnectionMode.Connecting;
      this.connectingSource = { nodeId, anchor };
      this.connectingStartPoint = node.getAnchorPoint(anchor);
      this.selectNode(null);
      return;
    }

    this.selectNode(nodeId);
    this.dragState = {
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: node.x,
      offsetY: node.y,
    };
    e.stopPropagation();
  }

  private handleConnectionClick(connId: string, pos: Point, e: MouseEvent): void {
    if (e.shiftKey) {
      const conn = this.connections.get(connId);
      if (conn) {
        const oldWaypoints = conn.waypoints.map((wp) => ({ x: wp.x, y: wp.y }));
        const newWaypoints: Point[] = [...oldWaypoints, { x: pos.x, y: pos.y }];
        const cmd = new UpdateWaypointsCommand(this, connId, oldWaypoints, newWaypoints, conn.useBezier, conn.useBezier);
        this.commandManager.execute(cmd);
      }
    }
    this.selectConnection(connId);
    this.selectNode(null);
  }

  private handleWaypointMouseDown(target: SVGElement, pos: Point, e: MouseEvent): void {
    const connectionEl = target.closest('[data-connection-id]') as SVGElement;
    const connId = connectionEl?.getAttribute('data-connection-id');
    const wpIndex = parseInt(target.getAttribute('data-waypoint-index') || '-1', 10);
    if (connId && wpIndex >= 0) {
      const conn = this.connections.get(connId);
      if (conn) {
        this.waypointDragOldWaypoints = conn.waypoints.map((wp) => ({ x: wp.x, y: wp.y }));
      }
      this.waypointDragState = { connectionId: connId, waypointIndex: wpIndex };
      e.stopPropagation();
    }
  }

  private onMouseMove(e: MouseEvent): void {
    const pos = this.canvas.screenToCanvas(e.clientX, e.clientY);

    if (this.waypointDragState) {
      const conn = this.connections.get(this.waypointDragState.connectionId);
      if (conn && this.waypointDragState.waypointIndex < conn.waypoints.length) {
        conn.waypoints[this.waypointDragState.waypointIndex] = { x: pos.x, y: pos.y };
        this.renderAll();
      }
      return;
    }

    if (this.connectionMode === ConnectionMode.Connecting && this.connectingStartPoint) {
      this.canvas.renderTempLine(this.connectingStartPoint, pos);
      this.highlightNearestAnchor(pos);
      return;
    }

    if (this.dragState.nodeId) {
      const node = this.nodes.get(this.dragState.nodeId);
      if (node) {
        const dx = (e.clientX - this.dragState.startX) / this.canvas.viewport.scale;
        const dy = (e.clientY - this.dragState.startY) / this.canvas.viewport.scale;
        node.x = this.dragState.offsetX + dx;
        node.y = this.dragState.offsetY + dy;
        this.renderAll();
      }
    } else if (e.buttons === 1 || e.buttons === 4) {
      const dx = (e.clientX - this.dragState.startX) / this.canvas.viewport.scale;
      const dy = (e.clientY - this.dragState.startY) / this.canvas.viewport.scale;
      this.canvas.viewport.offsetX = this.dragState.offsetX + dx;
      this.canvas.viewport.offsetY = this.dragState.offsetY + dy;
      this.renderAll();
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (this.waypointDragState) {
      const conn = this.connections.get(this.waypointDragState.connectionId);
      if (conn) {
        const newWaypoints = conn.waypoints.map((wp) => ({ x: wp.x, y: wp.y }));
        const cmd = new UpdateWaypointsCommand(
          this,
          conn.id,
          this.waypointDragOldWaypoints,
          newWaypoints,
          conn.useBezier,
          conn.useBezier,
        );
        this.commandManager.execute(cmd);
      }
      this.waypointDragState = null;
      this.waypointDragOldWaypoints = [];
      this.renderAll();
      return;
    }

    if (this.connectionMode === ConnectionMode.Connecting) {
      const pos = this.canvas.screenToCanvas(e.clientX, e.clientY);
      this.completeConnection(pos);
      this.connectionMode = ConnectionMode.None;
      this.connectingSource = null;
      this.connectingStartPoint = null;
      this.canvas.clearTempLayer();
      return;
    }

    if (this.dragState.nodeId) {
      const node = this.nodes.get(this.dragState.nodeId);
      if (node) {
        const newX = node.x;
        const newY = node.y;
        if (newX !== this.dragState.offsetX || newY !== this.dragState.offsetY) {
          const cmd = new MoveNodeCommand(
            this,
            this.dragState.nodeId,
            this.dragState.offsetX,
            this.dragState.offsetY,
            newX,
            newY,
          );
          this.commandManager.execute(cmd);
        }
      }
    }

    this.dragState = { nodeId: null, startX: 0, startY: 0, offsetX: 0, offsetY: 0 };
  }

  private completeConnection(endPos: Point): void {
    if (!this.connectingSource) return;

    const targetNode = this.findNodeAtPoint(endPos.x, endPos.y);
    if (!targetNode || targetNode.id === this.connectingSource.nodeId) return;

    const targetAnchor = this.findNearestAnchor(targetNode, endPos);
    const conn = new Connection();
    conn.sourceNodeId = this.connectingSource.nodeId;
    conn.targetNodeId = targetNode.id;
    conn.sourceAnchor = this.connectingSource.anchor;
    conn.targetAnchor = targetAnchor;

    const cmd = new AddConnectionCommand(this, conn);
    this.commandManager.execute(cmd);
    this.renderAll();
  }

  private highlightNearestAnchor(pos: Point): void {
    const targetNode = this.findNodeAtPoint(pos.x, pos.y);
    if (targetNode && this.connectingSource) {
      const anchor = this.findNearestAnchor(targetNode, pos);
      const anchorPt = targetNode.getAnchorPoint(anchor);
      this.canvas.clearTempLayer();

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', `${anchorPt.x}`);
      circle.setAttribute('cy', `${anchorPt.y}`);
      circle.setAttribute('r', '6');
      circle.setAttribute('fill', '#00ff00');
      circle.setAttribute('stroke', '#fff');
      circle.setAttribute('stroke-width', '2');
      this.canvas.getSVGElement().querySelector('.temp-layer')?.appendChild(circle);
    }
  }

  private findNearestAnchor(node: FlowNode, pos: Point): AnchorPosition {
    const anchors: { anchor: AnchorPosition; dist: number }[] = [
      { anchor: AnchorPosition.Top, dist: this.distSq(pos, node.getAnchorPoint(AnchorPosition.Top)) },
      { anchor: AnchorPosition.Right, dist: this.distSq(pos, node.getAnchorPoint(AnchorPosition.Right)) },
      { anchor: AnchorPosition.Bottom, dist: this.distSq(pos, node.getAnchorPoint(AnchorPosition.Bottom)) },
      { anchor: AnchorPosition.Left, dist: this.distSq(pos, node.getAnchorPoint(AnchorPosition.Left)) },
    ];
    anchors.sort((a, b) => a.dist - b.dist);
    return anchors[0].anchor;
  }

  private distSq(a: Point, b: Point): number {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  }

  private onDoubleClick(e: MouseEvent): void {
    const pos = this.canvas.screenToCanvas(e.clientX, e.clientY);
    const target = e.target as SVGElement;

    const nodeEl = target.closest('[data-node-id]') as SVGElement;
    if (nodeEl) {
      const nodeId = nodeEl.getAttribute('data-node-id');
      if (nodeId) {
        this.editNodeLabel(nodeId);
        return;
      }
    }

    const connectionEl = target.closest('[data-connection-id]') as SVGElement;
    if (connectionEl) {
      const connId = connectionEl.getAttribute('data-connection-id');
      if (connId) {
        this.toggleConnectionBezier(connId);
        return;
      }
    }
  }

  private editNodeLabel(nodeId: string): void {
    const node = this.nodes.get(nodeId);
    if (!node) return;

    const newLabel = prompt('编辑节点文本:', node.label);
    if (newLabel !== null) {
      node.label = newLabel;
      this.renderAll();
      this.notifyChange();
    }
  }

  private toggleConnectionBezier(connId: string): void {
    const conn = this.connections.get(connId);
    if (!conn) return;

    const oldWaypoints = conn.waypoints.map((wp) => ({ x: wp.x, y: wp.y }));
    const oldBezier = conn.useBezier;
    const cmd = new UpdateWaypointsCommand(this, connId, oldWaypoints, oldWaypoints, oldBezier, !oldBezier);
    this.commandManager.execute(cmd);
    this.renderAll();
  }

  private onKeyDown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        this.redo();
      } else {
        this.undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selectedNodeId) {
        this.deleteSelectedNode();
      } else if (this.selectedConnectionId) {
        this.deleteSelectedConnection();
      }
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const oldScale = this.canvas.viewport.scale;
    const scaleDelta = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.max(0.1, Math.min(5, oldScale * scaleDelta));

    const pos = this.canvas.screenToCanvas(e.clientX, e.clientY);
    this.canvas.viewport.scale = newScale;
    this.canvas.viewport.offsetX = (e.clientX - this.canvas.getSVGElement().getBoundingClientRect().left) / newScale - pos.x;
    this.canvas.viewport.offsetY = (e.clientY - this.canvas.getSVGElement().getBoundingClientRect().top) / newScale - pos.y;

    this.renderAll();
  }

  private findNodeAtPoint(px: number, py: number): FlowNode | null {
    for (const node of this.nodes.values()) {
      if (node.containsPoint(px, py)) return node;
    }
    return null;
  }

  private selectNode(nodeId: string | null): void {
    this.selectedNodeId = nodeId;
    this.selectedConnectionId = null;
    this.onSelectionChangeCallbacks.forEach((cb) => cb(nodeId, null));
  }

  private selectConnection(connId: string | null): void {
    this.selectedConnectionId = connId;
    this.selectedNodeId = null;
    this.onSelectionChangeCallbacks.forEach((cb) => cb(null, connId));
  }

  renderAll(): void {
    this.canvas.renderGrid();

    const scale = this.canvas.viewport.scale;
    const ox = this.canvas.viewport.offsetX;
    const oy = this.canvas.viewport.offsetY;

    const nodesGroup = this.canvas.getNodesGroup();
    const connsGroup = this.canvas.getConnectionsGroup();

    nodesGroup.setAttribute('transform', `translate(${ox * scale}, ${oy * scale}) scale(${scale})`);
    connsGroup.setAttribute('transform', `translate(${ox * scale}, ${oy * scale}) scale(${scale})`);
    const tempGroup = this.canvas.getSVGElement().querySelector('.temp-layer') as SVGGElement;
    if (tempGroup) {
      tempGroup.setAttribute('transform', `translate(${ox * scale}, ${oy * scale}) scale(${scale})`);
    }
    const gridGroup = this.canvas.getSVGElement().querySelector('.grid-layer') as SVGGElement;
    if (gridGroup) {
      gridGroup.setAttribute('transform', `translate(${ox * scale}, ${oy * scale}) scale(${scale})`);
    }

    connsGroup.innerHTML = '';
    for (const conn of this.connections.values()) {
      const src = this.nodes.get(conn.sourceNodeId);
      const tgt = this.nodes.get(conn.targetNodeId);
      if (!src || !tgt) continue;
      const srcPt = src.getAnchorPoint(conn.sourceAnchor);
      const tgtPt = tgt.getAnchorPoint(conn.targetAnchor);
      const isSelected = this.selectedConnectionId === conn.id;
      const el = this.canvas.renderConnection(conn, srcPt, tgtPt, isSelected);
      connsGroup.appendChild(el);
    }

    nodesGroup.innerHTML = '';
    for (const node of this.nodes.values()) {
      const el = this.canvas.renderNode(node);
      nodesGroup.appendChild(el);
    }
  }

  addNode(shape: NodeShape, x: number, y: number, label?: string): void {
    const defaultLabels: Record<NodeShape, string> = {
      [NodeShape.Rect]: '矩形',
      [NodeShape.Diamond]: '菱形',
      [NodeShape.Circle]: '圆形',
    };
    const node = new FlowNode({
      shape,
      x,
      y,
      label: label || defaultLabels[shape] || '节点',
    });
    const cmd = new AddNodeCommand(this, node);
    this.commandManager.execute(cmd);
    this.renderAll();
  }

  addNodeInternal(node: FlowNode): void {
    this.nodes.set(node.id, node);
    this.notifyChange();
  }

  removeNodeInternal(nodeId: string): void {
    this.nodes.delete(nodeId);
    this.connections.forEach((conn, connId) => {
      if (conn.sourceNodeId === nodeId || conn.targetNodeId === nodeId) {
        this.connections.delete(connId);
      }
    });
    if (this.selectedNodeId === nodeId) {
      this.selectedNodeId = null;
    }
    this.notifyChange();
  }

  addConnectionInternal(conn: Connection): void {
    this.connections.set(conn.id, conn);
    this.notifyChange();
  }

  removeConnectionInternal(connId: string): void {
    this.connections.delete(connId);
    if (this.selectedConnectionId === connId) {
      this.selectedConnectionId = null;
    }
    this.notifyChange();
  }

  deleteSelectedNode(): void {
    if (!this.selectedNodeId) return;
    const node = this.nodes.get(this.selectedNodeId);
    if (node) {
      const cmd = new DeleteNodeCommand(this, node.clone());
      this.commandManager.execute(cmd);
      this.renderAll();
    }
  }

  deleteSelectedConnection(): void {
    if (!this.selectedConnectionId) return;
    const conn = this.connections.get(this.selectedConnectionId);
    if (conn) {
      const cmd = new DeleteConnectionCommand(this, conn.clone());
      this.commandManager.execute(cmd);
      this.renderAll();
    }
  }

  undo(): void {
    if (this.commandManager.undo()) {
      this.renderAll();
    }
  }

  redo(): void {
    if (this.commandManager.redo()) {
      this.renderAll();
    }
  }

  getNode(id: string): FlowNode | undefined {
    return this.nodes.get(id);
  }

  getConnection(id: string): Connection | undefined {
    return this.connections.get(id);
  }

  getConnectionsForNode(nodeId: string): Connection[] {
    const result: Connection[] = [];
    this.connections.forEach((conn) => {
      if (conn.sourceNodeId === nodeId || conn.targetNodeId === nodeId) {
        result.push(conn);
      }
    });
    return result;
  }

  getAllNodes(): FlowNode[] {
    return Array.from(this.nodes.values());
  }

  getAllConnections(): Connection[] {
    return Array.from(this.connections.values());
  }

  getCanvas(): SVGCanvas {
    return this.canvas;
  }

  getCommandManager(): CommandManager {
    return this.commandManager;
  }

  getSelectedNodeId(): string | null {
    return this.selectedNodeId;
  }

  getSelectedConnectionId(): string | null {
    return this.selectedConnectionId;
  }

  notifyChange(): void {
    this.changeCallbacks.forEach((cb) => cb());
  }

  onChange(callback: ChangeCallback): void {
    this.changeCallbacks.push(callback);
  }

  onSelectionChange(callback: (nodeId: string | null, connId: string | null) => void): void {
    this.onSelectionChangeCallbacks.push(callback);
  }

  toData(): FlowChartData {
    return {
      version: '1.0.0',
      nodes: this.getAllNodes().map((n) => n.toData()),
      connections: this.getAllConnections().map((c) => c.toData()),
    };
  }

  clear(): void {
    this.nodes.clear();
    this.connections.clear();
    this.commandManager.clear();
    this.selectedNodeId = null;
    this.selectedConnectionId = null;
    this.canvas.viewport.offsetX = 0;
    this.canvas.viewport.offsetY = 0;
    this.canvas.viewport.scale = 1;
    this.canvas.clearAll();
    this.renderAll();
  }
}
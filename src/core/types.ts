export enum NodeShape {
  Rect = 'rect',
  Diamond = 'diamond',
  Circle = 'circle',
}

export interface Point {
  x: number;
  y: number;
}

export interface FlowNodeData {
  id: string;
  shape: NodeShape;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  fillColor: string;
  strokeColor: string;
  textColor: string;
}

export interface ConnectionData {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceAnchor: AnchorPosition;
  targetAnchor: AnchorPosition;
  waypoints: Point[];
  label: string;
  strokeColor: string;
  strokeWidth: number;
  useBezier: boolean;
}

export enum AnchorPosition {
  Top = 'top',
  Right = 'right',
  Bottom = 'bottom',
  Left = 'left',
}

export interface FlowChartData {
  version: string;
  nodes: FlowNodeData[];
  connections: ConnectionData[];
}

export interface Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
}

export enum ConnectionMode {
  None,
  Dragging,
  Connecting,
}

export interface DragState {
  nodeId: string | null;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
}

export interface WaypointDragState {
  connectionId: string;
  waypointIndex: number;
}

export const DEFAULT_NODE_SIZE: Record<NodeShape, { width: number; height: number }> = {
  [NodeShape.Rect]: { width: 140, height: 60 },
  [NodeShape.Diamond]: { width: 100, height: 70 },
  [NodeShape.Circle]: { width: 80, height: 80 },
};

export const DEFAULT_NODE_COLORS = {
  fill: '#ffffff',
  stroke: '#333333',
  text: '#333333',
};

export const DEFAULT_CONNECTION_COLORS = {
  stroke: '#666666',
};

export function generateId(): string {
  return `fd_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function pointEquals(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 0.001 && Math.abs(a.y - b.y) < 0.001;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
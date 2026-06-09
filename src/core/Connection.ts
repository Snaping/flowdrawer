import {
  ConnectionData,
  AnchorPosition,
  Point,
  generateId,
} from './types';

export class Connection {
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

  constructor(data?: Partial<ConnectionData>) {
    this.id = data?.id ?? generateId();
    this.sourceNodeId = data?.sourceNodeId ?? '';
    this.targetNodeId = data?.targetNodeId ?? '';
    this.sourceAnchor = data?.sourceAnchor ?? AnchorPosition.Right;
    this.targetAnchor = data?.targetAnchor ?? AnchorPosition.Left;
    this.waypoints = data?.waypoints ? [...data.waypoints] : [];
    this.label = data?.label ?? '';
    this.strokeColor = data?.strokeColor ?? '#555555';
    this.strokeWidth = data?.strokeWidth ?? 2;
    this.useBezier = data?.useBezier ?? true;
  }

  toData(): ConnectionData {
    return {
      id: this.id,
      sourceNodeId: this.sourceNodeId,
      targetNodeId: this.targetNodeId,
      sourceAnchor: this.sourceAnchor,
      targetAnchor: this.targetAnchor,
      waypoints: this.waypoints.map((wp) => ({ x: wp.x, y: wp.y })),
      label: this.label,
      strokeColor: this.strokeColor,
      strokeWidth: this.strokeWidth,
      useBezier: this.useBezier,
    };
  }

  clone(): Connection {
    return new Connection(this.toData());
  }

  getAllPoints(sourcePoint: Point, targetPoint: Point): Point[] {
    const points: Point[] = [sourcePoint, ...this.waypoints, targetPoint];
    return points;
  }
}
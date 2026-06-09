import {
  FlowNodeData,
  NodeShape,
  AnchorPosition,
  Point,
  DEFAULT_NODE_SIZE,
  generateId,
} from './types';

export class FlowNode {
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

  constructor(data?: Partial<FlowNodeData>) {
    if (data && data.shape) {
      this.id = data.id ?? generateId();
      this.shape = data.shape;
      const defaults = DEFAULT_NODE_SIZE[data.shape];
      this.width = data.width ?? defaults.width;
      this.height = data.height ?? defaults.height;
    } else {
      this.id = generateId();
      this.shape = NodeShape.Rect;
      this.width = DEFAULT_NODE_SIZE[NodeShape.Rect].width;
      this.height = DEFAULT_NODE_SIZE[NodeShape.Rect].height;
    }
    this.x = data?.x ?? 0;
    this.y = data?.y ?? 0;
    this.label = data?.label ?? '';
    this.fillColor = data?.fillColor ?? '#ffffff';
    this.strokeColor = data?.strokeColor ?? '#333333';
    this.textColor = data?.textColor ?? '#333333';
  }

  get centerX(): number {
    return this.x + this.width / 2;
  }

  get centerY(): number {
    return this.y + this.height / 2;
  }

  getAnchorPoint(anchor: AnchorPosition): Point {
    switch (anchor) {
      case AnchorPosition.Top:
        return { x: this.centerX, y: this.y };
      case AnchorPosition.Right:
        return { x: this.x + this.width, y: this.centerY };
      case AnchorPosition.Bottom:
        return { x: this.centerX, y: this.y + this.height };
      case AnchorPosition.Left:
        return { x: this.x, y: this.centerY };
    }
  }

  getBounds(): { x: number; y: number; width: number; height: number } {
    return { x: this.x, y: this.y, width: this.width, height: this.height };
  }

  containsPoint(px: number, py: number): boolean {
    if (this.shape === NodeShape.Circle) {
      const cx = this.centerX;
      const cy = this.centerY;
      const rx = this.width / 2;
      const ry = this.height / 2;
      return ((px - cx) ** 2) / (rx ** 2) + ((py - cy) ** 2) / (ry ** 2) <= 1;
    }
    if (this.shape === NodeShape.Diamond) {
      const cx = this.centerX;
      const cy = this.centerY;
      const hw = this.width / 2;
      const hh = this.height / 2;
      const dx = Math.abs(px - cx) / hw;
      const dy = Math.abs(py - cy) / hh;
      return dx + dy <= 1;
    }
    return px >= this.x && px <= this.x + this.width && py >= this.y && py <= this.y + this.height;
  }

  toData(): FlowNodeData {
    return {
      id: this.id,
      shape: this.shape,
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
      label: this.label,
      fillColor: this.fillColor,
      strokeColor: this.strokeColor,
      textColor: this.textColor,
    };
  }

  clone(): FlowNode {
    return new FlowNode(this.toData());
  }
}
import {
  AnchorPosition,
  Point,
  NodeShape,
  Viewport,
  DragState,
  WaypointDragState,
  ConnectionMode,
} from './types';
import { FlowNode } from './Node';
import { Connection } from './Connection';

export class SVGCanvas {
  private svg: SVGSVGElement;
  private defs: SVGDefsElement;
  private nodesGroup: SVGGElement;
  private connectionsGroup: SVGGElement;
  private tempGroup: SVGGElement;
  private gridGroup: SVGGElement;
  private arrowMarkerId: string = 'arrowhead';

  viewport: Viewport = { offsetX: 0, offsetY: 0, scale: 1 };
  private width: number;
  private height: number;
  private padding: number = 2000;

  constructor(container: HTMLElement, width: number, height: number) {
    this.width = width;
    this.height = height;

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('width', `${width}`);
    this.svg.setAttribute('height', `${height}`);
    this.svg.style.overflow = 'visible';
    this.svg.style.cursor = 'default';
    container.appendChild(this.svg);

    this.defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    this.svg.appendChild(this.defs);

    this.createArrowMarker();

    this.gridGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.gridGroup.setAttribute('class', 'grid-layer');
    this.svg.appendChild(this.gridGroup);

    this.connectionsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.connectionsGroup.setAttribute('class', 'connections-layer');
    this.svg.appendChild(this.connectionsGroup);

    this.nodesGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.nodesGroup.setAttribute('class', 'nodes-layer');
    this.svg.appendChild(this.nodesGroup);

    this.tempGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.tempGroup.setAttribute('class', 'temp-layer');
    this.svg.appendChild(this.tempGroup);
  }

  private createArrowMarker(): void {
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', this.arrowMarkerId);
    marker.setAttribute('markerWidth', '10');
    marker.setAttribute('markerHeight', '10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '5');
    marker.setAttribute('orient', 'auto');
    marker.setAttribute('markerUnits', 'strokeWidth');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    path.setAttribute('fill', '#555555');
    marker.appendChild(path);
    this.defs.appendChild(marker);
  }

  renderGrid(): void {
    this.gridGroup.innerHTML = '';

    const existingPattern = this.defs.querySelector('#grid-pattern');
    if (existingPattern) {
      existingPattern.remove();
    }

    const gridSize = 20;
    const padding = this.padding;
    const totalW = this.width + padding * 2;
    const totalH = this.height + padding * 2;

    const pattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
    pattern.setAttribute('id', 'grid-pattern');
    pattern.setAttribute('width', `${gridSize}`);
    pattern.setAttribute('height', `${gridSize}`);
    pattern.setAttribute('patternUnits', 'userSpaceOnUse');

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', `${gridSize / 2}`);
    circle.setAttribute('cy', `${gridSize / 2}`);
    circle.setAttribute('r', '1');
    circle.setAttribute('fill', '#ccc');
    pattern.appendChild(circle);

    this.defs.appendChild(pattern);

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', `${-padding}`);
    rect.setAttribute('y', `${-padding}`);
    rect.setAttribute('width', `${totalW}`);
    rect.setAttribute('height', `${totalH}`);
    rect.setAttribute('fill', 'url(#grid-pattern)');

    this.gridGroup.appendChild(rect);
  }

  renderNode(node: FlowNode): SVGGElement {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('data-node-id', node.id);
    g.setAttribute('class', 'flow-node');
    g.setAttribute('transform', `translate(${node.x}, ${node.y})`);

    const shapeEl = this.createShapeElement(node);
    g.appendChild(shapeEl);

    const displayText = node.label || '节点';
    const fontSize = 13;
    const maxWidth = node.shape === NodeShape.Diamond ? node.width * 0.55 : node.width - 16;

    // Estimate text width and truncate if needed
    let finalText = displayText;
    const avgCharWidth = fontSize * 0.7;
    const maxChars = Math.max(1, Math.floor(maxWidth / avgCharWidth));
    if (displayText.length > maxChars) {
      finalText = displayText.slice(0, Math.max(1, maxChars - 1)) + '…';
    }

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', `${node.width / 2}`);
    text.setAttribute('y', `${node.height / 2}`);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('fill', node.textColor);
    text.setAttribute('font-size', `${fontSize}`);
    text.setAttribute('font-family', 'sans-serif');
    text.setAttribute('pointer-events', 'none');
    text.textContent = finalText;
    g.appendChild(text);

    return g;
  }

  private createShapeElement(node: FlowNode): SVGElement {
    let el: SVGElement;

    switch (node.shape) {
      case NodeShape.Rect:
        el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        el.setAttribute('width', `${node.width}`);
        el.setAttribute('height', `${node.height}`);
        el.setAttribute('rx', '4');
        el.setAttribute('ry', '4');
        break;
      case NodeShape.Diamond:
        el = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        const hw = node.width / 2;
        const hh = node.height / 2;
        el.setAttribute(
          'points',
          `${hw},0 ${node.width},${hh} ${hw},${node.height} 0,${hh}`
        );
        break;
      case NodeShape.Circle:
        el = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        el.setAttribute('cx', `${node.width / 2}`);
        el.setAttribute('cy', `${node.height / 2}`);
        el.setAttribute('rx', `${node.width / 2}`);
        el.setAttribute('ry', `${node.height / 2}`);
        break;
    }

    el.setAttribute('fill', node.fillColor);
    el.setAttribute('stroke', node.strokeColor);
    el.setAttribute('stroke-width', '2');
    el.setAttribute('class', 'node-shape');

    return el;
  }

  renderConnection(
    connection: Connection,
    sourcePoint: Point,
    targetPoint: Point,
    isSelected: boolean = false
  ): SVGGElement {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('data-connection-id', connection.id);
    g.setAttribute('class', 'flow-connection');

    const points = connection.getAllPoints(sourcePoint, targetPoint);
    const color = connection.strokeColor;
    const width = connection.strokeWidth;

    if (connection.useBezier && points.length === 2) {
      const path = this.createBezierPath(points[0], points[1]);
      const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('d', path);
      pathEl.setAttribute('stroke', color);
      pathEl.setAttribute('stroke-width', `${width}`);
      pathEl.setAttribute('fill', 'none');
      pathEl.setAttribute('marker-end', `url(#${this.arrowMarkerId})`);
      if (isSelected) {
        pathEl.setAttribute('stroke-dasharray', '5,3');
      }
      g.appendChild(pathEl);
    } else {
      const polyline = this.createPolyline(points);
      const polylineEl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      polylineEl.setAttribute('points', polyline);
      polylineEl.setAttribute('stroke', color);
      polylineEl.setAttribute('stroke-width', `${width}`);
      polylineEl.setAttribute('fill', 'none');
      polylineEl.setAttribute('marker-end', `url(#${this.arrowMarkerId})`);
      if (isSelected) {
        polylineEl.setAttribute('stroke-dasharray', '5,3');
      }
      g.appendChild(polylineEl);
    }

    for (let i = 0; i < connection.waypoints.length; i++) {
      const wp = connection.waypoints[i];
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', `${wp.x}`);
      circle.setAttribute('cy', `${wp.y}`);
      circle.setAttribute('r', '5');
      circle.setAttribute('fill', isSelected ? '#ff6b35' : '#3388ff');
      circle.setAttribute('stroke', '#fff');
      circle.setAttribute('stroke-width', '2');
      circle.setAttribute('class', 'waypoint-handle');
      circle.setAttribute('data-waypoint-index', `${i}`);
      circle.style.cursor = 'move';
      g.appendChild(circle);
    }

    // Render connection label
    if (connection.label) {
      const midX = (sourcePoint.x + targetPoint.x) / 2;
      const midY = (sourcePoint.y + targetPoint.y) / 2;
      const labelText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      labelText.setAttribute('x', `${midX}`);
      labelText.setAttribute('y', `${midY - 8}`);
      labelText.setAttribute('text-anchor', 'middle');
      labelText.setAttribute('dominant-baseline', 'central');
      labelText.setAttribute('fill', '#333');
      labelText.setAttribute('font-size', '12');
      labelText.setAttribute('font-family', 'sans-serif');
      labelText.setAttribute('pointer-events', 'none');
      labelText.textContent = connection.label;
      g.appendChild(labelText);
    }

    return g;
  }

  private createBezierPath(start: Point, end: Point): string {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const cp1x = start.x + Math.abs(dx) * 0.5;
    const cp1y = start.y;
    const cp2x = end.x - Math.abs(dx) * 0.5;
    const cp2y = end.y;
    return `M ${start.x} ${start.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${end.x} ${end.y}`;
  }

  private createPolyline(points: Point[]): string {
    return points.map((p) => `${p.x},${p.y}`).join(' ');
  }

  renderTempLine(start: Point, end: Point): void {
    this.tempGroup.innerHTML = '';
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', `${start.x}`);
    line.setAttribute('y1', `${start.y}`);
    line.setAttribute('x2', `${end.x}`);
    line.setAttribute('y2', `${end.y}`);
    line.setAttribute('stroke', '#999');
    line.setAttribute('stroke-width', '2');
    line.setAttribute('stroke-dasharray', '8,4');
    this.tempGroup.appendChild(line);
  }

  clearTempLayer(): void {
    this.tempGroup.innerHTML = '';
  }

  getNodesGroup(): SVGGElement {
    return this.nodesGroup;
  }

  getConnectionsGroup(): SVGGElement {
    return this.connectionsGroup;
  }

  getSVGElement(): SVGSVGElement {
    return this.svg;
  }

  screenToCanvas(clientX: number, clientY: number): Point {
    const rect = this.svg.getBoundingClientRect();
    const x = (clientX - rect.left) / this.viewport.scale - this.viewport.offsetX;
    const y = (clientY - rect.top) / this.viewport.scale - this.viewport.offsetY;
    return { x, y };
  }

  canvasToScreen(canvasX: number, canvasY: number): Point {
    const rect = this.svg.getBoundingClientRect();
    const x = (canvasX + this.viewport.offsetX) * this.viewport.scale + rect.left;
    const y = (canvasY + this.viewport.offsetY) * this.viewport.scale + rect.top;
    return { x, y };
  }

  toSVGString(): string {
    const clone = this.svg.cloneNode(true) as SVGSVGElement;
    return new XMLSerializer().serializeToString(clone);
  }

  clearAll(): void {
    this.nodesGroup.innerHTML = '';
    this.connectionsGroup.innerHTML = '';
    this.tempGroup.innerHTML = '';
  }
}
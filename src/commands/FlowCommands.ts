import { ICommand } from '../core/CommandManager';
import { FlowNode } from '../core/Node';
import { Connection } from '../core/Connection';
import { ConnectionData } from '../core/types';
import { FlowEditor } from '../core/FlowEditor';

export class AddNodeCommand implements ICommand {
  private editor: FlowEditor;
  private node: FlowNode;

  constructor(editor: FlowEditor, node: FlowNode) {
    this.editor = editor;
    this.node = node;
  }

  execute(): void {
    this.editor.addNodeInternal(this.node);
  }

  undo(): void {
    this.editor.removeNodeInternal(this.node.id);
  }

  getDescription(): string {
    return `添加节点 "${this.node.label || this.node.id}"`;
  }
}

export class DeleteNodeCommand implements ICommand {
  private editor: FlowEditor;
  private node: FlowNode;
  private relatedConnections: ConnectionData[] = [];

  constructor(editor: FlowEditor, node: FlowNode) {
    this.editor = editor;
    this.node = node;
  }

  execute(): void {
    const conns = this.editor.getConnectionsForNode(this.node.id);
    this.relatedConnections = conns.map((c) => c.toData());
    this.editor.removeNodeInternal(this.node.id);
    conns.forEach((c) => this.editor.removeConnectionInternal(c.id));
  }

  undo(): void {
    this.editor.addNodeInternal(this.node.clone());
    for (const connData of this.relatedConnections) {
      const conn = new Connection(connData);
      this.editor.addConnectionInternal(conn);
    }
  }

  getDescription(): string {
    return `删除节点 "${this.node.label || this.node.id}"`;
  }
}

export class MoveNodeCommand implements ICommand {
  private editor: FlowEditor;
  private nodeId: string;
  private oldX: number;
  private oldY: number;
  private newX: number;
  private newY: number;

  constructor(editor: FlowEditor, nodeId: string, oldX: number, oldY: number, newX: number, newY: number) {
    this.editor = editor;
    this.nodeId = nodeId;
    this.oldX = oldX;
    this.oldY = oldY;
    this.newX = newX;
    this.newY = newY;
  }

  execute(): void {
    const node = this.editor.getNode(this.nodeId);
    if (node) {
      node.x = this.newX;
      node.y = this.newY;
      this.editor.notifyChange();
    }
  }

  undo(): void {
    const node = this.editor.getNode(this.nodeId);
    if (node) {
      node.x = this.oldX;
      node.y = this.oldY;
      this.editor.notifyChange();
    }
  }

  getDescription(): string {
    return `移动节点`;
  }
}

export class AddConnectionCommand implements ICommand {
  private editor: FlowEditor;
  private connection: Connection;

  constructor(editor: FlowEditor, connection: Connection) {
    this.editor = editor;
    this.connection = connection;
  }

  execute(): void {
    this.editor.addConnectionInternal(this.connection);
  }

  undo(): void {
    this.editor.removeConnectionInternal(this.connection.id);
  }

  getDescription(): string {
    return `添加连线`;
  }
}

export class DeleteConnectionCommand implements ICommand {
  private editor: FlowEditor;
  private connectionData: ConnectionData;

  constructor(editor: FlowEditor, connection: Connection) {
    this.editor = editor;
    this.connectionData = connection.toData();
  }

  execute(): void {
    this.editor.removeConnectionInternal(this.connectionData.id);
  }

  undo(): void {
    const conn = new Connection(this.connectionData);
    this.editor.addConnectionInternal(conn);
  }

  getDescription(): string {
    return `删除连线`;
  }
}

export class UpdateWaypointsCommand implements ICommand {
  private editor: FlowEditor;
  private connectionId: string;
  private oldWaypoints: { x: number; y: number }[];
  private newWaypoints: { x: number; y: number }[];
  private oldUseBezier: boolean;
  private newUseBezier: boolean;

  constructor(
    editor: FlowEditor,
    connectionId: string,
    oldWaypoints: { x: number; y: number }[],
    newWaypoints: { x: number; y: number }[],
    oldUseBezier: boolean,
    newUseBezier: boolean,
  ) {
    this.editor = editor;
    this.connectionId = connectionId;
    this.oldWaypoints = oldWaypoints;
    this.newWaypoints = newWaypoints;
    this.oldUseBezier = oldUseBezier;
    this.newUseBezier = newUseBezier;
  }

  execute(): void {
    const conn = this.editor.getConnection(this.connectionId);
    if (conn) {
      conn.waypoints = this.newWaypoints.map((wp) => ({ x: wp.x, y: wp.y }));
      conn.useBezier = this.newUseBezier;
      this.editor.notifyChange();
    }
  }

  undo(): void {
    const conn = this.editor.getConnection(this.connectionId);
    if (conn) {
      conn.waypoints = this.oldWaypoints.map((wp) => ({ x: wp.x, y: wp.y }));
      conn.useBezier = this.oldUseBezier;
      this.editor.notifyChange();
    }
  }

  getDescription(): string {
    return `更新连线路径`;
  }
}
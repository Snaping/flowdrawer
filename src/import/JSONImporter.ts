import {
  FlowChartData,
  FlowNodeData,
  ConnectionData,
  NodeShape,
  AnchorPosition,
} from '../core/types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export class JSONImporter {
  static validate(data: unknown): ValidationResult {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      errors.push('数据必须是一个对象');
      return { valid: false, errors };
    }

    const chart = data as Record<string, unknown>;

    if (chart.version !== undefined && typeof chart.version !== 'string') {
      errors.push('version 必须是字符串类型');
    }

    if (!Array.isArray(chart.nodes)) {
      errors.push('nodes 必须是数组');
    } else {
      if (chart.nodes.length === 0) {
        errors.push('nodes 数组不能为空');
      }
      for (let i = 0; i < (chart.nodes as unknown[]).length; i++) {
        const node = (chart.nodes as unknown[])[i] as Record<string, unknown>;
        if (!node) {
          errors.push(`nodes[${i}] 不能为空`);
          continue;
        }
        if (typeof node.id !== 'string') {
          errors.push(`nodes[${i}].id 必须是字符串类型`);
        }
        const validShapes = Object.values(NodeShape) as string[];
        if (typeof node.shape !== 'string' || !validShapes.includes(node.shape)) {
          errors.push(
            `nodes[${i}].shape 必须是以下之一: ${validShapes.join(', ')}`
          );
        }
        if (typeof node.x !== 'number' || isNaN(node.x)) {
          errors.push(`nodes[${i}].x 必须是有效数字`);
        }
        if (typeof node.y !== 'number' || isNaN(node.y)) {
          errors.push(`nodes[${i}].y 必须是有效数字`);
        }
        if (node.width !== undefined && (typeof node.width !== 'number' || node.width <= 0)) {
          errors.push(`nodes[${i}].width 必须是正数`);
        }
        if (node.height !== undefined && (typeof node.height !== 'number' || node.height <= 0)) {
          errors.push(`nodes[${i}].height 必须是正数`);
        }
        if (node.label !== undefined && typeof node.label !== 'string') {
          errors.push(`nodes[${i}].label 必须是字符串类型`);
        }
        if (node.fillColor !== undefined && typeof node.fillColor !== 'string') {
          errors.push(`nodes[${i}].fillColor 必须是字符串类型`);
        }
        if (node.strokeColor !== undefined && typeof node.strokeColor !== 'string') {
          errors.push(`nodes[${i}].strokeColor 必须是字符串类型`);
        }
        if (node.textColor !== undefined && typeof node.textColor !== 'string') {
          errors.push(`nodes[${i}].textColor 必须是字符串类型`);
        }
      }
    }

    if (!Array.isArray(chart.connections)) {
      errors.push('connections 必须是数组');
    } else {
      const nodeIds = chart.nodes ? (chart.nodes as FlowNodeData[]).map((n: FlowNodeData) => n.id) : [];
      const nodeIdSet = new Set(nodeIds);

      for (let i = 0; i < (chart.connections as unknown[]).length; i++) {
        const conn = (chart.connections as unknown[])[i] as Record<string, unknown>;
        if (!conn) {
          errors.push(`connections[${i}] 不能为空`);
          continue;
        }
        if (typeof conn.id !== 'string') {
          errors.push(`connections[${i}].id 必须是字符串类型`);
        }
        if (typeof conn.sourceNodeId !== 'string') {
          errors.push(`connections[${i}].sourceNodeId 必须是字符串类型`);
        } else if (!nodeIdSet.has(conn.sourceNodeId)) {
          errors.push(
            `connections[${i}].sourceNodeId 引用的节点 "${conn.sourceNodeId}" 不存在`
          );
        }
        if (typeof conn.targetNodeId !== 'string') {
          errors.push(`connections[${i}].targetNodeId 必须是字符串类型`);
        } else if (!nodeIdSet.has(conn.targetNodeId)) {
          errors.push(
            `connections[${i}].targetNodeId 引用的节点 "${conn.targetNodeId}" 不存在`
          );
        }
        const validAnchors = Object.values(AnchorPosition) as string[];
        if (
          conn.sourceAnchor !== undefined &&
          (typeof conn.sourceAnchor !== 'string' || !validAnchors.includes(conn.sourceAnchor))
        ) {
          errors.push(
            `connections[${i}].sourceAnchor 必须是以下之一: ${validAnchors.join(', ')}`
          );
        }
        if (
          conn.targetAnchor !== undefined &&
          (typeof conn.targetAnchor !== 'string' || !validAnchors.includes(conn.targetAnchor))
        ) {
          errors.push(
            `connections[${i}].targetAnchor 必须是以下之一: ${validAnchors.join(', ')}`
          );
        }
        if (conn.waypoints !== undefined && !Array.isArray(conn.waypoints)) {
          errors.push(`connections[${i}].waypoints 必须是数组`);
        }
        if (conn.useBezier !== undefined && typeof conn.useBezier !== 'boolean') {
          errors.push(`connections[${i}].useBezier 必须是布尔类型`);
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  static import(data: unknown): FlowChartData {
    const validation = JSONImporter.validate(data);
    if (!validation.valid) {
      throw new Error(`JSON 数据校验失败:\n${validation.errors.join('\n')}`);
    }

    const chart = data as FlowChartData;
    return {
      version: chart.version || '1.0.0',
      nodes: chart.nodes.map((node) => ({
        ...node,
        fillColor: node.fillColor || '#ffffff',
        strokeColor: node.strokeColor || '#333333',
        textColor: node.textColor || '#333333',
      })),
      connections: chart.connections.map((conn) => ({
        ...conn,
        strokeColor: conn.strokeColor || '#555555',
        strokeWidth: conn.strokeWidth || 2,
        waypoints: conn.waypoints || [],
        useBezier: conn.useBezier !== undefined ? conn.useBezier : true,
        sourceAnchor: conn.sourceAnchor || AnchorPosition.Right,
        targetAnchor: conn.targetAnchor || AnchorPosition.Left,
      })),
    };
  }

  static parseJSON(jsonString: string): FlowChartData {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      throw new Error('无效的 JSON 格式');
    }
    return JSONImporter.import(parsed);
  }
}
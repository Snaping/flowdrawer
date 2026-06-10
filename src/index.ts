import './ui/styles.css';
import { FlowEditor } from './core/FlowEditor';
import { NodeShape, FlowChartData, AnchorPosition } from './core/types';
import { FlowNode as NodeClass } from './core/Node';
import { Connection } from './core/Connection';
import { SVGExporter, PNGExporter } from './export/Exporters';
import { JSONImporter } from './import/JSONImporter';
import { TreeLayout, TopologicalLayout } from './layout/Layouts';
import { AutoRouter } from './routing/AutoRouter';

class FlowDrawerApp {
  private editor: FlowEditor;
  private container: HTMLElement;

  constructor() {
    const appEl = document.getElementById('app')!;
    this.container = appEl;

    this.buildUI();

    const canvasContainer = document.getElementById('flow-canvas')!;
    const width = canvasContainer.clientWidth;
    const height = canvasContainer.clientHeight;
    this.editor = new FlowEditor(canvasContainer, width, height);

    this.editor.onChange(() => this.updateStatusBar());
    this.editor.onSelectionChange((nodeId, connId) => this.updateStatusBar());
    this.updateStatusBar();

    window.addEventListener('resize', () => {
      const w = canvasContainer.clientWidth;
      const h = canvasContainer.clientHeight;
      this.editor.getCanvas().getSVGElement().setAttribute('width', `${w}`);
      this.editor.getCanvas().getSVGElement().setAttribute('height', `${h}`);
    });
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <div class="flow-toolbar" id="toolbar">
        <span class="brand">FlowDrawer</span>
        <div class="toolbar-group">
          <button id="btn-undo" title="撤销 (Ctrl+Z)">↩ 撤销</button>
          <button id="btn-redo" title="重做 (Ctrl+Y)">↪ 重做</button>
        </div>
        <div class="toolbar-divider"></div>
        <div class="toolbar-group">
          <button id="btn-delete" title="删除选中 (Delete)">🗑 删除</button>
        </div>
        <div class="toolbar-divider"></div>
        <div class="toolbar-group">
          <button id="btn-tree-layout" title="树形自动布局">🌳 树形布局</button>
          <button id="btn-topo-layout" title="拓扑排序布局">📊 拓扑布局</button>
          <button id="btn-auto-route" title="自动路由连线">🔀 自动路由</button>
        </div>
        <div class="toolbar-divider"></div>
        <div class="toolbar-group">
          <button id="btn-export-json" title="导出为 JSON">📋 导出 JSON</button>
          <button id="btn-export-svg" title="导出为 SVG">🖼 导出 SVG</button>
          <button id="btn-export-png" title="导出为 PNG">📷 导出 PNG</button>
        </div>
        <div class="toolbar-divider"></div>
        <div class="toolbar-group">
          <button id="btn-import-json" title="从 JSON 导入">📥 导入 JSON</button>
        </div>
        <div class="toolbar-divider"></div>
        <div class="toolbar-group">
          <button id="btn-clear" title="清空画布">🔄 清空</button>
          <button id="btn-sample" title="加载示例">💡 加载示例</button>
        </div>
      </div>
      <div class="flow-main">
        <div class="flow-sidebar" id="sidebar">
          <div class="sidebar-title">拖拽添加节点</div>
          <div class="node-palette-item" data-shape="rect" draggable="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <rect x="2" y="4" width="20" height="16" rx="2" fill="#e3f2fd" stroke="#1565c0" stroke-width="1.5"/>
              <text x="12" y="14" text-anchor="middle" font-size="8" fill="#1565c0">T</text>
            </svg>
            <span>矩形</span>
          </div>
          <div class="node-palette-item" data-shape="diamond" draggable="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <polygon points="12,2 22,12 12,22 2,12" fill="#fff3e0" stroke="#ef6c00" stroke-width="1.5"/>
              <text x="12" y="14" text-anchor="middle" font-size="8" fill="#ef6c00">D</text>
            </svg>
            <span>菱形</span>
          </div>
          <div class="node-palette-item" data-shape="circle" draggable="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <ellipse cx="12" cy="12" rx="10" ry="10" fill="#e8f5e9" stroke="#2e7d32" stroke-width="1.5"/>
              <text x="12" y="14" text-anchor="middle" font-size="8" fill="#2e7d32">O</text>
            </svg>
            <span>圆形</span>
          </div>
        </div>
        <div class="flow-canvas-container" id="flow-canvas"></div>
      </div>
      <div class="flow-statusbar">
        <span id="status-info">就绪</span>
        <span id="status-undo">撤销: 0</span>
        <span id="status-redo">重做: 0</span>
        <span id="status-shortcut">提示: Ctrl+点击节点创建连线 | Shift+点击连线添加折点 | 双击连线切换贝塞尔/折线 | 双击节点编辑文本</span>
      </div>
      <input type="file" id="file-input" accept=".json" />
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    document.getElementById('btn-undo')!.addEventListener('click', () => {
      this.editor.undo();
      this.updateStatusBar();
    });
    document.getElementById('btn-redo')!.addEventListener('click', () => {
      this.editor.redo();
      this.updateStatusBar();
    });
    document.getElementById('btn-delete')!.addEventListener('click', () => {
      const nodeId = this.editor.getSelectedNodeId();
      const connId = this.editor.getSelectedConnectionId();
      if (nodeId) this.editor.deleteSelectedNode();
      else if (connId) this.editor.deleteSelectedConnection();
      this.updateStatusBar();
    });

    document.getElementById('btn-tree-layout')!.addEventListener('click', () => {
      const layout = new TreeLayout();
      layout.execute(this.editor.getAllNodes(), this.editor.getAllConnections());
      this.editor.renderAll();
      this.editor.notifyChange();
    });

    document.getElementById('btn-topo-layout')!.addEventListener('click', () => {
      const layout = new TopologicalLayout();
      layout.execute(this.editor.getAllNodes(), this.editor.getAllConnections());
      this.editor.renderAll();
      this.editor.notifyChange();
    });

    document.getElementById('btn-auto-route')!.addEventListener('click', () => {
      const router = new AutoRouter();
      router.execute(this.editor.getAllNodes(), this.editor.getAllConnections());
      this.editor.renderAll();
      this.editor.notifyChange();
    });

    document.getElementById('btn-export-json')!.addEventListener('click', () => {
      this.exportJSON();
    });
    document.getElementById('btn-export-svg')!.addEventListener('click', () => {
      SVGExporter.download(this.editor);
    });
    document.getElementById('btn-export-png')!.addEventListener('click', async () => {
      await PNGExporter.download(this.editor);
    });

    document.getElementById('btn-import-json')!.addEventListener('click', () => {
      document.getElementById('file-input')!.click();
    });

    document.getElementById('btn-clear')!.addEventListener('click', () => {
      if (confirm('确定要清空画布吗？此操作不可撤销。')) {
        this.editor.clear();
        this.updateStatusBar();
      }
    });

    document.getElementById('btn-sample')!.addEventListener('click', () => {
      this.loadSample();
    });

    const fileInput = document.getElementById('file-input')!;
    fileInput.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement;
      const file = target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(reader.result as string);
            this.showImportModal(data);
          } catch {
            alert('无法解析 JSON 文件');
          }
        };
        reader.readAsText(file);
        target.value = '';
      }
    });

    this.setupDragFromPalette();
    this.setupCanvasDrop();
  }

  private setupDragFromPalette(): void {
    const items = document.querySelectorAll('.node-palette-item');
    items.forEach((item) => {
      item.addEventListener('dragstart', (e) => {
        const dragEvent = e as DragEvent;
        const shape = (item as HTMLElement).getAttribute('data-shape');
        dragEvent.dataTransfer?.setData('application/flowdrawer-shape', shape || 'rect');
        dragEvent.dataTransfer!.effectAllowed = 'copy';
      });
    });
  }

  private setupCanvasDrop(): void {
    const canvasContainer = document.getElementById('flow-canvas')!;
    canvasContainer.addEventListener('dragover', (e) => {
      const dragEvent = e as DragEvent;
      e.preventDefault();
      dragEvent.dataTransfer!.dropEffect = 'copy';
    });

    canvasContainer.addEventListener('drop', (e) => {
      const dragEvent = e as DragEvent;
      e.preventDefault();
      const shapeStr = dragEvent.dataTransfer?.getData('application/flowdrawer-shape');
      if (!shapeStr) return;

      const shape = shapeStr as NodeShape;
      const canvas = this.editor.getCanvas();
      const pos = canvas.screenToCanvas(e.clientX, e.clientY);
      this.editor.addNode(shape, pos.x - 50, pos.y - 30);
      this.updateStatusBar();
    });
  }

  private exportJSON(): void {
    const data = this.editor.toData();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'flowchart.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  private showImportModal(jsonData: unknown): void {
    const validation = JSONImporter.validate(jsonData);

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    const errorMsg = validation.valid
      ? '<div class="validation-success">✅ 数据格式校验通过</div>'
      : `<div class="validation-errors">❌ ${validation.errors.join('<br>')}</div>`;

    overlay.innerHTML = `
      <div class="modal-content">
        <h3>导入流程图 JSON</h3>
        <textarea readonly id="import-textarea">${JSON.stringify(jsonData, null, 2)}</textarea>
        ${errorMsg}
        <div class="modal-actions">
          <button id="modal-cancel">取消</button>
          <button class="primary" id="modal-import" ${validation.valid ? '' : 'disabled'}>导入</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector('#modal-cancel')!.addEventListener('click', () => {
      document.body.removeChild(overlay);
    });

    if (validation.valid) {
      overlay.querySelector('#modal-import')!.addEventListener('click', () => {
        try {
          const data = JSONImporter.import(jsonData);
          this.loadFromData(data);
          document.body.removeChild(overlay);
        } catch (err) {
          alert(`导入失败: ${(err as Error).message}`);
        }
      });
    }

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        document.body.removeChild(overlay);
      }
    });
  }

  private loadFromData(data: FlowChartData): void {
    this.editor.clear();

    for (const nodeData of data.nodes) {
      const node = new NodeClass(nodeData);
      this.editor.addNodeInternal(node);
    }

    for (const connData of data.connections) {
      const conn = new Connection(connData);
      this.editor.addConnectionInternal(conn);
    }

    this.editor.renderAll();
    this.editor.notifyChange();
    this.updateStatusBar();
  }

  private loadSample(): void {
    try {
      const sampleData: FlowChartData = {
        version: '1.0.0',
        nodes: [
          { id: 'node_1', shape: NodeShape.Rect, x: 80, y: 50, width: 140, height: 60, label: '开始', fillColor: '#e3f2fd', strokeColor: '#1565c0', textColor: '#1565c0' },
          { id: 'node_2', shape: NodeShape.Diamond, x: 300, y: 40, width: 120, height: 80, label: '条件判断', fillColor: '#fff3e0', strokeColor: '#ef6c00', textColor: '#ef6c00' },
          { id: 'node_3', shape: NodeShape.Rect, x: 500, y: 30, width: 140, height: 60, label: '处理A', fillColor: '#e8f5e9', strokeColor: '#2e7d32', textColor: '#2e7d32' },
          { id: 'node_4', shape: NodeShape.Rect, x: 500, y: 120, width: 140, height: 60, label: '处理B', fillColor: '#fce4ec', strokeColor: '#c62828', textColor: '#c62828' },
          { id: 'node_5', shape: NodeShape.Circle, x: 720, y: 45, width: 80, height: 80, label: '结束', fillColor: '#f3e5f5', strokeColor: '#7b1fa2', textColor: '#7b1fa2' },
        ],
        connections: [
          { id: 'conn_1', sourceNodeId: 'node_1', targetNodeId: 'node_2', sourceAnchor: AnchorPosition.Right, targetAnchor: AnchorPosition.Left, waypoints: [], label: '', strokeColor: '#555555', strokeWidth: 2, useBezier: true },
          { id: 'conn_2', sourceNodeId: 'node_2', targetNodeId: 'node_3', sourceAnchor: AnchorPosition.Right, targetAnchor: AnchorPosition.Left, waypoints: [], label: '是', strokeColor: '#2e7d32', strokeWidth: 2, useBezier: true },
          { id: 'conn_3', sourceNodeId: 'node_2', targetNodeId: 'node_4', sourceAnchor: AnchorPosition.Bottom, targetAnchor: AnchorPosition.Left, waypoints: [], label: '否', strokeColor: '#c62828', strokeWidth: 2, useBezier: true },
          { id: 'conn_4', sourceNodeId: 'node_3', targetNodeId: 'node_5', sourceAnchor: AnchorPosition.Right, targetAnchor: AnchorPosition.Left, waypoints: [], label: '', strokeColor: '#555555', strokeWidth: 2, useBezier: true },
          { id: 'conn_5', sourceNodeId: 'node_4', targetNodeId: 'node_5', sourceAnchor: AnchorPosition.Right, targetAnchor: AnchorPosition.Bottom, waypoints: [], label: '', strokeColor: '#555555', strokeWidth: 2, useBezier: true },
        ],
      };

      this.loadFromData(sampleData);
    } catch (err) {
      alert(`加载示例失败: ${(err as Error).message}`);
    }
  }

  private updateStatusBar(): void {
    const nodeCount = this.editor.getAllNodes().length;
    const connCount = this.editor.getAllConnections().length;
    const selectedId = this.editor.getSelectedNodeId() || this.editor.getSelectedConnectionId();
    const cmdMgr = this.editor.getCommandManager();

    const infoEl = document.getElementById('status-info');
    const undoEl = document.getElementById('status-undo');
    const redoEl = document.getElementById('status-redo');

    if (infoEl) {
      if (selectedId) {
        infoEl.textContent = `已选中: ${selectedId} | 节点: ${nodeCount} | 连线: ${connCount}`;
      } else {
        infoEl.textContent = `节点: ${nodeCount} | 连线: ${connCount}`;
      }
    }
    if (undoEl) undoEl.textContent = `撤销: ${cmdMgr.getUndoStackSize()}`;
    if (redoEl) redoEl.textContent = `重做: ${cmdMgr.getRedoStackSize()}`;
  }
}

new FlowDrawerApp();
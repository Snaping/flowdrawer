import { FlowEditor } from '../core/FlowEditor';

export class SVGExporter {
  static export(editor: FlowEditor): string {
    const svgEl = editor.getCanvas().getSVGElement();
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    const serializer = new XMLSerializer();
    return serializer.serializeToString(clone);
  }

  static download(editor: FlowEditor, filename: string = 'flowchart.svg'): void {
    const svgContent = SVGExporter.export(editor);
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

export class PNGExporter {
  static async export(editor: FlowEditor, scale: number = 2): Promise<string> {
    const svgContent = SVGExporter.export(editor);
    const svgBlob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(svgBlob);

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const svgEl = editor.getCanvas().getSVGElement();
        const rect = svgEl.getBoundingClientRect();
        const canvas = document.createElement('canvas');
        canvas.width = rect.width * scale;
        canvas.height = rect.height * scale;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Failed to get 2D context'));
          return;
        }

        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, rect.width, rect.height);

        const dataUrl = canvas.toDataURL('image/png');
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to load SVG image'));
      };
      img.src = url;
    });
  }

  static async download(editor: FlowEditor, filename: string = 'flowchart.png', scale: number = 2): Promise<void> {
    const dataUrl = await PNGExporter.export(editor, scale);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
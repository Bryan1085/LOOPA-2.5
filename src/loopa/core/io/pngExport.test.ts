import { describe, expect, it, vi } from 'vitest';
import { cropCanvasToTransparentPng, dataUrlToPngBlob } from './pngExport';

describe('pngExport utilities', () => {
  it('detecta el recorte mínimo no transparente y produce un PNG sin fondo', () => {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 100;
    srcCanvas.height = 80;

    const rgba = new Uint8ClampedArray(100 * 80 * 4);
    // Colocar un bloque opaco en (30..49, 20..39)
    for (let y = 20; y < 40; y++) {
      for (let x = 30; x < 50; x++) {
        const idx = (y * 100 + x) * 4;
        rgba[idx] = 200;
        rgba[idx + 1] = 120;
        rgba[idx + 2] = 60;
        rgba[idx + 3] = 255;
      }
    }

    const drawImageSpy = vi.fn();
    const clearRectSpy = vi.fn();
    const origCreateElement = document.createElement.bind(document);
    let outCanvasSize = { width: 0, height: 0 };

    const createSpy = vi
      .spyOn(document, 'createElement')
      .mockImplementation((tag: string) => {
        const el = origCreateElement(tag);
        if (tag === 'canvas') {
          const canvasEl = el as HTMLCanvasElement;
          vi.spyOn(canvasEl, 'getContext').mockImplementation(() => {
            if (canvasEl.width === 100) {
              return {
                clearRect: clearRectSpy,
                drawImage: drawImageSpy,
                getImageData: () => ({ data: rgba, width: 100, height: 80 }),
              } as unknown as CanvasRenderingContext2D;
            }
            outCanvasSize = { width: canvasEl.width, height: canvasEl.height };
            return {
              clearRect: clearRectSpy,
              drawImage: drawImageSpy,
            } as unknown as CanvasRenderingContext2D;
          });
          vi.spyOn(canvasEl, 'toDataURL').mockReturnValue(
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          );
        }
        return el;
      });

    try {
      const result = cropCanvasToTransparentPng(srcCanvas, 4);
      expect(result).toMatch(/^data:image\/png;base64,/);
      // Width = (49 - 30 + 1) + 4*2 = 28; Height = (39 - 20 + 1) + 4*2 = 28
      expect(outCanvasSize).toEqual({ width: 28, height: 28 });

      const blob = dataUrlToPngBlob(result!);
      expect(blob.type).toBe('image/png');
      expect(blob.size).toBeGreaterThan(0);
    } finally {
      createSpy.mockRestore();
    }
  });
});

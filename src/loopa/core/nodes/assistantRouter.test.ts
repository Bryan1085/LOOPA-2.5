import { describe, expect, it } from 'vitest';
import { validateAssistantReferenceImages } from './assistantRouter';

describe('LOOPA Code reference image validation', () => {
  it('accepts supported, size-bounded reference images', () => {
    const images = validateAssistantReferenceImages([
      {
        name: 'side-view.jpg',
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,AQID',
      },
    ]);

    expect(images).toEqual([
      {
        name: 'side-view.jpg',
        mimeType: 'image/jpeg',
        data: 'AQID',
      },
    ]);
  });

  it('rejects mismatched mime types and too many references', () => {
    expect(() =>
      validateAssistantReferenceImages([
        {
          name: 'reference.png',
          mimeType: 'image/png',
          dataUrl: 'data:image/jpeg;base64,AQID',
        },
      ]),
    ).toThrow(/validar/);
    expect(() =>
      validateAssistantReferenceImages(new Array(5).fill({
        name: 'reference.png',
        mimeType: 'image/png',
        dataUrl: 'data:image/png;base64,AQID',
      })),
    ).toThrow(/como máximo/);
  });
});

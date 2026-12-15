import { describe, expect, it } from 'vitest';
import { prepareAiReferenceImageFile } from './imageReference';

describe('LOOPA CODE AI reference image preparation', () => {
  it('rejects non-image files before attempting image processing', async () => {
    const file = new File(['print("not an image")'], 'script.py', {
      type: 'text/x-python',
    });

    await expect(prepareAiReferenceImageFile(file)).rejects.toThrow(
      /Formato no compatible/,
    );
  });
});

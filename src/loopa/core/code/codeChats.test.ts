import { beforeEach, describe, expect, it } from 'vitest';
import { createCodeChat, deleteCodeChat, loadCodeChats, resetCodeChat, saveCodeChat } from './codeChats';
import { generateLocalGeometry } from './localGeometryGenerator';

describe('LOOPA CODE local chats', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps chat lists isolated by project and persists geometry edits', () => {
    const chat = createCodeChat('project-a');
    const design = generateLocalGeometry('Crea un vehículo');
    saveCodeChat('project-a', {
      ...chat,
      design,
      messages: [
        {
          id: 'message-1',
          role: 'assistant',
          text: design.summary,
          createdAt: Date.now(),
        },
      ],
      updatedAt: Date.now(),
    });

    expect(loadCodeChats('project-a')[0].design?.name).toBe('Vehículo');
    expect(loadCodeChats('project-b')).toHaveLength(0);
  });

  it('resets or deletes a chat without affecting its project object data', () => {
    const chat = createCodeChat('project-a');
    const withGeometry = {
      ...chat,
      design: generateLocalGeometry('Crea una mesa'),
      linkedObjectId: 'obj-123',
    };
    saveCodeChat('project-a', withGeometry);

    const reset = resetCodeChat('project-a', withGeometry);
    expect(reset[0].design).toBeNull();
    expect(reset[0].linkedObjectId).toBeNull();
    expect(deleteCodeChat('project-a', chat.id)).toHaveLength(0);
  });

  it('reports corrupt chat data instead of silently clearing it', () => {
    window.localStorage.setItem('loopa_code_chats_v1:project-a', '{invalid');
    expect(() => loadCodeChats('project-a')).toThrow();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearCustomNodeRegistry, listCustomNodes } from '../core/nodes/customNodeRegistry';
import { BUILTIN_CUSTOM_NODE_EXAMPLES, serializeLoopaNodePackage } from '../core/nodes/customNodeTypes';
import { NodeCreatorPanel } from './NodeCreatorPanel';

afterEach(() => {
  clearCustomNodeRegistry();
});

describe('LOOPA Node Creator UI Integration', () => {
  it('loads example nodes, verifies .loopanode import, and inserts a custom node', async () => {
    const onInsertNode = vi.fn();

    render(
      <NodeCreatorPanel
        onClose={vi.fn()}
        onInsertNodeToGraph={onInsertNode}
      />,
    );

    expect(screen.getByTestId('loopa-node-creator-panel')).toBeVisible();

    // Verify Import .loopanode pipeline with valid JSON package
    fireEvent.click(screen.getByTestId('node-creator-tab-import'));
    const pkgJson = serializeLoopaNodePackage(BUILTIN_CUSTOM_NODE_EXAMPLES[0]);
    const textarea = screen.getByLabelText('Contenido JSON del paquete .loopanode');
    fireEvent.change(textarea, { target: { value: pkgJson } });
    fireEvent.click(screen.getByTestId('custom-node-verify-import-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('custom-node-import-pipeline')).toBeVisible();
      expect(screen.getByTestId('custom-node-import-install-btn')).toBeEnabled();
    });

    fireEvent.click(screen.getByTestId('custom-node-import-install-btn'));
    expect(listCustomNodes().length).toBe(1);

    // Library now shows the installed custom node and lets us insert it into the graph
    const insertBtn = screen.getByTestId('insert-custom-node-parametric_staircase');
    fireEvent.click(insertBtn);

    expect(onInsertNode).toHaveBeenCalledWith('custom:parametric_staircase');
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoopaCodeWebPage from './LoopaCodeWebPage';

vi.mock('./CustomNodePreview3D', () => ({
  CustomNodePreview3D: () => <div data-testid="custom-node-preview-3d" />,
}));

describe('LOOPA CODE Web page', () => {
  it('creates a local model and exposes the transfer JSON', async () => {
    render(<LoopaCodeWebPage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Describe el modelo 3D' }), {
      target: { value: 'Crea un cubo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    expect(await screen.findByText('Vista previa · Cubo')).toBeTruthy();
    expect(screen.getByTestId('custom-node-preview-3d')).toBeTruthy();
    fireEvent.click(screen.getByText('Ver paquete JSON transferible'));
    await waitFor(() => {
      const codeArea = screen.getByRole('textbox', {
        name: 'Código JSON del modelo',
      }) as HTMLTextAreaElement;
      expect(codeArea.value).toContain('"format": "loopa-code-model"');
    });
  });

  it('clearly states that image references are not sent or interpreted yet', () => {
    render(<LoopaCodeWebPage />);
    expect(
      screen.getByRole('button', { name: 'Adjuntar imágenes de referencia' }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Adjuntar imágenes de referencia' })
        .getAttribute('title'),
    ).toContain('IA visual aún no está conectada');
  });
});

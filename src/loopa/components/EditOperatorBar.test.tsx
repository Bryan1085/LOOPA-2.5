import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { SerializedEditableMesh } from '../core/mesh/EditableMesh';
import { EditOperatorParams, EditOperatorSession } from '../state/useModelerStore';
import { handleIntegerFieldWheel } from './integerFieldWheel';
import { EditOperatorBar } from './EditOperatorBar';

const emptyMesh: SerializedEditableMesh = {
  vertices: [],
  edges: [],
  faces: [],
  nextVertexNum: 1,
  nextEdgeNum: 1,
  nextFaceNum: 1,
};

function createSession(config: EditOperatorParams): EditOperatorSession {
  return {
    objectId: 'object-1',
    baseMesh: emptyMesh,
    baseSelectionMode: 'edge',
    baseSelectedIds: [],
    config,
  };
}

function StatefulEditOperatorBar({
  session,
}: {
  session: EditOperatorSession;
}) {
  const [config, setConfig] = useState(session.config);
  return (
    <EditOperatorBar
      session={{ ...session, config }}
      onUpdateConfig={setConfig}
      onConfirm={() => {}}
      onCancel={() => {}}
    />
  );
}

afterEach(() => {
  document.removeEventListener('wheel', handleIntegerFieldWheel, true);
  cleanup();
});

describe('EditOperatorBar integer parameter fields', () => {
  it('shows bevel segments as a number field and changes them with the mouse wheel', () => {
    document.addEventListener('wheel', handleIntegerFieldWheel, {
      capture: true,
      passive: false,
    });
    render(
      <StatefulEditOperatorBar
        session={createSession({
          type: 'bevel',
          params: {
            width: 0.1,
            segments: 2,
            profile: 0.5,
            clampOverlap: true,
          },
        })}
      />,
    );

    const segments = screen.getByRole('spinbutton', { name: 'Segmentos' });
    expect(segments).toHaveValue(2);
    fireEvent.wheel(segments, { deltaY: -1 });
    expect(segments).toHaveValue(3);
  });

  it('shows loop-cut count and changes it with the mouse wheel', () => {
    document.addEventListener('wheel', handleIntegerFieldWheel, {
      capture: true,
      passive: false,
    });
    render(
      <StatefulEditOperatorBar
        session={createSession({
          type: 'loop_cut',
          params: { edgeId: 'edge-1', cuts: 2, slide: 0 },
        })}
      />,
    );

    const cuts = screen.getByRole('spinbutton', { name: 'Cortes' });
    expect(cuts).toHaveValue(2);
    fireEvent.wheel(cuts, { deltaY: -1 });
    expect(cuts).toHaveValue(3);
  });

  it('shows a scale controller window for LoopTools circle and updates circle scale', () => {
    render(
      <StatefulEditOperatorBar
        session={createSession({
          type: 'circle',
          params: { scale: 1 },
        })}
      />,
    );

    const scaleInput = screen.getByRole('spinbutton', { name: 'Escala' });
    const scaleSlider = screen.getByRole('slider', { name: 'Deslizador Escala' });
    expect(scaleInput).toHaveValue(1);

    fireEvent.change(scaleSlider, { target: { value: '1.75' } });
    expect(scaleInput).toHaveValue(1.75);

    fireEvent.click(screen.getByRole('button', { name: '2x' }));
    expect(scaleInput).toHaveValue(2);
  });
});

describe('EditOperatorBar circle controls', () => {
  it('updates the live circle scale with its numeric control', () => {
    render(
      <StatefulEditOperatorBar
        session={createSession({
          type: 'circle',
          params: { radiusScale: 1 },
        })}
      />,
    );

    const scale = screen.getByRole('spinbutton');
    expect(scale).toHaveValue(1);
    fireEvent.change(scale, { target: { value: '2.5' } });
    expect(scale).toHaveValue(2.5);
  });
});

describe('EditOperatorBar influence controls', () => {
  it('renders 0-100 influence slider, numeric input, and presets', () => {
    render(
      <StatefulEditOperatorBar
        session={createSession({
          type: 'influence',
          params: { amount: 100 },
        })}
      />,
    );

    const slider = screen.getByRole('slider', { name: 'Deslizador Influencia' });
    const input = screen.getByRole('spinbutton', { name: 'Influencia' });
    expect(input).toHaveValue(100);

    fireEvent.change(slider, { target: { value: '45' } });
    expect(input).toHaveValue(45);

    fireEvent.click(screen.getByRole('button', { name: '75' }));
    expect(input).toHaveValue(75);
  });
});


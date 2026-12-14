import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoopaAiAdvisorModal } from '../../../components/LoopaAiAdvisorModal';
import { TutorialFloatingHud } from '../../../components/academy/TutorialFloatingHud';
import { TutorialSpotlightOverlay } from '../../../components/academy/TutorialSpotlightOverlay';
import { createPrimitiveMesh } from '../../mesh/primitives';
import type { SceneObjectData } from '../../project/types';
import { emitAcademyAction, subscribeAcademyActions } from '../actionBus';
import { answerTutorialQuestionOffline, getOfflineToolHelp } from '../offlineAdvisorKb';
import {
  clearActiveTutorialSession,
  computeAcademyUserLevel,
  loadAcademyProgress,
  markTutorialCompleted,
  saveTutorialBookmark,
} from '../progressStorage';
import { ACADEMY_TUTORIALS, getTutorialById, getTutorialsByDifficulty } from '../tutorials';
import type { TutorialStepBaseline, TutorialValidationContext } from '../types';

function makeMeshObject(
  id: string,
  primitiveType: SceneObjectData['primitiveType'],
  overrides: Partial<SceneObjectData> = {},
): SceneObjectData {
  return {
    id,
    name: primitiveType ?? 'Objeto',
    objectType: 'mesh',
    primitiveType,
    mesh: createPrimitiveMesh(primitiveType ?? 'cube').toJSON(),
    transform: {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    visible: true,
    locked: false,
    shading: 'flat',
    modifiers: [],
    ...overrides,
  };
}

const DEFAULT_BASELINE: TutorialStepBaseline = {
  objectCount: 0,
  selectedObjectId: null,
  selectedModifierCount: 0,
  selectedMeshVertexCount: 0,
  selectedMeshFaceCount: 0,
  materialCount: 0,
  activeMaterialColor: null,
  selectedTransformSignature: null,
};

function makeCtx(
  overrides: Partial<TutorialValidationContext> = {},
): TutorialValidationContext {
  return {
    sceneObjects: [],
    selectedObject: null,
    selectedObjectIds: new Set(),
    workMode: 'object',
    editSelectionMode: 'face',
    selectedComponentIds: new Set(),
    activeTool: 'select',
    activeOperatorType: null,
    displayMode: 'solid',
    materials: [],
    activeAppId: 'modeler',
    activeView: 'layout',
    linerOpen: false,
    linerTab: 'hierarchy',
    proportionalEnabled: false,
    lastEvent: null,
    stepEvents: [],
    baseline: DEFAULT_BASELINE,
    ...overrides,
  };
}

describe('Academia LOOPA — Core & Ecosystem Tutorials', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('registers all tutorials (5 principiante + 9 básico) with valid metadata and steps', () => {
    expect(ACADEMY_TUTORIALS).toHaveLength(14);
    expect(getTutorialsByDifficulty('principiante')).toHaveLength(5);
    expect(getTutorialsByDifficulty('basico')).toHaveLength(9);

    const expectedTitles = [
      'Crear una dona',
      'Crear una taza de café',
      'Crear una botella',
      'Crear una mesa sencilla',
      'Crear una maceta',
      'Crear una flor',
      'Crear una silla',
      'Crear una lámpara',
      'Crear un jarrón',
      'Crear un pequeño banco',
      'Simular partículas en LOOPA Nodes',
      'Crear materiales PBR prácticos',
      'Desplegar UVs para materiales',
      'Crear formas simples con Sculpt',
    ];
    expect(ACADEMY_TUTORIALS.map((t) => t.title)).toEqual(expectedTitles);

    const uniqueIds = new Set(ACADEMY_TUTORIALS.map((t) => t.id));
    expect(uniqueIds.size).toBe(14);

    for (const tutorial of ACADEMY_TUTORIALS) {
      expect(tutorial.estimatedMinutes).toBeGreaterThan(0);
      expect(tutorial.steps.length).toBeGreaterThanOrEqual(5);
      for (const step of tutorial.steps) {
        expect(step.id.length).toBeGreaterThan(2);
        expect(step.title.length).toBeGreaterThan(2);
        expect(step.explanation.length).toBeGreaterThan(10);
        expect(step.helpTopic.length).toBeGreaterThan(1);
        expect(typeof step.isCompleted).toBe('function');
        if (step.target) {
          expect(() => document.querySelector(step.target!.selector)).not.toThrow();
        }
      }
    }
  });

  it('validates the full 9-step Donut tutorial end-to-end including mistake feedback', () => {
    const donut = getTutorialById('donut')!;
    expect(donut.steps).toHaveLength(9);

    // Step 1: open primitive menu
    expect(donut.steps[0].isCompleted(makeCtx())).toBe(false);
    expect(
      donut.steps[0].isCompleted(
        makeCtx({ stepEvents: [{ type: 'primitive_menu_toggled', open: true }] }),
      ),
    ).toBe(true);

    // Step 2: add torus (and check mistake detection for cube)
    const mistake = donut.steps[1].detectMistake?.(
      { type: 'primitive_added', primitiveType: 'cube', workMode: 'object' },
      makeCtx(),
    );
    expect(mistake?.message).toContain('Toroide');
    const torusObj = makeMeshObject('torus-1', 'torus');
    expect(
      donut.steps[1].isCompleted(
        makeCtx({
          sceneObjects: [torusObj],
          selectedObject: torusObj,
          stepEvents: [{ type: 'primitive_added', primitiveType: 'torus', objectId: 'torus-1', workMode: 'object' }],
        }),
      ),
    ).toBe(true);

    // Step 3: open LINER modifiers tab
    expect(donut.steps[2].isCompleted(makeCtx({ linerOpen: false, linerTab: 'modifiers' }))).toBe(false);
    expect(donut.steps[2].isCompleted(makeCtx({ linerOpen: true, linerTab: 'modifiers' }))).toBe(true);

    // Step 4: add subdivision modifier
    const torusWithSubdiv = makeMeshObject('torus-1', 'torus', {
      modifiers: [{ id: 'm1', type: 'subdivision', name: 'Subdivision', enabled: true, params: { levels: 1, renderLevels: 2, simple: false } }],
    });
    expect(
      donut.steps[3].isCompleted(
        makeCtx({ selectedObject: torusWithSubdiv, linerOpen: true, linerTab: 'modifiers' }),
      ),
    ).toBe(true);

    // Step 5: level 2 subdivision
    const torusWithSubdiv2 = makeMeshObject('torus-1', 'torus', {
      modifiers: [{ id: 'm1', type: 'subdivision', name: 'Subdivision', enabled: true, params: { levels: 2, renderLevels: 2, simple: false } }],
    });
    expect(donut.steps[4].isCompleted(makeCtx({ selectedObject: torusWithSubdiv }))).toBe(false);
    expect(donut.steps[4].isCompleted(makeCtx({ selectedObject: torusWithSubdiv2 }))).toBe(true);

    // Step 6: Shade Smooth
    const smoothTorus = makeMeshObject('torus-1', 'torus', { shading: 'smooth' });
    expect(donut.steps[5].isCompleted(makeCtx({ selectedObject: smoothTorus }))).toBe(true);

    // Step 7: Material Preview
    expect(donut.steps[6].isCompleted(makeCtx({ displayMode: 'material' }))).toBe(true);

    // Step 8: Open LOOPA Materials
    expect(donut.steps[7].isCompleted(makeCtx({ activeView: 'materials' }))).toBe(true);

    // Step 9: Update material color
    expect(
      donut.steps[8].isCompleted(
        makeCtx({
          activeView: 'materials',
          stepEvents: [{ type: 'material_updated', materialId: 'mat-1', patchKeys: ['color'] }],
        }),
      ),
    ).toBe(true);
  });

  it('publishes and unsubscribes actionBus events cleanly', () => {
    const received: string[] = [];
    const unsub = subscribeAcademyActions((ev) => received.push(ev.type));
    emitAcademyAction({ type: 'primitive_menu_toggled', open: true });
    emitAcademyAction({ type: 'tool_selected', tool: 'scale' });
    unsub();
    emitAcademyAction({ type: 'camera_focused' });
    expect(received).toEqual(['primitive_menu_toggled', 'tool_selected']);
  });

  it('persists tutorial bookmarks, completions, and computes user levels offline', () => {
    let progress = loadAcademyProgress();
    expect(progress.completedTutorialIds).toEqual([]);
    expect(computeAcademyUserLevel(progress.completedTutorialIds.length, 10).id).toBe('explorador');

    progress = saveTutorialBookmark(progress, 'donut', 4);
    expect(loadAcademyProgress().tutorialStepBookmarks['donut']).toBe(4);

    progress = markTutorialCompleted(progress, 'donut');
    progress = markTutorialCompleted(progress, 'coffee_mug');
    expect(loadAcademyProgress().completedTutorialIds).toEqual(['donut', 'coffee_mug']);
    expect(computeAcademyUserLevel(progress.completedTutorialIds.length, 10).id).toBe('principiante');

    progress = clearActiveTutorialSession(progress);
    expect(loadAcademyProgress().activeSession).toBeNull();
  });

  it('answers tool and modeling questions in Spanish completely offline', () => {
    expect(getOfflineToolHelp('extrude').title).toContain('Extruir');
    const donut = getTutorialById('donut')!;
    const answer = answerTutorialQuestionOffline('¿Cómo funciona Shade Smooth?', {
      tutorial: donut,
      step: donut.steps[5],
      workMode: 'object',
    });
    expect(answer).toContain('Shade Smooth');
  });
});

describe('Academia LOOPA — UI Components', () => {
  it('renders all ecosystem tutorials in LoopaAiAdvisorModal, filters by difficulty, and starts a tutorial', () => {
    const onStartTutorial = vi.fn();
    const onClose = vi.fn();

    render(
      <LoopaAiAdvisorModal
        isOpen
        onClose={onClose}
        selectedObject={null}
        workMode="object"
        activeAppId="modeler"
        sceneObjects={[]}
        academyProgress={{
          completedTutorialIds: ['donut'],
          tutorialStepBookmarks: {},
          activeSession: null,
        }}
        onStartTutorial={onStartTutorial}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Academia LOOPA' })).toBeInTheDocument();
    expect(screen.getByText('1/14 completados')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Básico (9)' })).toBeInTheDocument();
    expect(screen.getByText('1. Crear una dona')).toBeInTheDocument();
    expect(screen.getByText('14. Crear formas simples con Sculpt')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('academy-filter-basico'));
    expect(screen.queryByText('1. Crear una dona')).not.toBeInTheDocument();
    expect(screen.getByText('6. Crear una flor')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('academy-filter-principiante'));
    expect(screen.getByText('1. Crear una dona')).toBeInTheDocument();
    expect(screen.queryByText('6. Crear una flor')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('academy-start-coffee_mug'));
    expect(onStartTutorial).toHaveBeenCalledWith('coffee_mug', 0);
    expect(onClose).toHaveBeenCalled();
  });

  it('renders TutorialFloatingHud controls, completion state, pause toggle, and offline Q&A', () => {
    const donut = getTutorialById('donut')!;
    const onNext = vi.fn();
    const onRepeatStep = vi.fn();
    const onTogglePause = vi.fn();
    const onExit = vi.fn();

    render(
      <TutorialFloatingHud
        tutorial={donut}
        stepIndex={1}
        paused={false}
        stepCompleted
        mistakeFeedback={null}
        tutorialCompletedScreen={false}
        nextTutorial={getTutorialById('coffee_mug')!}
        selectedObjectName="Toroide"
        workMode="object"
        activeAppId="modeler"
        onNext={onNext}
        onPrev={vi.fn()}
        onRepeatStep={onRepeatStep}
        onTogglePause={onTogglePause}
        onExit={onExit}
        onFinishTutorial={vi.fn()}
        onRestartTutorial={vi.fn()}
        onStartNextTutorial={vi.fn()}
        onOpenAcademyLibrary={vi.fn()}
      />,
    );

    expect(screen.getByText(/Paso 2 de 9/)).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-step-completed-banner')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tutorial-next-btn'));
    expect(onNext).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('tutorial-repeat-btn'));
    expect(onRepeatStep).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('tutorial-pause-btn'));
    expect(onTogglePause).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('tutorial-qa-toggle'));
    fireEvent.click(screen.getByTestId('tutorial-qa-send'));
    expect(screen.getByTestId('tutorial-qa-answer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tutorial-exit-btn'));
    expect(onExit).toHaveBeenCalled();
  });

  it('highlights mounted UI controls without blocking pointer interaction and resolves prerequisites', () => {
    const donut = getTutorialById('donut')!;
    const stepTwo = donut.steps[1]; // targets primitive-torus, prereq add-primitive-btn

    // Only prerequisite button exists in DOM with visible rect
    const container = document.createElement('div');
    const addBtn = document.createElement('button');
    addBtn.setAttribute('data-tutorial-target', 'add-primitive-btn');
    addBtn.getBoundingClientRect = () =>
      ({
        left: 20,
        top: 120,
        right: 160,
        bottom: 160,
        width: 140,
        height: 40,
        x: 20,
        y: 120,
        toJSON: () => ({}),
      }) as DOMRect;
    container.appendChild(addBtn);
    document.body.appendChild(container);

    render(
      <TutorialSpotlightOverlay
        active
        paused={false}
        step={stepTwo}
        validationCtx={makeCtx()}
        stepCompleted={false}
      />,
    );

    const overlay = screen.getByTestId('tutorial-spotlight-overlay');
    expect(overlay.className).toContain('pointer-events-none');
    expect(screen.getByTestId('tutorial-spotlight-callout').textContent).toContain(
      'Agregar objeto',
    );

    document.body.removeChild(container);
  });
});

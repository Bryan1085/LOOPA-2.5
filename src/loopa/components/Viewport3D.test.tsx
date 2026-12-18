import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MODELER_SETTINGS } from "../core/project/storage";
import type { SceneObjectData } from "../core/project/types";
import { Viewport3D, Viewport3DHandle } from "./Viewport3D";

const viewportEngineMocks = vi.hoisted(() => ({
  setCameraPreset: vi.fn(),
  hitTestObjectAt: vi.fn(() => "object-1"),
  hitTestEditComponentAt: vi.fn(() => "edge-42"),
  beginKeyboardTransform: vi.fn(() => true),
  confirmKeyboardTransform: vi.fn(),
  cancelKeyboardTransform: vi.fn(),
  getEditSelectionPivotScreen: vi.fn(() => ({ x: 20, y: 25 })),
  getExtrudePointerDistanceDelta: vi.fn(() => 0.125),
}));

vi.mock("../engine/ViewportEngine", () => ({
  ViewportEngine: class MockViewportEngine {
    syncScene = vi.fn();
    dispose = vi.fn();
    setCameraPreset = viewportEngineMocks.setCameraPreset;
    hitTestObjectAt = viewportEngineMocks.hitTestObjectAt;
    hitTestEditComponentAt = viewportEngineMocks.hitTestEditComponentAt;
    focusSelected = vi.fn();
    setOrbitFromDelta = vi.fn();
    beginKeyboardTransform = viewportEngineMocks.beginKeyboardTransform;
    confirmKeyboardTransform = viewportEngineMocks.confirmKeyboardTransform;
    cancelKeyboardTransform = viewportEngineMocks.cancelKeyboardTransform;
    getEditSelectionPivotScreen = viewportEngineMocks.getEditSelectionPivotScreen;
    getExtrudePointerDistanceDelta =
      viewportEngineMocks.getExtrudePointerDistanceDelta;
  },
}));

vi.mock("./AxisGizmoWidget", () => ({
  AxisGizmoWidget: () => null,
}));

function createViewportProps(
  overrides: Partial<React.ComponentProps<typeof Viewport3D>> = {},
): React.ComponentProps<typeof Viewport3D> {
  return {
    objects: [],
    materials: [],
    selectedObject: null,
    selectedObjectId: null,
    selectedObjectIds: new Set(),
    workMode: "object",
    editSelectionMode: "vertex",
    selectedComponentIds: new Set(),
    activeTool: "select",
    axisConstraint: "none",
    projection: "perspective",
    settings: DEFAULT_MODELER_SETTINGS,
    meshRevision: 0,
    toastMessage: null,
    screenShiftActive: false,
    screenModifiers: { shift: false, ctrl: false, alt: false },
    operatorSession: null,
    canUndo: false,
    canRedo: false,
    onSelectObject: vi.fn(),
    onSelectComponent: vi.fn(),
    onPickLoopCutEdge: vi.fn(),
    onTwoFingerUndo: vi.fn(),
    onThreeFingerRedo: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onLiveObjectTransform: vi.fn(),
    onCommitObjectTransform: vi.fn(),
    onCommitObjectTransforms: vi.fn(),
    onCommitMeshEdit: vi.fn(),
    onUpdateOperatorConfig: vi.fn(),
    onConfirmOperator: vi.fn(),
    onCancelOperator: vi.fn(),
    onChangeAxisConstraint: vi.fn(),
    onToggleProjection: vi.fn(),
    onToggleXray: vi.fn(),
    onToggleFaceOrientation: vi.fn(),
    onToggleGrid: vi.fn(),
    onToggleMultiSelectTouch: vi.fn(),
    onToggleScreenShift: vi.fn(),
    onReleaseScreenModifiers: vi.fn(),
    onUpdateTouchSettings: vi.fn(),
    onUpdateRadialSlot: vi.fn(),
    onResetRadialSlot: vi.fn(),
    onResetRadialLayout: vi.fn(),
    onAddPrimitive: vi.fn(),
    onSelectTool: vi.fn(),
    onDuplicateObject: vi.fn(),
    onApplyObjectTransform: vi.fn(),
    onCenterObjectOrigin: vi.fn(),
    onSeparateSelectedGeometry: vi.fn(),
    onHideObject: vi.fn(),
    onDeleteObject: vi.fn(),
    onToggleWorkMode: vi.fn(),
    onChangeEditSelectionMode: vi.fn(),
    onSelectAll: vi.fn(),
    onDeselectAll: vi.fn(),
    onStartOperator: vi.fn(),
    onConvertNgonToQuads: vi.fn(),
    onFillSelection: vi.fn(),
    onConnectVertexPath: vi.fn(),
    onRecalculateOutside: vi.fn(),
    onFlipNormals: vi.fn(),
    onQuickDissolve: vi.fn(),
    onExecuteContextualDelete: vi.fn(),
    onToggleProportional: vi.fn(),
    onToggleProportionalConnected: vi.fn(),
    onChangeProportionalRadius: vi.fn(),
    onSaveProject: vi.fn(),
    onOpenSettings: vi.fn(),
    ...overrides,
  };
}

function createCircleOperatorSession(radiusScale = 1) {
  return {
    objectId: "object-1",
    baseMesh: {
      vertices: [],
      edges: [],
      faces: [],
      nextVertexNum: 1,
      nextEdgeNum: 1,
      nextFaceNum: 1,
    },
    baseSelectionMode: "face" as const,
    baseSelectedIds: [],
    config: {
      type: "circle" as const,
      params: { radiusScale },
    },
  };
}

describe("Viewport3D keyboard shortcut controls", () => {
  it("updates extrude distance from mouse movement and renders an axis guide", () => {
    const onUpdateOperatorConfig = vi.fn();
    const operatorSession = {
      objectId: "object-1",
      baseMesh: {
        vertices: [],
        edges: [],
        faces: [],
        nextVertexNum: 1,
        nextEdgeNum: 1,
        nextFaceNum: 1,
      },
      baseSelectionMode: "face" as const,
      baseSelectedIds: [],
      config: {
        type: "extrude" as const,
        params: {
          distance: 0.2,
          axis: "x" as const,
          individual: false,
        },
      },
    };
    render(
      <Viewport3D
        {...createViewportProps({ operatorSession, onUpdateOperatorConfig })}
      />,
    );

    expect(screen.getByTestId("extrude-move-guide")).toHaveAttribute(
      "aria-label",
      "Guía de extrusión x",
    );
    fireEvent.pointerMove(window, { clientX: 12, clientY: 14 });

    expect(
      viewportEngineMocks.getExtrudePointerDistanceDelta,
    ).toHaveBeenCalledWith(0, 0, 12, 14, "x");
    expect(onUpdateOperatorConfig).toHaveBeenCalledWith({
      type: "extrude",
      params: { distance: 0.325, axis: "x", individual: false },
    });
  });

  it("confirms an extrusion with the physical left mouse button", () => {
    const onConfirmOperator = vi.fn();
    const operatorSession = {
      objectId: "object-1",
      baseMesh: {
        vertices: [],
        edges: [],
        faces: [],
        nextVertexNum: 1,
        nextEdgeNum: 1,
        nextFaceNum: 1,
      },
      baseSelectionMode: "face" as const,
      baseSelectedIds: [],
      config: {
        type: "extrude" as const,
        params: {
          distance: 0.2,
          axis: "normal" as const,
          individual: false,
        },
      },
    };
    render(
      <Viewport3D
        {...createViewportProps({
          workMode: "edit",
          operatorSession,
          onConfirmOperator,
        })}
      />,
    );

    fireEvent.pointerDown(screen.getByTestId("viewport-engine-mount"), {
      button: 0,
      pointerType: "mouse",
    });

    expect(onConfirmOperator).toHaveBeenCalledOnce();
  });

  it("sets a normal offset of 0.01 and confirms extrusion with the physical right mouse button", () => {
    const onConfirmOperator = vi.fn();
    const onUpdateOperatorConfig = vi.fn();
    const operatorSession = {
      objectId: "object-1",
      baseMesh: {
        vertices: [],
        edges: [],
        faces: [],
        nextVertexNum: 1,
        nextEdgeNum: 1,
        nextFaceNum: 1,
      },
      baseSelectionMode: "face" as const,
      baseSelectedIds: [],
      config: {
        type: "extrude" as const,
        params: {
          distance: 0.2,
          axis: "x" as const,
          individual: false,
        },
      },
    };
    const props = createViewportProps({
      workMode: "edit",
      operatorSession,
      onConfirmOperator,
      onUpdateOperatorConfig,
    });
    const { rerender } = render(<Viewport3D {...props} />);

    fireEvent.pointerDown(screen.getByTestId("viewport-engine-mount"), {
      button: 2,
      pointerType: "mouse",
    });

    expect(onUpdateOperatorConfig).toHaveBeenCalledWith({
      type: "extrude",
      params: { distance: 0.01, axis: "normal", individual: false },
    });
    expect(onConfirmOperator).not.toHaveBeenCalled();

    rerender(
      <Viewport3D
        {...props}
        operatorSession={{
          ...operatorSession,
          config: {
            type: "extrude",
            params: { distance: 0.01, axis: "normal", individual: false },
          },
        }}
      />,
    );

    expect(onConfirmOperator).toHaveBeenCalledOnce();
  });

  it("shows a circle scale guide and adjusts the preview from pointer movement", () => {
    const onUpdateOperatorConfig = vi.fn<
      React.ComponentProps<typeof Viewport3D>["onUpdateOperatorConfig"]
    >();
    render(
      <Viewport3D
        {...createViewportProps({
          workMode: "edit",
          operatorSession: createCircleOperatorSession(),
          onUpdateOperatorConfig,
        })}
      />,
    );

    expect(screen.getByTestId("circle-scale-guide")).toHaveAttribute(
      "aria-label",
      "Gizmo de escala del círculo 1.00",
    );
    fireEvent.pointerMove(window, {
      clientX: 120,
      clientY: 25,
      pointerType: "mouse",
    });

    expect(onUpdateOperatorConfig).toHaveBeenCalledWith({
      type: "circle",
      params: { radiusScale: expect.any(Number) },
    });
    const updatedConfig = onUpdateOperatorConfig.mock.calls[0][0];
    expect(updatedConfig.type).toBe("circle");
    if (updatedConfig.type === "circle") {
      expect(updatedConfig.params.radiusScale).toBeGreaterThan(1);
    }
  });

  it("confirms circle by mouse click or touch release", () => {
    const onConfirmOperator = vi.fn();
    const { rerender } = render(
      <Viewport3D
        {...createViewportProps({
          workMode: "edit",
          operatorSession: createCircleOperatorSession(),
          onConfirmOperator,
        })}
      />,
    );

    fireEvent.pointerDown(screen.getByTestId("viewport-engine-mount"), {
      button: 0,
      pointerType: "mouse",
    });
    expect(onConfirmOperator).toHaveBeenCalledOnce();

    onConfirmOperator.mockClear();
    rerender(
      <Viewport3D
        {...createViewportProps({
          workMode: "edit",
          operatorSession: createCircleOperatorSession(),
          onConfirmOperator,
        })}
      />,
    );

    fireEvent.pointerDown(screen.getByTestId("viewport-engine-mount"), {
      button: 0,
      pointerType: "touch",
      pointerId: 7,
      clientX: 20,
      clientY: 25,
    });
    expect(onConfirmOperator).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, {
      pointerType: "touch",
      pointerId: 7,
    });
    expect(onConfirmOperator).toHaveBeenCalledOnce();
  });

  it("starts, confirms, and cancels keyboard-driven transforms", () => {
    const ref = createRef<Viewport3DHandle>();
    viewportEngineMocks.beginKeyboardTransform.mockClear();
    viewportEngineMocks.confirmKeyboardTransform.mockClear();
    viewportEngineMocks.cancelKeyboardTransform.mockClear();
    render(<Viewport3D {...createViewportProps()} ref={ref} />);

    act(() => {
      expect(ref.current?.startKeyboardTransform("rotate")).toBe(true);
      ref.current?.confirmKeyboardTransform();
      ref.current?.cancelKeyboardTransform();
    });

    expect(viewportEngineMocks.beginKeyboardTransform).toHaveBeenCalledWith(
      "rotate",
      0,
      0,
    );
    expect(viewportEngineMocks.confirmKeyboardTransform).toHaveBeenCalledOnce();
    expect(viewportEngineMocks.cancelKeyboardTransform).toHaveBeenCalledOnce();
  });

  it("exposes add-menu and focused camera preset actions for keyboard shortcuts", () => {
    const ref = createRef<Viewport3DHandle>();
    viewportEngineMocks.setCameraPreset.mockClear();
    render(
      <Viewport3D
        {...createViewportProps({ projection: "orthographic" })}
        ref={ref}
      />,
    );

    act(() => {
      ref.current?.openAddPrimitiveMenu();
      ref.current?.setCameraPreset("top", true);
    });

    expect(screen.getByRole("button", { name: /Cubo/ })).toBeInTheDocument();
    expect(viewportEngineMocks.setCameraPreset).toHaveBeenCalledWith(
      "top",
      true,
    );
  });
});

describe("Viewport3D quick edit tools", () => {
  it("shows the shortcut palette and starts its selected action", () => {
    const onStartOperator = vi.fn();
    const onQuickTransform = vi.fn();
    const onHideSelected = vi.fn();
    const onConnectVertexPath = vi.fn();
    const onSelectConnectedComponent = vi.fn();
    render(
      <Viewport3D
        {...createViewportProps({
          workMode: "edit",
          onStartOperator,
          onQuickTransform,
          onHideSelected,
          onConnectVertexPath,
          onSelectConnectedComponent,
        })}
      />,
    );

    fireEvent.click(screen.getByTestId("viewport-quick-tools-toggle"));
    expect(screen.getByRole("toolbar", { name: "Herramientas rápidas de edición" })).toBeInTheDocument();
    for (const label of [
      "Extruir (E)",
      "Insertar (I)",
      "Escalar (S)",
      "Rotar (R)",
      "Seleccionar conectado (L)",
      "Mover (G)",
      "Conectar vértices (J)",
      "Fusionar (M)",
      "Ocultar selección (H)",
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }

    const activateTool = (label: string) => {
      if (!screen.queryByTestId("viewport-quick-tools")) {
        fireEvent.click(screen.getByTestId("viewport-quick-tools-toggle"));
      }
      fireEvent.click(screen.getByRole("button", { name: label }));
    };

    activateTool("Extruir (E)");
    activateTool("Insertar (I)");
    activateTool("Escalar (S)");
    activateTool("Rotar (R)");
    activateTool("Seleccionar conectado (L)");
    activateTool("Mover (G)");
    activateTool("Conectar vértices (J)");
    activateTool("Fusionar (M)");
    activateTool("Ocultar selección (H)");

    expect(onStartOperator).toHaveBeenNthCalledWith(1, "extrude");
    expect(onStartOperator).toHaveBeenNthCalledWith(2, "inset");
    expect(onStartOperator).toHaveBeenNthCalledWith(3, "merge");
    expect(onQuickTransform).toHaveBeenNthCalledWith(1, "scale");
    expect(onQuickTransform).toHaveBeenNthCalledWith(2, "rotate");
    expect(onQuickTransform).toHaveBeenNthCalledWith(3, "move");
    expect(onSelectConnectedComponent).toHaveBeenCalledOnce();
    expect(onConnectVertexPath).toHaveBeenCalledOnce();
    expect(onHideSelected).toHaveBeenCalledOnce();
  });
});

describe("Viewport3D modifier combo menu guard", () => {
  it.each(["object", "edit"] as const)(
    "offers primitive insertion in %s mode",
    (workMode) => {
      const onAddPrimitive = vi.fn();
      render(
        <Viewport3D
          {...createViewportProps({ workMode, onAddPrimitive })}
        />,
      );

      fireEvent.click(screen.getByTestId("viewport-add-primitive"));
      fireEvent.click(screen.getByRole("button", { name: /Cubo/ }));

      expect(onAddPrimitive).toHaveBeenCalledWith("cube");
    },
  );

  it("does not open Modeler Ctrl+Shift or Ctrl+Alt combo menus when allowModifierComboMenus is false (Materials workspace)", () => {
    const { rerender } = render(
      <Viewport3D
        {...createViewportProps({
          allowModifierComboMenus: false,
          screenModifiers: { shift: true, ctrl: true, alt: false },
        })}
      />,
    );

    expect(screen.queryByText(/Primitivas/i)).not.toBeInTheDocument();

    rerender(
      <Viewport3D
        {...createViewportProps({
          allowModifierComboMenus: false,
          screenModifiers: { shift: false, ctrl: true, alt: true },
        })}
      />,
    );
    expect(screen.queryByText(/Operaciones/i)).not.toBeInTheDocument();
  });

  describe("Viewport3D Loop Tools context menu", () => {
    it("offers subdivision and Ngon-to-Quads actions for edit selections", () => {
      const onStartOperator = vi.fn();
      const onConvertNgonToQuads = vi.fn();
      const selectedObject: SceneObjectData = {
        id: "object-1",
        name: "Ngon",
        objectType: "mesh",
        primitiveType: "custom",
        collectionId: "collection-1",
        visible: true,
        locked: false,
        transform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        mesh: {
          vertices: [
            { id: "v0", position: [0, 0, 0] },
            { id: "v1", position: [1, 0, 0] },
            { id: "v2", position: [1.5, 1, 0] },
            { id: "v3", position: [0.5, 1.5, 0] },
            { id: "v4", position: [-0.5, 1, 0] },
          ],
          edges: [],
          faces: [
            {
              id: "face-1",
              vertexIds: ["v0", "v1", "v2", "v3", "v4"],
            },
          ],
          nextVertexNum: 5,
          nextEdgeNum: 1,
          nextFaceNum: 2,
        },
        material: {
          color: "#ffffff",
          roughness: 0.5,
          metalness: 0,
        },
        modifiers: [],
      };
      const { container } = render(
        <Viewport3D
          {...createViewportProps({
            workMode: "edit",
            editSelectionMode: "face",
            selectedObject,
            selectedObjectId: selectedObject.id,
            selectedComponentIds: new Set(["face-1"]),
            onStartOperator,
            onConvertNgonToQuads,
          })}
        />,
      );
      const viewport = container.querySelector("main > div > div");
      expect(viewport).not.toBeNull();

      fireEvent.contextMenu(viewport as HTMLElement, {
        clientX: 120,
        clientY: 90,
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Subdividir selección" }),
      );
      expect(onStartOperator).toHaveBeenCalledWith("subdivide");

      fireEvent.contextMenu(viewport as HTMLElement, {
        clientX: 120,
        clientY: 90,
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Convertir Ngon a Quads" }),
      );
      expect(onConvertNgonToQuads).toHaveBeenCalledOnce();
    });

    it("opens the Loop Tools menu on right-click in edit mode and selects the hit edge loop", () => {
      const onSelectEdgeTopology = vi.fn();
      const { container } = render(
        <Viewport3D
          {...createViewportProps({
            workMode: "edit",
            editSelectionMode: "edge",
            onSelectEdgeTopology,
          })}
        />,
      );
      const viewport = container.querySelector("main > div > div");
      expect(viewport).not.toBeNull();

      fireEvent.contextMenu(viewport as HTMLElement, {
        clientX: 120,
        clientY: 90,
      });
      expect(screen.getByText("Loop Tools")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Circular selección" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Aplanar selección" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Suavizar selección" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Seleccionar Loop" }));
      expect(onSelectEdgeTopology).toHaveBeenCalledWith("loop", "edge-42");
    });

    it("opens Loop Tools immediately when openLoopToolsMenu is invoked (emulated right click button in edit mode)", () => {
      const ref = createRef<Viewport3DHandle>();
      const onSelectEdgeTopology = vi.fn();
      const onStartOperator = vi.fn();
      render(
        <Viewport3D
          {...createViewportProps({
            workMode: "edit",
            editSelectionMode: "edge",
            selectedComponentIds: new Set(["edge-7"]),
            onSelectEdgeTopology,
            onStartOperator,
          })}
          ref={ref}
        />,
      );

      act(() => {
        ref.current?.openLoopToolsMenu();
      });

      expect(screen.getByText("Loop Tools")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Circular selección" })).toBeInTheDocument();
      const influenceBtn = screen.getByRole("button", { name: "Influencia (0–100)" });
      expect(influenceBtn).toBeEnabled();
      fireEvent.click(influenceBtn);
      expect(onStartOperator).toHaveBeenCalledWith("influence");

      act(() => {
        ref.current?.openLoopToolsMenu();
      });

      fireEvent.click(screen.getByRole("button", { name: "Seleccionar Loop" }));
      expect(onSelectEdgeTopology).toHaveBeenCalledWith("loop", "edge-7");
    });

    it("opens default object context menu on right-click in object mode but suppresses it after right-drag pan", () => {
      const onSelectObject = vi.fn();
      const { container } = render(
        <Viewport3D
          {...createViewportProps({
            workMode: "object",
            onSelectObject,
          })}
        />,
      );
      const viewport = container.querySelector("main > div > div");
      expect(viewport).not.toBeNull();

      // Right-drag pan in object mode -> suppresses context menu
      fireEvent.pointerDown(viewport!, {
        pointerId: 1,
        pointerType: "mouse",
        button: 2,
        clientX: 100,
        clientY: 100,
      });
      fireEvent.pointerMove(viewport!, {
        pointerId: 1,
        pointerType: "mouse",
        button: 2,
        clientX: 130,
        clientY: 120,
      });
      fireEvent.contextMenu(viewport!, { clientX: 130, clientY: 120 });
      expect(onSelectObject).not.toHaveBeenCalled();

      // Static right-click in object mode -> opens default menu and selects hit object
      fireEvent.pointerDown(viewport!, {
        pointerId: 2,
        pointerType: "mouse",
        button: 2,
        clientX: 100,
        clientY: 100,
      });
      fireEvent.contextMenu(viewport!, { clientX: 101, clientY: 101 });
      expect(onSelectObject).toHaveBeenCalledWith("object-1");
    });
  });

  it("aligns the + primitive button cleanly after quick controls without overlapping object/edit or vertex/edge/face buttons in fullscreen", () => {
    const qcBar = document.createElement("div");
    qcBar.setAttribute("data-testid", "workspace-quick-controls");
    let qcRight = 200;
    qcBar.getBoundingClientRect = () =>
      ({
        left: 8,
        top: 62,
        right: qcRight,
        bottom: 98,
        width: qcRight - 8,
        height: 36,
        x: 8,
        y: 62,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(qcBar);

    const origRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.dataset?.testid === "workspace-quick-controls") {
        return qcBar.getBoundingClientRect();
      }
      if (this.className?.includes("relative flex-1 min-h-0 w-full select-none")) {
        return {
          left: 0,
          top: 0,
          right: 1280,
          bottom: 800,
          width: 1280,
          height: 800,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return origRect.call(this);
    };

    try {
      const { rerender } = render(
        <Viewport3D
          {...createViewportProps({
            workMode: "object",
            reserveTopLeftCorner: true,
            reserveTopLeftWrench: true,
          })}
        />,
      );

      let addWrapper = screen.getByTestId("viewport-add-primitive").parentElement!;
      expect(addWrapper.style.top).toBe("62px");
      expect(parseInt(addWrapper.style.left, 10)).toBeGreaterThanOrEqual(208);

      qcRight = 408;
      rerender(
        <Viewport3D
          {...createViewportProps({
            workMode: "edit",
            reserveTopLeftCorner: true,
            reserveTopLeftWrench: true,
          })}
        />,
      );

      addWrapper = screen.getByTestId("viewport-add-primitive").parentElement!;
      expect(addWrapper.style.top).toBe("62px");
      expect(parseInt(addWrapper.style.left, 10)).toBeGreaterThanOrEqual(416);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = origRect;
      document.body.removeChild(qcBar);
    }
  });
});

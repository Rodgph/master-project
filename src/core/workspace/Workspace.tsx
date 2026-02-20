import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { moduleRegistry, moduleRegistryById, type ModuleDefinition } from "../modules/registry";
import "./Workspace.css";

type ModuleId = ModuleDefinition["id"];

type WidgetLayout = {
  h: number;
  id: string;
  moduleId: ModuleId;
  w: number;
  x: number;
  y: number;
  z: number;
};

type ContextMenuState = {
  isOpen: boolean;
  x: number;
  y: number;
};

type DragState = {
  id: string;
  offsetX: number;
  offsetY: number;
};

type ResizeState = {
  id: string;
  startH: number;
  startMouseX: number;
  startMouseY: number;
  startW: number;
};

const WORKSPACE_STORAGE_KEY = "workspace_layout_v1";
const DEFAULT_WIDGET_WIDTH = 420;
const DEFAULT_WIDGET_HEIGHT = 320;

function readSavedLayout() {
  if (typeof window === "undefined") {
    return [] as WidgetLayout[];
  }

  try {
    const rawValue = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);

    if (!rawValue) {
      return [] as WidgetLayout[];
    }

    const parsedValue = JSON.parse(rawValue);

    if (!Array.isArray(parsedValue)) {
      return [] as WidgetLayout[];
    }

    return parsedValue.filter((item): item is WidgetLayout => {
      const moduleDefinition = moduleRegistryById[item?.moduleId as ModuleId];
      return (
        Boolean(moduleDefinition) &&
        typeof item?.id === "string" &&
        typeof item?.x === "number" &&
        typeof item?.y === "number" &&
        typeof item?.w === "number" &&
        typeof item?.h === "number" &&
        typeof item?.z === "number"
      );
    });
  } catch {
    return [] as WidgetLayout[];
  }
}

export function Workspace() {
  const [widgets, setWidgets] = useState<WidgetLayout[]>(() => readSavedLayout());
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
  });
  const [isAddModuleSubmenuOpen, setIsAddModuleSubmenuOpen] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [resizeState, setResizeState] = useState<ResizeState | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);

  const highestZ = useMemo(
    () => widgets.reduce((currentMax, widget) => Math.max(currentMax, widget.z), 0),
    [widgets],
  );

  useEffect(() => {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(widgets));
  }, [widgets]);

  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      if (dragState) {
        setWidgets((currentWidgets) =>
          currentWidgets.map((widget) => {
            if (widget.id !== dragState.id) {
              return widget;
            }

            return {
              ...widget,
              x: event.clientX - dragState.offsetX,
              y: event.clientY - dragState.offsetY,
            };
          }),
        );
      }

      if (resizeState) {
        setWidgets((currentWidgets) =>
          currentWidgets.map((widget) => {
            if (widget.id !== resizeState.id) {
              return widget;
            }

            const definition = moduleRegistryById[widget.moduleId];
            const nextWidth = Math.max(
              definition.constraints.minWidth,
              resizeState.startW + (event.clientX - resizeState.startMouseX),
            );
            const nextHeight = Math.max(
              definition.constraints.minHeight,
              resizeState.startH + (event.clientY - resizeState.startMouseY),
            );

            return {
              ...widget,
              h: nextHeight,
              w: nextWidth,
            };
          }),
        );
      }
    }

    function handlePointerUp() {
      setDragState(null);
      setResizeState(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragState, resizeState]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!contextMenuRef.current) {
        return;
      }

      if (!contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu((currentState) => ({ ...currentState, isOpen: false }));
        setIsAddModuleSubmenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  function bringToFront(id: string) {
    setWidgets((currentWidgets) =>
      currentWidgets.map((widget) =>
        widget.id === id
          ? {
              ...widget,
              z: highestZ + 1,
            }
          : widget,
      ),
    );
  }

  function closeWidget(widgetId: string) {
    setWidgets((currentWidgets) => currentWidgets.filter((widget) => widget.id !== widgetId));
  }

  function openContextMenu(event: ReactMouseEvent<HTMLElement>) {
    event.preventDefault();
    setContextMenu({
      isOpen: true,
      x: event.clientX,
      y: event.clientY,
    });
  }

  function addModule(moduleId: ModuleId) {
    const definition = moduleRegistryById[moduleId];
    const workspaceRect = workspaceRef.current?.getBoundingClientRect();
    const defaultX = workspaceRect ? workspaceRect.left + 48 : 48;
    const defaultY = workspaceRect ? workspaceRect.top + 48 : 48;

    const nextWidget: WidgetLayout = {
      h: Math.max(DEFAULT_WIDGET_HEIGHT, definition.constraints.minHeight),
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      moduleId,
      w: Math.max(DEFAULT_WIDGET_WIDTH, definition.constraints.minWidth),
      x: defaultX + widgets.length * 16,
      y: defaultY + widgets.length * 16,
      z: highestZ + 1,
    };

    setWidgets((currentWidgets) => [...currentWidgets, nextWidget]);
    setContextMenu((currentState) => ({ ...currentState, isOpen: false }));
    setIsAddModuleSubmenuOpen(false);
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>, widget: WidgetLayout) {
    event.preventDefault();
    bringToFront(widget.id);
    setDragState({
      id: widget.id,
      offsetX: event.clientX - widget.x,
      offsetY: event.clientY - widget.y,
    });
  }

  function startResize(event: ReactPointerEvent<HTMLElement>, widget: WidgetLayout) {
    event.preventDefault();
    event.stopPropagation();
    bringToFront(widget.id);
    setResizeState({
      id: widget.id,
      startH: widget.h,
      startMouseX: event.clientX,
      startMouseY: event.clientY,
      startW: widget.w,
    });
  }

  return (
    <main className="workspace-root" onContextMenu={openContextMenu} ref={workspaceRef}>
      {widgets.length === 0 ? (
        <section className="workspace-empty-state" aria-live="polite">
          <h1 className="workspace-empty-title">Workspace vazio</h1>
          <p className="workspace-empty-subtitle">
            Clique com o botao direito para abrir o menu e adicionar um modulo.
          </p>
        </section>
      ) : null}

      {widgets.map((widget) => {
        const definition = moduleRegistryById[widget.moduleId];
        const ModuleComponent = definition.component;

        return (
          <article
            className="workspace-widget"
            key={widget.id}
            onMouseDown={() => bringToFront(widget.id)}
            style={{
              height: widget.h,
              left: widget.x,
              top: widget.y,
              width: widget.w,
              zIndex: widget.z,
            }}
          >
            <header
              className="workspace-widget-header"
              onPointerDown={(event) => startDrag(event, widget)}
            >
              <strong>{definition.title}</strong>
              <button
                className="workspace-widget-close"
                onClick={() => closeWidget(widget.id)}
                type="button"
              >
                Fechar
              </button>
            </header>
            <div className="workspace-widget-body">
              <ModuleComponent />
            </div>
            <div
              className="workspace-widget-resize-handle"
              onPointerDown={(event) => startResize(event, widget)}
            />
          </article>
        );
      })}

      {contextMenu.isOpen ? (
        <div
          className="workspace-context-menu"
          ref={contextMenuRef}
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            className="workspace-context-item"
            onClick={() => setIsAddModuleSubmenuOpen((currentState) => !currentState)}
            type="button"
          >
            Adicionar modulo
          </button>
          {isAddModuleSubmenuOpen ? (
            <div className="workspace-context-submenu">
              {moduleRegistry.map((moduleDefinition) => (
                <button
                  className="workspace-context-item"
                  key={moduleDefinition.id}
                  onClick={() => addModule(moduleDefinition.id)}
                  type="button"
                >
                  {moduleDefinition.title}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

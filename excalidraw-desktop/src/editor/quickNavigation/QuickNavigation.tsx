import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { IconLink, IconPin, IconSettings } from "../../components/Icons";
import { courseText } from "../../localization/courseLanguage";

import { NavigationProperties } from "./NavigationProperties";
import {
  centerOf,
  findMarkers,
  navigateToMarker,
  navigationObjects,
  placementKind,
  placementTool,
  saveNavigationObject,
} from "./navigationObjects";

import "./quickNavigation.css";

import type {
  NavigationData,
  NavigationKind,
  NavigationObject,
  NavigationPoint,
} from "./navigationObjects";

type Properties =
  | { kind: NavigationKind; point: NavigationPoint }
  | { kind: NavigationKind; id: string; initial: NavigationData };

const makeNavigationStore = (api: ExcalidrawImperativeAPI) => {
  let scene: readonly ExcalidrawElement[] | undefined;
  let objects: NavigationObject[] = [];
  let snapshot: ReturnType<typeof read> | undefined;
  let revision = "";

  function read() {
    const current = api.getSceneElementsIncludingDeleted();
    // Panning a large drawing changes the viewport on every frame. Rescan
    // the scene only when its element array has been replaced.
    if (scene !== current) {
      scene = current;
      objects = navigationObjects(current);
    }
    const state = api.getAppState();
    const selected = objects.find(
      ({ element }) => !element.locked && state.selectedElementIds[element.id],
    );
    const zoom = state.zoom.value;
    return {
      objects,
      selected:
        selected && Object.keys(state.selectedElementIds).length === 1
          ? selected
          : undefined,
      active: placementKind(state.activeTool),
      left: objects.length ? state.scrollX * zoom : 0,
      top: objects.length ? state.scrollY * zoom : 0,
      width: objects.length ? state.width : 0,
      height: objects.length ? state.height : 0,
      zoom: objects.length ? zoom : 1,
    };
  }

  return {
    subscribe: (notify: () => void) => api.onChange(notify),
    getSnapshot: () => {
      const next = read();
      const nextRevision = next.objects
        .map(({ element }) => `${element.id}:${element.versionNonce}`)
        .join("|");
      if (
        !snapshot ||
        revision !== nextRevision ||
        snapshot.selected?.element.id !== next.selected?.element.id ||
        snapshot.active !== next.active ||
        snapshot.left !== next.left ||
        snapshot.top !== next.top ||
        snapshot.zoom !== next.zoom ||
        snapshot.width !== next.width ||
        snapshot.height !== next.height
      ) {
        revision = nextRevision;
        snapshot = next;
      }
      return snapshot;
    },
  };
};

const icons = { button: IconLink, marker: IconPin };
const toolLabels = { button: "Add quick jump", marker: "Add jump marker" };

export const QuickNavigation = ({
  api,
  host,
  presenting,
  writable,
}: {
  api: ExcalidrawImperativeAPI;
  host: HTMLElement;
  presenting: boolean;
  writable: boolean;
}) => {
  const { getSnapshot, subscribe } = useMemo(
    () => makeNavigationStore(api),
    [api],
  );
  const view = useSyncExternalStore(subscribe, getSnapshot);
  const [properties, setProperties] = useState<Properties | null>(null);

  useEffect(() => {
    if (!writable) {
      return;
    }
    return api.onPointerUp((tool, state, event) => {
      const kind = placementKind(tool);
      if (
        kind &&
        event.type === "pointerup" &&
        event.button === 0 &&
        !state.drag.hasOccurred
      ) {
        api.setActiveTool({ type: "selection" });
        setProperties({ kind, point: state.origin });
      }
    });
  }, [api, writable]);

  // Anchors start transparent. Also suppress their canvas rendering in the
  // lecture if the author changed their opacity through the shape controls.
  useLayoutEffect(() => {
    if (!presenting) {
      return;
    }
    const overrides = new Map(
      view.objects.flatMap(({ element }) =>
        element.opacity === 0 ? [] : [[element.id, { opacity: 0 }] as const],
      ),
    );
    if (overrides.size) {
      api.setElementRenderOverrides(overrides);
      return () => api.setElementRenderOverrides(null);
    }
  }, [api, presenting, view.objects]);

  const activate = (kind: NavigationKind) => {
    host
      .querySelector<HTMLElement>(".excalidraw-container")
      ?.focus({ preventScroll: true });
    if (view.active === kind) {
      api.setActiveTool({ type: "selection" });
    } else {
      api.setActiveTool(placementTool(kind));
      api.setCursor("crosshair");
    }
  };

  const jump = (data: Extract<NavigationData, { kind: "button" }>) => {
    const targets = findMarkers(view.objects, data.target);
    if (targets.length !== 1) {
      api.setToast({
        message: `${courseText(
          targets.length === 0
            ? "Jump marker not found"
            : "Several jump markers have this name",
        )} (${data.target})`,
        closable: true,
      });
      return;
    }
    navigateToMarker(api, targets[0].element, data.zoom);
  };

  const editSelection = () => {
    const selected = view.selected;
    if (selected) {
      setProperties({
        kind: selected.data.kind,
        id: selected.element.id,
        initial: selected.data,
      });
    }
  };

  return (
    <>
      {view.objects.length > 0 && (
        <div className="quick-nav-layer">
          {view.objects.map(({ element, data }) => {
            if (presenting && data.kind === "marker") {
              return null;
            }
            const center = centerOf(element);
            const left = center.x * view.zoom + view.left;
            const top = center.y * view.zoom + view.top;
            const width = element.width * view.zoom;
            const height = element.height * view.zoom;
            const radius = Math.max(width, height, 48);
            if (
              left + radius < 0 ||
              left - radius > view.width ||
              top + radius < 0 ||
              top - radius > view.height
            ) {
              return null;
            }
            const style = {
              left,
              top,
              width,
              height,
              transform: `translate(-50%, -50%) rotate(${element.angle}rad)`,
            };
            if (data.kind === "marker") {
              return (
                <span
                  key={element.id}
                  className="quick-nav-marker"
                  style={style}
                >
                  <IconPin />
                  <span>{data.name}</span>
                </span>
              );
            }
            const label = `${courseText("Go to marker")} ${data.target}`;
            return presenting ? (
              <button
                key={element.id}
                type="button"
                className="quick-nav-jump"
                style={style}
                title={label}
                aria-label={label}
                onClick={() => jump(data)}
              >
                <span>→ {data.target}</span>
              </button>
            ) : (
              <span key={element.id} className="quick-nav-jump" style={style}>
                <span>→ {data.target}</span>
              </span>
            );
          })}
        </div>
      )}
      {writable && (
        <div
          className="quick-nav-tools"
          role="group"
          aria-label={courseText("Quick navigation tools")}
        >
          {(["button", "marker"] as const).map((kind) => {
            const label = courseText(toolLabels[kind]);
            const Icon = icons[kind];
            return (
              <button
                key={kind}
                type="button"
                className="vault-ibtn"
                title={label}
                aria-label={label}
                aria-pressed={view.active === kind}
                onClick={() => activate(kind)}
              >
                <Icon />
              </button>
            );
          })}
          {view.selected && (
            <button
              type="button"
              className="vault-ibtn"
              title={courseText("Edit jump properties")}
              aria-label={courseText("Edit jump properties")}
              onClick={editSelection}
            >
              <IconSettings />
            </button>
          )}
        </div>
      )}
      {writable && properties && (
        <NavigationProperties
          kind={properties.kind}
          initial={"initial" in properties ? properties.initial : undefined}
          onClose={() => setProperties(null)}
          onSave={(data) => {
            if (
              data.kind === "marker" &&
              findMarkers(view.objects, data.name).some(
                ({ element }) =>
                  !("id" in properties && element.id === properties.id),
              )
            ) {
              return courseText("This jump marker name is already in use.");
            }
            return saveNavigationObject(api, data, properties)
              ? null
              : courseText("This object is no longer editable.");
          }}
        />
      )}
    </>
  );
};

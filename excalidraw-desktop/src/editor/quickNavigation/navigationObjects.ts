import { arrayToMap, MAX_ZOOM, MIN_ZOOM } from "@excalidraw/common";
import { newElementWith, syncMovedIndices } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

export type NavigationData =
  | { kind: "marker"; name: string }
  | { kind: "button"; target: string; zoom?: number };

export type NavigationKind = NavigationData["kind"];
export type NavigationPoint = { x: number; y: number };
export const MIN_NAVIGATION_PERCENT = MIN_ZOOM * 100;
export const MAX_NAVIGATION_PERCENT = MAX_ZOOM * 100;

const DATA_KEY = "vaultdrawQuickNavigation";
const CUSTOM_TYPES = {
  button: "vaultdraw.navigation.button",
  marker: "vaultdraw.navigation.marker",
} as const;

export const placementTool = (kind: NavigationKind) => ({
  type: "custom" as const,
  customType: CUSTOM_TYPES[kind],
});

export const placementKind = (tool: AppState["activeTool"]) => {
  if (tool.type === "custom") {
    if (tool.customType === CUSTOM_TYPES.button) {
      return "button";
    }
    if (tool.customType === CUSTOM_TYPES.marker) {
      return "marker";
    }
  }
  return null;
};

export const navigationData = (element: ExcalidrawElement) => {
  if (element.type !== "rectangle" || element.isDeleted) {
    return null;
  }
  const data = element.customData?.[DATA_KEY] as
    | Partial<NavigationData>
    | undefined;
  if (data?.kind === "marker" && typeof data.name === "string" && data.name) {
    return { kind: "marker", name: data.name } as const;
  }
  if (
    data?.kind === "button" &&
    typeof data.target === "string" &&
    data.target
  ) {
    const zoom = data.zoom;
    return {
      kind: "button",
      target: data.target,
      zoom:
        typeof zoom === "number" && zoom >= MIN_ZOOM && zoom <= MAX_ZOOM
          ? zoom
          : undefined,
    } as const;
  }
  return null;
};

export const navigationObjects = (elements: readonly ExcalidrawElement[]) =>
  elements.flatMap((element) => {
    const data = navigationData(element);
    return data ? [{ element, data }] : [];
  });

export type NavigationObject = ReturnType<typeof navigationObjects>[number];

export const findMarkers = (
  objects: readonly NavigationObject[],
  name: string,
) => objects.filter(({ data }) => data.kind === "marker" && data.name === name);

export const centerOf = ({ x, y, width, height }: ExcalidrawElement) => ({
  x: x + width / 2,
  y: y + height / 2,
});

export const saveNavigationObject = (
  api: ExcalidrawImperativeAPI,
  data: NavigationData,
  where: { id: string } | { point: NavigationPoint },
) => {
  const current = api.getSceneElementsIncludingDeleted();
  if ("id" in where) {
    const original = current.find((element) => element.id === where.id);
    if (
      !original ||
      original.locked ||
      navigationData(original)?.kind !== data.kind
    ) {
      return false;
    }
    const updated = newElementWith(original, {
      customData: { ...original.customData, [DATA_KEY]: data },
    });
    api.updateScene({
      elements: current.map((element) =>
        element === original ? updated : element,
      ),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    return true;
  }

  const width = data.kind === "marker" ? 26 : 64;
  const height = data.kind === "marker" ? 26 : 30;
  // The rectangle supplies selection, dragging and undo. The overlay supplies its appearance.
  const [element] = convertToExcalidrawElements([
    {
      type: "rectangle",
      x: where.point.x - width / 2,
      y: where.point.y - height / 2,
      width,
      height,
      backgroundColor: "#dbeafe",
      fillStyle: "solid",
      roughness: 0,
      opacity: 0,
      customData: { [DATA_KEY]: data },
    },
  ]);
  const elements = [...current, element];
  syncMovedIndices(elements, arrayToMap([element]));
  api.updateScene({
    elements,
    appState: { selectedElementIds: { [element.id]: true } },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return true;
};

export const navigateToMarker = (
  api: ExcalidrawImperativeAPI,
  marker: ExcalidrawElement,
  zoom: number | undefined,
) => {
  const { x, y } = centerOf(marker);
  const { width, height } = api.getAppState();
  // Fitting an area sized to the viewport at the requested zoom gives an
  // exact zoom while reusing the editor's combined pan and zoom animation.
  const halfWidth = zoom ? width / (2 * zoom) : 0;
  const halfHeight = zoom ? height / (2 * zoom) : 0;
  api.setViewport({
    target: [x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight],
    fit: zoom ? "contain" : "none",
    offsets: { top: 0, right: 0, bottom: 0, left: 0 },
    animation: true,
  });
};

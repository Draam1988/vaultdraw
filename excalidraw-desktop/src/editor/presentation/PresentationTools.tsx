import { useCallback, useEffect, useSyncExternalStore } from "react";

import { updateActiveTool } from "@excalidraw/common";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import {
  laserPointerToolIcon,
  stickyNoteToolIcon,
} from "@excalidraw/excalidraw/components/icons";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { isTextEditingTarget } from "../../commands/context";
import { courseText } from "../../localization/courseLanguage";

import "./presentation.css";

export const PresentationTools = ({
  api,
  host,
  canAddSticker,
}: {
  api: ExcalidrawImperativeAPI;
  host: HTMLElement;
  canAddSticker: boolean;
}) => {
  const subscribe = useCallback(
    (notify: () => void) => api.onChange(notify),
    [api],
  );
  const activeTool = useSyncExternalStore(
    subscribe,
    () => api.getAppState().activeTool.type,
  );
  const toggleTool = useCallback(
    (tool: "laser" | "stickynote") => {
      const state = api.getAppState();
      if (state.activeTool.type === tool) {
        api.updateScene({
          appState: {
            activeTool: updateActiveTool(state, { type: "selection" }),
          },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      } else {
        api.setActiveTool({ type: tool });
      }
      host.querySelector<HTMLElement>(".excalidraw-container")?.focus({
        preventScroll: true,
      });
    },
    [api, host],
  );

  useEffect(() => {
    const doc = host.ownerDocument;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.code !== "KeyK" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        doc.activeElement?.closest("[data-voice-transcript]") ||
        isTextEditingTarget(doc.activeElement)
      ) {
        return;
      }
      event.preventDefault();
      if (!event.repeat) {
        toggleTool("laser");
      }
    };
    const win = doc.defaultView;
    win?.addEventListener("keydown", handleKeyDown);
    return () => win?.removeEventListener("keydown", handleKeyDown);
  }, [host, toggleTool]);

  const laserLabel = courseText("Laser pointer");
  const stickerLabel = courseText("Sticky note");

  return (
    <div
      className="lecture-tools"
      role="group"
      aria-label={courseText("Presentation tools")}
    >
      <button
        type="button"
        className="vault-ibtn"
        title={`${laserLabel} (K)`}
        aria-label={laserLabel}
        aria-keyshortcuts="K"
        aria-pressed={activeTool === "laser"}
        onClick={() => toggleTool("laser")}
      >
        {laserPointerToolIcon}
      </button>
      <button
        type="button"
        className="vault-ibtn"
        title={
          canAddSticker
            ? stickerLabel
            : courseText("Sticky notes require a writable drawing")
        }
        aria-label={stickerLabel}
        aria-pressed={activeTool === "stickynote"}
        disabled={!canAddSticker}
        onClick={() => toggleTool("stickynote")}
      >
        {stickyNoteToolIcon}
      </button>
    </div>
  );
};

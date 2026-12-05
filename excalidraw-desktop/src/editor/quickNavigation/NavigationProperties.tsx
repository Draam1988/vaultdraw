import { useState } from "react";

import { Dialog } from "../../components/Dialog";
import { courseText } from "../../localization/courseLanguage";

import {
  MAX_NAVIGATION_PERCENT,
  MIN_NAVIGATION_PERCENT,
} from "./navigationObjects";

import type { NavigationData, NavigationKind } from "./navigationObjects";

export const NavigationProperties = ({
  kind,
  initial,
  onSave,
  onClose,
}: {
  kind: NavigationKind;
  initial?: NavigationData;
  onSave: (data: NavigationData) => string | null;
  onClose: () => void;
}) => {
  const [name, setName] = useState(
    initial?.kind === "marker" ? initial.name : initial?.target ?? "",
  );
  const [percent, setPercent] = useState(
    initial?.kind === "button" && initial.zoom !== undefined
      ? String(Number((initial.zoom * 100).toFixed(4)))
      : "",
  );
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      title={courseText(kind === "marker" ? "Jump marker" : "Quick jump")}
      titleId="quick-navigation-properties"
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        const value = name.trim();
        if (!value) {
          setError(courseText("Enter a marker name."));
          return;
        }
        const zoom = percent === "" ? undefined : Number(percent) / 100;
        const result = onSave(
          kind === "marker"
            ? { kind, name: value }
            : { kind, target: value, zoom },
        );
        if (result) {
          setError(result);
        } else {
          onClose();
        }
      }}
      footer={
        <>
          <button type="button" className="vault-btn" onClick={onClose}>
            {courseText("Cancel")}
          </button>
          <button type="submit" className="vault-btn vault-btn--primary">
            {courseText("Save")}
          </button>
        </>
      }
    >
      <div className="quick-nav-fields">
        <label>
          {courseText(kind === "marker" ? "Marker name" : "Go to marker")}
          <input
            autoFocus
            required
            maxLength={64}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {kind === "button" && (
          <label>
            {courseText("Zoom (%)")}
            <input
              type="number"
              min={MIN_NAVIGATION_PERCENT}
              max={MAX_NAVIGATION_PERCENT}
              step="any"
              placeholder={courseText("Current zoom")}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
            />
          </label>
        )}
        {error && <div role="alert">{error}</div>}
      </div>
    </Dialog>
  );
};

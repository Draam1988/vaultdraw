import { useSyncExternalStore } from "react";

import { courseText } from "../../localization/courseLanguage";

import {
  EXTENSION_FIELDS,
  type ExtensionId,
} from "../../extensionSwitches/registry";
import {
  getPreferences,
  subscribePreferences,
  updatePreferences,
} from "../../vault/preferences";
import { SwitchRow } from "../controls";

import type { StepProps } from "../types";

/** The optional extras offered at setup, in order. Each is a Settings → Extensions switch. */
export const SETUP_EXTRAS: readonly {
  id: ExtensionId;
  label: string;
  hint: string;
}[] = [
  {
    id: "notes",
    label: courseText("Markdown notes"),
    hint: courseText("Open and edit .md files next to your drawings."),
  },
  {
    id: "formula",
    label: courseText("Formulas"),
    hint: courseText("Typeset maths on the canvas."),
  },
  {
    id: "mermaid",
    label: courseText("Mermaid diagrams"),
    hint: courseText("Turn Mermaid text into shapes."),
  },
  {
    id: "pdf-import",
    label: courseText("PDF import"),
    hint: courseText("Bring PDF pages in as pictures."),
  },
  {
    id: "graph",
    label: courseText("Graph view"),
    hint: courseText("See how your drawings link together."),
  },
  {
    id: "history",
    label: courseText("History panel"),
    hint: courseText("Browse and restore earlier versions."),
  },
];

export const Extras = ({ env }: StepProps) => {
  const { win } = env;
  const prefs = useSyncExternalStore(
    subscribePreferences,
    () => getPreferences(win),
    () => getPreferences(win),
  );
  return (
    <>
      {SETUP_EXTRAS.map((e) => (
        <SwitchRow
          key={e.id}
          id={`setup-ext-${e.id}`}
          label={e.label}
          hint={e.hint}
          checked={prefs[EXTENSION_FIELDS[e.id]]}
          onChange={(on) =>
            updatePreferences({ [EXTENSION_FIELDS[e.id]]: on }, win)
          }
        />
      ))}
      {/* Read the setting: on a re-run the AI assistant may be on (toimprove 326). */}
      <p className="vault-setup__note" data-testid="setup-ai-note">
        {prefs.aiEnabled
          ? courseText("AI assistant: on. Turn it off in Settings.")
          : courseText(
              "AI assistant: off. It sends nothing until you turn it on in Settings, where its privacy note is shown first.",
            )}
      </p>
    </>
  );
};

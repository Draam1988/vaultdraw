import { useSyncExternalStore } from "react";

import { courseText } from "../../localization/courseLanguage";

import {
  getPreferences,
  subscribePreferences,
  updatePreferences,
} from "../../vault/preferences";
import { ChoiceGroup, SwitchRow } from "../controls";

import type { HomePage } from "../../vault/preferences";
import type { StepProps } from "../types";

/** Save delays offered; anything else in config.toml is left as it is. */
export const SAVE_SPEEDS = [
  {
    value: 500,
    label: courseText("Quick"),
    hint: courseText("half a second after you stop"),
  },
  {
    value: 2000,
    label: courseText("Relaxed"),
    hint: courseText("two seconds"),
  },
  { value: 5000, label: courseText("Slow"), hint: courseText("five seconds") },
] as const;

export const LINE_STYLES = [
  {
    value: 0,
    label: courseText("Clean"),
    hint: courseText("straight, precise lines"),
  },
  {
    value: 1,
    label: courseText("Hand-drawn"),
    hint: courseText("Excalidraw's look"),
  },
  { value: 2, label: courseText("Rough"), hint: courseText("extra sketchy") },
] as const;

export const START_PAGES = [
  {
    value: "full",
    label: courseText("Recent"),
    hint: courseText("actions and recent drawings"),
  },
  {
    value: "minimal",
    label: courseText("Minimal"),
    hint: courseText("actions only"),
  },
  {
    value: "blank",
    label: courseText("Blank"),
    hint: courseText("an empty page"),
  },
] as const;

export const Basics = ({ env }: StepProps) => {
  const { win } = env;
  const prefs = useSyncExternalStore(
    subscribePreferences,
    () => getPreferences(win),
    () => getPreferences(win),
  );
  return (
    <>
      <SwitchRow
        id="setup-vim"
        label={courseText("Vim-style keys in notes")}
        hint={courseText("Modal editing when you write Markdown notes.")}
        checked={prefs.notesVim}
        onChange={(notesVim) => updatePreferences({ notesVim }, win)}
      />
      <SwitchRow
        id="setup-markdown"
        label={courseText("Markdown mode in new drawings")}
        hint={courseText(
          "Type # and a space to make a heading, right on the canvas.",
        )}
        checked={prefs.markdownTyping}
        onChange={(markdownTyping) =>
          updatePreferences({ markdownTyping }, win)
        }
      />
      <ChoiceGroup<number>
        name="setup-save"
        label={courseText("Saving")}
        value={prefs.autosaveDelayMs}
        columns={3}
        options={SAVE_SPEEDS.map((o) => ({ ...o }))}
        onChange={(autosaveDelayMs) =>
          updatePreferences({ autosaveDelayMs }, win)
        }
      />
      <ChoiceGroup<HomePage>
        name="setup-start-page"
        label={courseText("Start page")}
        value={prefs.homePage}
        columns={3}
        options={START_PAGES.map((o) => ({ ...o }))}
        onChange={(homePage) => updatePreferences({ homePage }, win)}
      />
      <ChoiceGroup<number>
        name="setup-lines"
        label={courseText("Line style of new shapes")}
        value={prefs.defaultRoughness}
        columns={3}
        options={LINE_STYLES.map((o) => ({ ...o }))}
        onChange={(defaultRoughness) =>
          updatePreferences({ defaultRoughness }, win)
        }
      />
    </>
  );
};

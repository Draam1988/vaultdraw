import { useSyncExternalStore } from "react";

import { courseText, isRussianCourse } from "../../localization/courseLanguage";

import { EXTENSION_FIELDS } from "../../extensionSwitches/registry";
import { getSettingsStatus } from "../../vault/settingsSync";
import {
  getPreferences,
  isOffline,
  subscribePreferences,
} from "../../vault/preferences";

import { LINE_STYLES, SAVE_SPEEDS } from "./Basics";
import { SETUP_EXTRAS } from "./Extras";

import type { StepProps, VaultChoice } from "../types";

const on = (v: boolean) =>
  isRussianCourse ? courseText(v ? "On" : "Off") : v ? "on" : "off";

export const vaultSummary = (c: VaultChoice): string => {
  switch (c.kind) {
    case "keep":
      return courseText("The open vault stays");
    case "recent":
      return c.path;
    case "open":
      return courseText("You pick a folder next");
    case "create":
      return courseText("You create a new vault next");
    case "obsidian":
      return courseText("You pick your Obsidian vault next");
    default:
      return courseText("Decided later");
  }
};

export const Done = ({ env }: StepProps) => {
  const prefs = useSyncExternalStore(
    subscribePreferences,
    () => getPreferences(env.win),
    () => getPreferences(env.win),
  );
  const extrasOn = SETUP_EXTRAS.filter(
    (e) => prefs[EXTENSION_FIELDS[e.id]],
  ).length;
  const save = SAVE_SPEEDS.find((s) => s.value === prefs.autosaveDelayMs);
  const lines = LINE_STYLES.find((s) => s.value === prefs.defaultRoughness);
  const rows: [string, string][] = [
    [
      "Look",
      `${courseText(
        prefs.theme === "system"
          ? "Follow system"
          : prefs.theme === "dark"
          ? "Dark"
          : "Light",
      )}, ${prefs.colorTheme}`,
    ],
    [
      "Notes",
      isRussianCourse
        ? `Клавиши Vim — ${on(prefs.notesVim)}, Markdown — ${on(
            prefs.markdownTyping,
          )}`
        : `Vim keys ${on(prefs.notesVim)}, Markdown mode ${on(
            prefs.markdownTyping,
          )}`,
    ],
    [
      "Saving",
      isRussianCourse
        ? `${save?.label ?? `${prefs.autosaveDelayMs} мс`}, линии: ${(
            lines?.label ?? "свой стиль"
          ).toLowerCase()}`
        : `${save?.label ?? `${prefs.autosaveDelayMs} ms`}, ${(
            lines?.label ?? "custom"
          ).toLowerCase()} lines`,
    ],
    ["Internet", courseText(isOffline(prefs) ? "Offline mode" : "Online")],
    [
      "Extras",
      isRussianCourse
        ? `${extrasOn} из ${SETUP_EXTRAS.length} включено, ИИ-помощник — ${on(
            prefs.aiEnabled,
          )}`
        : `${extrasOn} of ${SETUP_EXTRAS.length} on, AI assistant ${on(
            prefs.aiEnabled,
          )}`,
    ],
    ["Vault", vaultSummary(env.vaultChoice)],
  ];
  const path = getSettingsStatus().configPath ?? "config.toml";
  return (
    <>
      <dl className="vault-setup__summary" data-testid="setup-summary">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{courseText(k)}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="vault-setup__note">
        {courseText("Your choices are saved in")} <code>{path}</code>
        {courseText(
          ". You can change all of this in Settings or by editing that file.",
        )}{" "}
        <em>{courseText("Run setup again")}</em>{" "}
        {courseText("in the command palette brings this back.")}
      </p>
    </>
  );
};

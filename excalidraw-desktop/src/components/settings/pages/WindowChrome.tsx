import { useSyncExternalStore } from "react";

import { courseText } from "../../../localization/courseLanguage";

import {
  getPreferences,
  subscribePreferences,
  updatePreferences,
} from "../../../vault/preferences";
import { SettingRow } from "../SettingRow";
import { useSettings, type SettingControls } from "../SettingsContext";

import { Segmented } from "./controls";

import type { WindowDecorations } from "../../../vault/windowChrome";

const OPTIONS: readonly { label: string; val: WindowDecorations }[] = [
  { label: courseText("Custom"), val: "custom" },
  { label: courseText("Native"), val: "native" },
];

const DecorationsSetting = () => {
  const { win } = useSettings();
  const value = useSyncExternalStore(
    subscribePreferences,
    () => getPreferences(win).windowDecorations,
  );
  return (
    <SettingRow id="window-decorations">
      <Segmented
        label={courseText("Window title bar")}
        options={OPTIONS}
        value={value}
        onChange={(next) => updatePreferences({ windowDecorations: next }, win)}
      />
    </SettingRow>
  );
};

export const windowChromeControls: SettingControls = {
  "window-decorations": { Component: DecorationsSetting },
};

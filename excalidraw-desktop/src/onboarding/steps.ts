import { courseText } from "../localization/courseLanguage";

/**
 * The whole first-run flow: one list. Add, remove or reorder a screen by
 * editing this list only; each screen is a small component in steps/.
 */
import { Basics } from "./steps/Basics";
import { Done } from "./steps/Done";
import { Extras } from "./steps/Extras";
import { Look } from "./steps/Look";
import { Network } from "./steps/Network";
import { Vault } from "./steps/Vault";
import { Welcome } from "./steps/Welcome";

import type { SetupStep } from "./types";

export const SETUP_STEPS: readonly SetupStep[] = [
  {
    id: "welcome",
    hero: true,
    title: () => courseText("Your Excalidraw drawings, in a folder you own"),
    nextLabel: () => courseText("Get started"),
    Component: Welcome,
  },
  {
    id: "look",
    title: () => courseText("How should it look?"),
    subtitle: () =>
      courseText("Pick a mode and a theme. The window changes as you choose."),
    Component: Look,
  },
  {
    id: "basics",
    title: () => courseText("A few basics"),
    subtitle: () => courseText("How you want to write and save."),
    Component: Basics,
  },
  {
    id: "network",
    title: () => courseText("Use the internet?"),
    subtitle: () =>
      courseText("On by default. One switch turns every online feature off."),
    Component: Network,
  },
  {
    id: "extras",
    title: () => courseText("Which extras do you want?"),
    subtitle: () =>
      courseText("Each is optional and costs nothing while it is off."),
    Component: Extras,
  },
  {
    id: "vault",
    title: (env) =>
      env.hasVault
        ? courseText("Which vault?")
        : courseText("Where are your drawings?"),
    subtitle: () =>
      courseText(
        "A vault is a folder. Nothing in it is changed until you act.",
      ),
    Component: Vault,
  },
  {
    id: "done",
    title: () => courseText("You are set"),
    nextLabel: (env) =>
      env.vaultChoice.kind === "none"
        ? courseText("Choose a vault")
        : env.vaultChoice.kind === "keep"
        ? courseText("Finish")
        : courseText("Open my vault"),
    Component: Done,
  },
];

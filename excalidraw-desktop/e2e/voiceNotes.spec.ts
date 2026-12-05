import { expect } from "@playwright/test";

import { test } from "./fixture";
import {
  A,
  PAIR,
  clickTree,
  expectShown,
  openSeededVault,
} from "./tabsHelpers";

// An AAC fixture for the dropped file and byte forwarding.
const audioFixture =
  "AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAA15tb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAB9AAABdwAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACiXRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAABdwAAAAAAAAAAAAAAAAQEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAXcAAAAQAAAEAAAAAAgFtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAB9AAABhwFXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFuZGxlcgAAAAGsbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAFwc3RibAAAAGpzdHNkAAAAAAAAAAEAAABabXA0YQAAAAAAAAABAAAAAAAAAAAAAQAQAAAAAB9AAAAAAAA2ZXNkcwAAAAADgICAJQABAASAgIAXQBUAAAAAAC7gAAABJgWAgIAFFYhW5QAGgICAAQIAAAAgc3R0cwAAAAAAAAACAAAAGAAABAAAAAABAAABwAAAABxzdHNjAAAAAAAAAAEAAAABAAAAGQAAAAEAAAB4c3RzegAAAAAAAAAAAAAAGQAAABMAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAUc3RjbwAAAAAAAAABAAADigAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAAAZAAAAAQAAAGF1ZHRhAAAAWW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALGlsc3QAAAAkqXRvbwAAABxkYXRhAAAAAQAAAABMYXZmNjMuMS4xMDEAAAAIZnJlZQAAAHttZGF03ABMYXZjNjMuMS4xMDEAAjBADgEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBw==";

test("voice notes can be recorded, imported and played in presentation", async ({
  page,
}) => {
  await page.addInitScript((source) => {
    const bytes = Uint8Array.from(atob(source), (character) =>
      character.charCodeAt(0),
    );
    const imported = { id: "note-1234567890123456", duration: 3 };
    const recorded = { id: "note-2345678901234567", duration: 3 };
    let transcript: string | null = null;
    let playing = false;
    const state = window as any;
    state.__voiceNoteInvoke = async (command: string, args: any) => {
      switch (command) {
        case "voice_note_start":
          return;
        case "voice_note_stop":
          return args.save ? recorded : null;
        case "voice_note_import":
          if (args.byteLength !== bytes.length) {
            throw Error("Dropped file bytes were not forwarded");
          }
          return imported;
        case "voice_note_playback":
          if (args.action !== "status") {
            playing = args.action === "play";
          }
          return playing;
        case "voice_note_transcript":
          if (args.generate) {
            transcript = "One two three";
          }
          return transcript;
        default:
          throw Error(command);
      }
    };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          state.__voiceCopied = text;
        },
      },
    });
    state.__voiceFixture = bytes;
  }, audioFixture);

  await openSeededVault(page, PAIR, "?autosave=100");
  await clickTree(page, A);
  await expectShown(page, ["a-rect"]);
  const canvas = page.locator(".vault-editor canvas.interactive");
  await canvas.evaluate((target) => {
    const box = target.getBoundingClientRect();
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([(window as any).__voiceFixture], "Лекция.m4a", {
        type: "audio/mp4",
      }),
    );
    target.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        clientX: box.x + 320,
        clientY: box.y + 160,
        dataTransfer: transfer,
      }),
    );
  });
  const imported = page
    .locator(".voice-card")
    .filter({ hasText: "Лекция.m4a" });
  await expect(imported).toContainText("0:03");
  const showTranscript = imported.getByRole("button", {
    name: "Show transcript",
  });
  const hideTranscript = imported.getByRole("button", {
    name: "Hide transcript",
  });
  const panel = imported.getByRole("region", { name: "Audio transcript" });
  await showTranscript.click();
  await expect(panel).toBeVisible();
  await expect(hideTranscript).toHaveAttribute(
    "aria-controls",
    (await panel.getAttribute("id"))!,
  );
  await hideTranscript.click();
  await expect(panel).toBeHidden();

  const record = page.getByTestId("voice-note-record");
  await record.click();
  await expect(record).toHaveAccessibleName("Stop recording");
  await record.click();
  await expect(
    page.locator(".voice-card").filter({ hasText: "Voice note" }),
  ).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(async (path) => {
        const repo = (window as any).__vaultRepo;
        const drawing = await repo.readDrawing(repo.handle, path);
        return JSON.parse(drawing.json).elements.map(
          (element: any) =>
            element.customData?.vaultdrawVoiceNote?.id ?? element.id,
        );
      }, `${A}.excalidraw`),
    )
    .toEqual(["a-rect", "note-1234567890123456", "note-2345678901234567"]);

  await page.getByRole("button", { name: "Present lecture" }).click();
  await expect(record).toBeHidden();
  await imported.getByRole("button", { name: "Play audio" }).click();
  await expect(
    imported.getByRole("button", { name: "Pause audio" }),
  ).toBeVisible();
  await imported.getByRole("button", { name: "Pause audio" }).click();
  await expect(
    imported.getByRole("button", { name: "Play audio" }),
  ).toBeVisible();

  await showTranscript.click();
  const header = imported.locator(".voice-card__header");
  const initialHeader = (await header.boundingBox())!;
  const initialPanel = (await panel.boundingBox())!;
  const gap = (upper: typeof initialHeader, lower: typeof initialPanel) =>
    lower.y - (upper.y + upper.height);
  expect(initialPanel.x).toBeCloseTo(initialHeader.x);
  expect(initialPanel.width).toBeCloseTo(initialHeader.width);
  expect(gap(initialHeader, initialPanel)).toBeLessThan(0);
  await canvas.hover({ position: { x: 80, y: 160 } });
  await page.mouse.wheel(0, 60);
  await expect
    .poll(async () => (await header.boundingBox())?.y)
    .not.toBe(initialHeader.y);
  expect(
    gap((await header.boundingBox())!, (await panel.boundingBox())!),
  ).toBeCloseTo(gap(initialHeader, initialPanel));
  await expect(panel.getByRole("textbox")).toHaveCount(0);
  await panel.getByRole("button", { name: "Transcribe" }).click();
  const text = panel.getByRole("textbox", { name: "Transcript text" });
  await expect(text).toHaveValue("One two three");
  await text.evaluate((input: HTMLTextAreaElement) => {
    input.focus();
    input.setSelectionRange(4, 7);
  });
  await panel.getByRole("button", { name: "Copy text" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).__voiceCopied))
    .toBe("two");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(showTranscript).toBeFocused();
  await expect(record).toBeHidden();
});

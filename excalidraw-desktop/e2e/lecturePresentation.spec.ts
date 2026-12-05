import { expect } from "@playwright/test";

import { test } from "./fixture";
import {
  A,
  B,
  PAIR,
  clickTree,
  drawRectangle,
  expectShown,
  openSeededVault,
  sceneIds,
  tabByName,
  trackErrors,
  viewOf,
} from "./tabsHelpers";

test("lecture presentation keeps tabs navigable and blocks edits until Escape", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await openSeededVault(page, PAIR);
  await clickTree(page, A);
  await expectShown(page, ["a-rect"]);
  await clickTree(page, B, ["Meta"]);
  await expectShown(page, ["b-ellipse"]);

  const header = page.locator("header.vault-header");
  const navigator = page.getByLabel("Vault file navigator");
  const canvas = page.locator(".vault-editor canvas.interactive");
  const editor = page.locator(".vault-editor .excalidraw");
  await page.getByRole("button", { name: "Present lecture" }).click();
  await expect(header).toBeHidden();
  await expect(navigator).toBeHidden();
  await expect(page.getByTestId("main-menu-trigger")).toBeHidden();
  await expect(page.getByTestId("vault-tab-new")).toBeHidden();
  await expect(page.getByTestId("vault-tab-close")).toHaveCount(0);
  await expect(editor).toHaveClass(/excalidraw--non-interactive/);

  const laser = page
    .getByRole("group", { name: "Presentation tools" })
    .getByRole("button", { name: "Laser pointer" });
  await expect(laser).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("k");
  await expect(laser).toHaveAttribute("aria-pressed", "true");
  const strokeStart = await viewOf(page);
  const area = (await canvas.boundingBox({ timeout: 2000 }))!;
  await page.mouse.move(area.x + 200, area.y + 160);
  await page.mouse.down();
  await page.mouse.move(area.x + 300, area.y + 210, { steps: 6 });
  await expect(editor.locator(".SVGLayer path[d^='M']").first()).toBeAttached();
  await page.mouse.up();
  await expectShown(page, ["b-ellipse"]);
  expect(await viewOf(page)).toEqual(strokeStart);
  await laser.click();
  await expect(laser).toHaveAttribute("aria-pressed", "false");
  await laser.click();
  await expect(laser).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("k");
  await expect(laser).toHaveAttribute("aria-pressed", "false");

  // Canvas movement and keyboard zoom work without exposing editing tools.
  const before = await viewOf(page);
  await canvas.hover();
  await page.mouse.wheel(0, 90);
  await expect.poll(() => viewOf(page)).not.toEqual(before);
  await page.keyboard.press("Meta+Equal");
  await expect
    .poll(async () => (await viewOf(page))?.zoom)
    .not.toBe(before?.zoom);

  // Switching boards keeps the lock, including when navigation uses the keyboard.
  await tabByName(page, A).click();
  await expectShown(page, ["a-rect"]);
  await expect(editor).toHaveClass(/excalidraw--non-interactive/);
  await page.keyboard.press("Meta+2");
  await expectShown(page, ["b-ellipse"]);

  await page.keyboard.press("Meta+n");
  await page.keyboard.press("Meta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("r");
  const box = (await canvas.boundingBox({ timeout: 2000 }))!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 60,
    box.y + box.height / 2 + 50,
  );
  await page.mouse.up();
  await expectShown(page, ["b-ellipse"]);
  await expect(page.getByTestId("vault-tab")).toHaveCount(2);

  await page.keyboard.press("Escape");
  await expect(laser).toBeHidden();
  await expect(header).toBeVisible();
  await expect(navigator).toBeVisible();
  await expect(page.getByTestId("main-menu-trigger")).toBeVisible();
  await expect(editor).not.toHaveClass(/excalidraw--non-interactive/);
  await drawRectangle(page);
  await expect.poll(async () => (await sceneIds(page)).length).toBe(2);
  expect(errors).toEqual([]);
});

test("lecture presentation saves new sticky notes and respects locked files", async ({
  page,
}) => {
  await openSeededVault(page, PAIR, "?autosave=100");
  await page.evaluate(
    (path) => (window as any).__vaultRepo.setFileReadOnly(path, true),
    `${B}.excalidraw`,
  );
  await clickTree(page, B);
  await expectShown(page, ["b-ellipse"]);
  await clickTree(page, A, ["Meta"]);
  await expectShown(page, ["a-rect"]);
  await page.getByRole("button", { name: "Present lecture" }).click();

  const tools = page.getByRole("group", { name: "Presentation tools" });
  const sticker = tools.getByRole("button", {
    name: "Sticky note",
    exact: true,
  });
  const laser = tools.getByRole("button", { name: "Laser pointer" });
  const noteText = page.locator(".vault-editor .excalidraw-wysiwyg");
  const canvas = page.locator(".vault-editor canvas.interactive");
  await page.keyboard.press("k");
  await expect(laser).toHaveAttribute("aria-pressed", "true");
  await sticker.click();
  await expect(laser).toHaveAttribute("aria-pressed", "false");
  await canvas.click({ position: { x: 455, y: 280 } });
  await expect(noteText).toBeFocused();
  await noteText.fill("Question to as");
  await page.keyboard.press("End");
  await page.keyboard.press("k");
  await expect(noteText).toHaveValue("Question to ask");
  await expect(laser).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(noteText).toBeHidden();
  await expect(sticker).toBeVisible();
  const savedElements = async () =>
    page.evaluate(async (path) => {
      const repo = (window as any).__vaultRepo;
      const file = await repo.readDrawing(repo.handle, path);
      return JSON.parse(file.json).elements;
    }, `${A}.excalidraw`);
  await expect.poll(async () => (await savedElements()).length).toBe(3);
  const [original, savedSticker, savedText] = await savedElements();
  expect(original).toMatchObject({ id: "a-rect", x: 150, y: 150 });
  expect(savedSticker).toMatchObject({
    type: "stickynote",
    width: 250,
    height: 250,
  });
  expect(savedText).toMatchObject({
    type: "text",
    containerId: savedSticker.id,
    originalText: "Question to ask",
  });

  const box = (await canvas.boundingBox({ timeout: 2000 }))!;
  await sticker.click();
  await page.mouse.move(box.x + 220, box.y + 345);
  await page.mouse.down();
  await page.mouse.move(box.x + 335, box.y + 460, { steps: 5 });
  await page.mouse.up();
  await expect(noteText).toBeFocused();
  await noteText.fill("Follow up");
  await canvas.click({ position: { x: 20, y: 20 } });
  await expect(noteText).toBeHidden();
  await expect.poll(async () => (await savedElements()).length).toBe(5);
  const [, , , dragSticker, dragText] = await savedElements();
  expect(dragSticker.type).toBe("stickynote");
  expect(dragSticker.width).toBeLessThan(savedSticker.width);
  expect(dragText).toMatchObject({
    type: "text",
    containerId: dragSticker.id,
    originalText: "Follow up",
  });

  await tabByName(page, B).click();
  await expectShown(page, ["b-ellipse"]);
  await expect(sticker).toBeDisabled();
  await expect(
    tools.getByRole("button", { name: "Laser pointer" }),
  ).toBeEnabled();
  await tabByName(page, A).click();
  const ids = [
    "a-rect",
    savedSticker.id,
    savedText.id,
    dragSticker.id,
    dragText.id,
  ];
  await expectShown(page, ids);
  await page.keyboard.press("Escape");
  await expect(sticker).toBeHidden();
  await expectShown(page, ids);
});

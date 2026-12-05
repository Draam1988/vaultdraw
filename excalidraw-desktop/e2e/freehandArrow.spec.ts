import { expect } from "@playwright/test";

import { test } from "./fixture";
import {
  A,
  B,
  PAIR,
  clickTree,
  expectShown,
  openSeededVault,
  sceneIds,
} from "./tabsHelpers";

test("a freehand arrow follows the stroke and retains its type on disk", async ({
  page,
}) => {
  await openSeededVault(page, PAIR, "?autosave=100");
  await clickTree(page, A);
  await expectShown(page, ["a-rect"]);

  const arrowTool = page.getByTestId("toolbar-arrow");
  await arrowTool.click();
  const arrowTypes = page.getByRole("button", {
    name: "Arrow type",
    exact: true,
  });
  const freehand = page.getByTestId("freehand-arrow");
  await arrowTypes.click();
  await page.getByTitle("Freehand arrow", { exact: true }).click();
  await expect(freehand).toBeChecked();

  const canvas = page.locator(".vault-editor canvas.interactive");
  const { x, y } = (await canvas.boundingBox())!;
  await page.mouse.move(x + 460, y + 280);
  await page.mouse.down();
  await page.mouse.move(x + 490, y + 180, { steps: 8 });
  await page.mouse.move(x + 615, y + 205, { steps: 8 });
  await page.mouse.move(x + 620, y + 315, { steps: 8 });
  await page.mouse.move(x + 465, y + 280, { steps: 12 });
  await page.mouse.up();

  await expect.poll(async () => (await sceneIds(page)).length).toBe(2);
  const savedArrow = () =>
    page.evaluate(async (path) => {
      const repo = (window as any).__vaultRepo;
      const drawing = await repo.readDrawing(repo.handle, path);
      return JSON.parse(drawing.json).elements.find(
        (element: any) => element.type === "arrow" && !element.isDeleted,
      );
    }, `${A}.excalidraw`);
  await expect.poll(savedArrow).toMatchObject({
    type: "arrow",
    freehand: true,
    elbowed: false,
    endArrowhead: "arrow",
  });
  const arrow = await savedArrow();
  expect(arrow.points.length).toBeGreaterThanOrEqual(5);
  expect(arrow.points[0]).toEqual([0, 0]);
  expect(arrow.points.at(-1)).toEqual([5, 0]);
  expect(arrow.width).toBeGreaterThan(100);
  expect(arrow.height).toBeGreaterThan(80);

  await arrowTool.click();
  await arrowTypes.click();
  await expect(freehand).toBeChecked();
  await arrowTypes.click();
  await canvas.click({ position: { x: 400, y: 340 } });
  await expectShown(page, ["a-rect", arrow.id]);

  await clickTree(page, B);
  await expectShown(page, ["b-ellipse"]);
  await clickTree(page, A);
  await expectShown(page, ["a-rect", arrow.id]);
  const reopened = await page.evaluate((id) => {
    const api = (window as any).__editorApis()[0];
    return api.getSceneElements().find((element: any) => element.id === id);
  }, arrow.id);
  expect(reopened).toMatchObject({ freehand: true, points: arrow.points });
});

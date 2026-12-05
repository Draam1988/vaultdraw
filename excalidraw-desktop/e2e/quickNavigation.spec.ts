import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { expect, test } from "./fixture";
import {
  A,
  B,
  SCENE_B,
  clickTree,
  expectShown,
  sceneJson,
  seedDrawings,
} from "./tabsHelpers";

import type { Page } from "@playwright/test";

const drawing = `${A}.excalidraw`;
const far = { x: 12000, y: 6800 };
const label = (english: string, russian: string) =>
  process.env.VITE_VAULTDRAW_COURSE_LANG === "ru" ? russian : english;

const center = (page: Page, point: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    const api: ExcalidrawImperativeAPI = (window as any).__editorApis()[0];
    api.setViewport({ target: [x, y, x, y], fit: "none", animation: false });
  }, point);

test("places and saves a jump, hides the marker in lectures, then animates to its exact position and zoom", async ({
  page,
}) => {
  const drawings = {
    [drawing]: sceneJson([
      { id: "near", x: 0, y: 0 },
      { id: "far", ...far },
    ]),
    [`${B}.excalidraw`]: SCENE_B,
  };
  await page.goto("/e2e.html?autosave=100");
  const skip = page.getByTestId("setup").getByRole("button", {
    name: label("Skip setup", "Пропустить настройку"),
  });
  const open = page.getByRole("button", {
    name: label("Open vault folder", "Открыть папку с досками"),
  });
  const shell = page.locator(".vault-main");
  await expect(skip.or(open).or(shell).first()).toBeVisible();
  if (await skip.isVisible()) {
    await skip.click();
  }
  if (!(await shell.isVisible())) {
    await open.click();
  }
  await seedDrawings(page, drawings);
  await clickTree(page, A);
  await expectShown(page, ["near", "far"]);
  const tools = page.getByRole("group", {
    name: label("Quick navigation tools", "Инструменты быстрого перехода"),
  });
  const placeButton = tools.getByRole("button", {
    name: label("Add quick jump", "Добавить быстрый переход"),
  });
  const placeMarker = tools.getByRole("button", {
    name: label("Add jump marker", "Добавить маркер перехода"),
  });
  const editProperties = tools.getByRole("button", {
    name: label("Edit jump properties", "Свойства перехода"),
  });
  const canvas = page.locator(".vault-editor canvas.interactive");
  const dialog = page.getByRole("dialog", {
    name: /^(Quick jump|Jump marker|Быстрый переход|Маркер перехода)$/,
  });
  const save = dialog.getByRole("button", { name: label("Save", "Сохранить") });
  const markerName = dialog.getByLabel(label("Marker name", "Имя маркера"));

  await center(page, { x: 0, y: 0 });
  await placeButton.click();
  await expect(placeButton).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(placeButton).toHaveAttribute("aria-pressed", "false");
  await placeButton.click();
  await canvas.click({ position: { x: 360, y: 270 } });
  await dialog.getByLabel(label("Go to marker", "Перейти к маркеру")).fill("2");
  await dialog.getByLabel(label("Zoom (%)", "Масштаб (%)")).fill("175");
  await save.click();
  await expect(dialog).toBeHidden();
  const source = page.locator("span.quick-nav-jump");
  await expect(source).toHaveText("→ 2");

  await center(page, far);
  await placeMarker.click();
  await canvas.click({ position: { x: 430, y: 260 } });
  await markerName.fill("2");
  await save.click();
  const marker = page.locator(".quick-nav-marker");
  await expect(marker).toHaveText("2");

  // The marker is selectable and can be moved like other objects on the board.
  await canvas.click({ position: { x: 520, y: 340 } });
  await expect(editProperties).toBeHidden();
  await canvas.click({ position: { x: 430, y: 260 } });
  await expect(editProperties).toBeVisible();
  await editProperties.click();
  await expect(markerName).toHaveValue("2");
  await dialog.getByRole("button", { name: label("Cancel", "Отмена") }).click();
  const before = (await marker.boundingBox())!;
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width / 2 + 55,
    before.y + before.height / 2,
    { steps: 6 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await marker.boundingBox())!.x)
    .toBeGreaterThan(before.x + 45);

  const savedNavigation = () =>
    page.evaluate(async (path) => {
      const repo = (window as any).__vaultRepo;
      const file = await repo.readDrawing(repo.handle, path);
      return JSON.parse(file.json).elements.flatMap((element: any) => {
        const nav = element.customData?.vaultdrawQuickNavigation;
        return nav && !element.isDeleted ? [nav] : [];
      });
    }, drawing);
  await expect.poll(savedNavigation).toEqual([
    { kind: "button", target: "2", zoom: 1.75 },
    { kind: "marker", name: "2" },
  ]);

  await clickTree(page, B, ["Meta"]);
  await expectShown(page, ["b-ellipse"]);
  await clickTree(page, A);
  await expect
    .poll(async () =>
      canvas.evaluate((el) =>
        el.closest(".vault-editor")?.getAttribute("data-scene-ready"),
      ),
    )
    .toBe("true");
  await center(page, far);
  await expect(marker).toBeVisible();
  await page
    .getByRole("button", { name: label("Present lecture", "Показать лекцию") })
    .click();
  await expect(marker).toHaveCount(0);
  await expect(tools).toBeHidden();
  await center(page, { x: 0, y: 0 });

  await page.evaluate(() => {
    const api: ExcalidrawImperativeAPI = (window as any).__editorApis()[0];
    const zooms: number[] = [];
    api.onScrollChange((_x, _y, zoom) => zooms.push(zoom.value));
    (window as any).__jumpZooms = zooms;
  });
  await page
    .getByRole("button", {
      name: label("Go to marker 2", "Перейти к маркеру 2"),
    })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const api: ExcalidrawImperativeAPI = (window as any).__editorApis()[0];
        const marker = api
          .getSceneElements()
          .find(
            (element) =>
              element.customData?.vaultdrawQuickNavigation?.kind === "marker",
          )!;
        const state = api.getAppState();
        const zoom = state.zoom.value;
        const x = (marker.x + marker.width / 2 + state.scrollX) * zoom;
        const y = (marker.y + marker.height / 2 + state.scrollY) * zoom;
        return {
          zoom,
          centered: Math.hypot(x - state.width / 2, y - state.height / 2) < 0.1,
        };
      }),
    )
    .toEqual({ zoom: 1.75, centered: true });
  expect(
    await page.evaluate(() =>
      (window as any).__jumpZooms.some(
        (zoom: number) => zoom > 1 && zoom < 1.75,
      ),
    ),
  ).toBe(true);
  await expect(marker).toHaveCount(0);
  await expect.poll(savedNavigation).toEqual([
    { kind: "button", target: "2", zoom: 1.75 },
    { kind: "marker", name: "2" },
  ]);
  await page.keyboard.press("Escape");
  await expect(marker).toBeVisible();
});

import { expect } from "@playwright/test";

import { test } from "./fixture";
import { A, PAIR, clickTree, expectShown, seedDrawings } from "./tabsHelpers";

test.skip(
  process.env.VITE_VAULTDRAW_COURSE_LANG !== "ru",
  "Requires the Russian course build",
);

test("Russian course build has Russian onboarding, settings search and drawing tools", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let repo: { reopenVault: () => Promise<null> };
    Object.defineProperty(window, "__vaultRepo", {
      configurable: true,
      get: () => repo,
      set: (value: typeof repo) => {
        repo = value;
        repo.reopenVault = async () => null;
      },
    });
  });
  await page.goto("/e2e.html");
  const setup = page.getByTestId("setup");
  await expect(setup.getByRole("heading")).toHaveText(
    "Ваши доски Excalidraw в папке на компьютере",
  );
  await setup.getByRole("button", { name: /Начать/ }).click();
  await expect(setup.getByRole("heading")).toHaveText(
    "Как будет выглядеть приложение?",
  );
  await setup.getByRole("button", { name: /Далее/ }).click();
  await expect(setup.getByRole("heading")).toHaveText("Основные настройки");
  await setup.getByRole("button", { name: "Пропустить настройку" }).click();
  await seedDrawings(page, PAIR);
  await page.getByRole("button", { name: /Открыть папку с досками/ }).click();
  await clickTree(page, A);
  await expectShown(page, ["a-rect"]);
  const present = page.getByRole("button", { name: "Показать лекцию" });
  await expect(present).toBeVisible();
  await expect(page.getByTestId("toolbar-rectangle")).toHaveAttribute(
    "aria-label",
    "Прямоугольник",
  );
  await present.click();
  const lectureTools = page.getByRole("group", { name: "Инструменты показа" });
  await expect(
    lectureTools.getByRole("button", { name: "Лазерная указка" }),
  ).toBeVisible();
  await expect(
    lectureTools.getByRole("button", { name: "Стикер" }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(lectureTools).toBeHidden();

  await page.keyboard.press("Meta+Comma");
  const settings = page.getByRole("dialog");
  await expect(
    settings.getByRole("heading", { name: "Оформление" }),
  ).toBeVisible();
  await settings.getByRole("tab", { name: "Интерфейс" }).click();
  const row = settings.locator('[data-setting-id="tabs-enabled"]');
  await expect(row).toContainText("Включить вкладки");
  await settings
    .getByRole("searchbox", { name: "Поиск в настройках" })
    .fill("автосохран");
  await expect(
    settings.getByRole("heading", { name: "Результаты поиска" }),
  ).toBeVisible();
  await expect(settings.locator('[data-setting-id="autosave"]')).toContainText(
    "Задержка автосохранения",
  );
});

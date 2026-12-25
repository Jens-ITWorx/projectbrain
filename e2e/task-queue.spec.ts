import { expect, test } from "@playwright/test";

test("create, filter, complete and reload a local task", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/projects/widefrog/tasks");
  await expect(page.getByRole("heading", { name: "Taken", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nieuwe taak", exact: true }).click();
  await page.getByLabel("Titel van de taak").fill("Task queue browser regression");
  await page.getByLabel("Gekoppelde functie").click();
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Taak maken", exact: true }).click();
  await page.getByRole("textbox", { name: "Taken zoeken", exact: true }).fill("Task queue browser regression");
  await expect(page.getByText("Task queue browser regression", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Markeer Task queue browser regression als klaar", exact: true }).check();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Markeer Task queue browser regression als klaar", exact: true })).toBeChecked();
  await expect(page.getByRole("textbox", { name: "Taken zoeken", exact: true })).toHaveValue("Task queue browser regression");
  await page.getByRole("textbox", { name: "Taken zoeken", exact: true }).fill("no-such-task-xyz");
  await expect(page.getByText("Geen overeenkomende taken", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters wissen" }).click();
  await expect(page.getByText("Task queue browser regression", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

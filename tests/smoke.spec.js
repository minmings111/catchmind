import { expect, test } from "@playwright/test";

test("entry screen loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /그림으로 말하고/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "새 방 만들기" })).toBeVisible();
});

import { expect, test, type Page } from "@playwright/test";

const ADMIN_USER = process.env.E2E_ADMIN_USER || "admin";
const ADMIN_PASS = process.env.E2E_ADMIN_PASS || "AdminPass!2026";
const TECH_USER = process.env.E2E_TECH_USER || "tech_alex";
const TECH_PASS = process.env.E2E_TECH_PASS || "TechPass!2026";
const AUDITOR_USER = process.env.E2E_AUDITOR_USER || "auditor_sam";
const AUDITOR_PASS = process.env.E2E_AUDITOR_PASS || "AuditorPass!2026";

async function loginAs(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/email or username/i).fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByText("Warehouse Operations Overview")).toBeVisible();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "User profile menu" }).click();
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
}

test.describe("AegisWMS Full-Stack End-to-End Suite", () => {
  test("Admin login works, can view analytics & create a new technician user", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await loginAs(page, ADMIN_USER, ADMIN_PASS);
    await page.screenshot({ path: "docs/screenshots/dashboard.png", fullPage: true });

    // Admin sees User Management and Analytics in sidebar
    await expect(page.getByRole("link", { name: "User Management" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Analytics" })).toBeVisible();

    // Navigate to Analytics and verify reconstructed chart & ranges
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page.getByText("Reconstructed Occupancy History (Operation-Derived)")).toBeVisible();
    await page.screenshot({ path: "docs/screenshots/analytics.png", fullPage: true });
    await page.getByRole("button", { name: "Last 7 days" }).click();
    await expect(page.getByText(/Daily Closing Occupancy \(7-Day Window\)/i)).toBeVisible();

    // Navigate to User Management and create a user
    await page.getByRole("link", { name: "User Management" }).click();
    const uniqueSuffix = Date.now().toString().slice(-5);
    const newUsername = `e2e_tech_${uniqueSuffix}`;
    await page.getByRole("button", { name: /create user/i }).click();
    await page.getByLabel("Username").fill(newUsername);
    await page.getByLabel("Email").fill(`${newUsername}@warehouse.local`);
    await page.getByLabel("Initial Password").fill("StrongPass!2026");
    await page.getByRole("button", { name: /create account/i }).click();

    await expect(page.getByRole("cell", { name: newUsername, exact: true }).first()).toBeVisible();

    // Verify remaining pages load cleanly without errors
    await page.getByRole("link", { name: "Inventory" }).click();
    await expect(page.getByText("Pallet Inventory Registry")).toBeVisible();

    await page.getByRole("link", { name: "Shuttle Operations" }).click();
    await expect(page.getByText("Shuttle Operations Console")).toBeVisible();

    await page.getByRole("link", { name: "Activity History" }).click();
    await expect(page.getByText("Warehouse Activity History")).toBeVisible();

    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByText("Settings & Session")).toBeVisible();

    expect(consoleErrors).toEqual([]);
    await logout(page);
  });

  test("Technician can load and unload a pallet, sees validation errors, and cannot access User Management", async ({
    page,
  }) => {
    await loginAs(page, TECH_USER, TECH_PASS);

    // Technician should NOT see User Management or Analytics nav links
    await expect(page.getByRole("link", { name: "User Management" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Analytics" })).toHaveCount(0);

    // Direct navigation to /users is blocked
    await page.goto("/users");
    await expect(page.getByText("Access Restricted")).toBeVisible();

    // Open Warehouse Map
    await page.getByRole("link", { name: "Warehouse Map" }).click();
    await expect(page.getByText("5×5 Warehouse Floor Plan")).toBeVisible();
    await page.screenshot({ path: "docs/screenshots/warehouse-map.png", fullPage: true });

    // Select empty cell E2 and verify available
    const cellE2 = page.getByTestId("grid-cell-E2");
    await cellE2.click();
    await expect(cellE2).toContainText("Empty");
    await expect(page.getByTestId("location-inspector")).toContainText("Location Available");

    // Load pallet into E2
    const uniquePalletId = `PLT-E2E-${Date.now().toString().slice(-4)}`;
    await page.getByRole("button", { name: "Load Pallet into E2" }).click();
    await page.getByLabel("Pallet ID").fill(uniquePalletId);
    await page.getByLabel("Product Name").fill("E2E Precision Actuator");
    await page.getByLabel("SKU").fill("SKU-E2E-100");
    await page.getByLabel("Quantity").fill("15");
    await page.getByRole("button", { name: "Confirm Load" }).click();

    // Verify E2 updates to Occupied with the new pallet ID
    await expect(cellE2).toContainText("Occupied");
    await expect(cellE2).toContainText(uniquePalletId);

    // Trigger invalid duplicate active pallet ID into E4 and confirm readable error
    await page.getByTestId("grid-cell-E4").click();
    await page.getByRole("button", { name: "Load Pallet into E4" }).click();
    await page.getByLabel("Pallet ID").fill(uniquePalletId);
    await page.getByLabel("Product Name").fill("Duplicate Test");
    await page.getByLabel("SKU").fill("SKU-DUP");
    await page.getByLabel("Quantity").fill("5");
    await page.getByRole("button", { name: "Confirm Load" }).click();
    await expect(page.getByText(/already stored in the warehouse/i)).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();

    // Now select E2 and unload the pallet
    await cellE2.click();
    await page.getByRole("button", { name: "Unload Pallet from E2" }).click();
    await expect(cellE2).toContainText("Empty");
    await expect(page.getByTestId("location-inspector")).toContainText("Location Available");

    await logout(page);
  });

  test("Auditor can view warehouse & analytics but cannot load or unload pallets", async ({
    page,
  }) => {
    await loginAs(page, AUDITOR_USER, AUDITOR_PASS);

    await page.getByRole("link", { name: "Warehouse Map" }).click();
    await expect(page.getByRole("button", { name: "Load Pallet", exact: true })).toHaveCount(0);

    // Click occupied B1 and verify read-only state
    await page.getByTestId("grid-cell-B1").click();
    await expect(page.getByTestId("location-inspector")).toContainText("Auditor access is read-only");
    await expect(page.getByRole("button", { name: /Unload Pallet from B1/i })).toHaveCount(0);

    // Click empty E2 and verify read-only state
    await page.getByTestId("grid-cell-E2").click();
    await expect(page.getByTestId("location-inspector")).toContainText("Auditor access is read-only");
    await expect(page.getByRole("button", { name: /Load Pallet into E2/i })).toHaveCount(0);

    // Auditor can inspect Analytics
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page.getByText("Historical Occupancy & Audit Analytics")).toBeVisible();

    await logout(page);
  });

  test("Responsive layouts render without horizontal overflow at 375px, 768px, and 1440px", async ({
    page,
  }) => {
    await loginAs(page, ADMIN_USER, ADMIN_PASS);
    const widths = [375, 768, 1440];

    for (const width of widths) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto("/warehouse");
      await expect(page.getByText("5×5 Warehouse Floor Plan")).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 1;
      });
      expect(hasHorizontalOverflow).toBe(false);
    }
  });
});

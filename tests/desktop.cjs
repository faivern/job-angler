const { _electron } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { dbOpen } = require("../desktop/store.cjs");
const { parse } = require("../desktop/sources.cjs");
const os = require("node:os");
async function main() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "scout-ui-"));
  const s = dbOpen(home, false);
  s.write("initialized", true);
  s.write("appearance", "light");
  s.write("settings", { interval: 0, notify: false });
  const b = s.add("https://example.com/jobs", "Example");
  s.ingest(
    b,
    parse(
      b,
      JSON.stringify([
        {
          title: "Junior Developer",
          company: "Expired",
          url: "/old",
          location: "Lund",
          datePosted: new Date(Date.now() - 31 * 86400000).toISOString(),
        },
        {
          title: "Software Engineer",
          company: "Example",
          description:
            "Build with Python. No experience required. Develop reliable software and monitor services for our customers.",
          url: "/1",
          location: "Stockholm",
          remote: true,
        },
        {
          title: "Cybersecurity Analyst",
          description: "Two years of experience preferred.",
          company: "Acme",
          url: "/2",
          location: "Paris",
        },
      ]),
    ),
  );
  const second = s.add("https://second.example.org/jobs", "Talent Board");
  s.ingest(
    second,
    parse(
      second,
      JSON.stringify([
        {
          title: "Software Engineer (Remote)",
          company: "Example AB",
          location: "Stockholm, Sweden",
          description:
            "Build with Python. No experience required. Develop reliable software and monitor services for our customers. Apply today.",
          url: "/engineer",
        },
      ]),
    ),
  );
  s.db.close();
  const exe = process.env.SCOUT_TEST_EXE;
  const app = await _electron.launch({
    executablePath: exe || require("electron"),
    args: exe ? [] : ["."],
    env: { ...process.env, SCOUT_HOME: home },
    timeout: 15000,
  });
  let page;
  try {
    page = await app.firstWindow({ timeout: 10000 });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(10000);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const loc = (q) => page.locator(q).first();
    await loc(".job").waitFor();
    await loc("#launch").waitFor({ state: "detached" });
    // Sample the splash during page startup, even when the local snapshot loads immediately.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const splash = document.getElementById("launch");
        window.startupSample = {
          status: splash?.getAttribute("role"),
          animations: splash
            ?.getAnimations({ subtree: true })
            .map((a) => a.animationName),
        };
      });
    });
    for (const reducedMotion of ["no-preference", "reduce"]) {
      await page.emulateMedia({ reducedMotion });
      await page.reload();
      const sample = await page.evaluate(() => window.startupSample);
      assert.equal(sample.status, "status");
      if (reducedMotion === "reduce") assert.deepEqual(sample.animations, []);
      else assert.ok(sample.animations.includes("launchSwing"));
      await loc("#launch").waitFor({ state: "detached" });
      await loc(".job").waitFor();
    }
    // Let Electron drive the color scheme instead of Playwright's light emulation.
    await page.emulateMedia({
      reducedMotion: "no-preference",
      colorScheme: null,
    });
    const surface = (selector) =>
      loc(selector).evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.getByTitle("Switch to dark mode").click();
    await page.getByTitle("Switch to light mode").waitFor();
    assert.equal(await surface("html"), "rgb(16, 17, 19)");
    const sky = "rgb(115, 202, 255)";
    // Theme changes animate the button background between the two palettes.
    const waitForAccent = (color) =>
      page.waitForFunction(
        (expected) =>
          getComputedStyle(document.querySelector("header .primary"))
            .backgroundColor === expected,
        color,
      );
    await waitForAccent(sky);
    await click("Settings");
    const appearance = (mode) =>
      page
        .locator('.appearance button[aria-pressed="true"]')
        .filter({ hasText: mode })
        .waitFor();
    await appearance("Dark");
    await click("System");
    await appearance("System");
    await click("Light");
    await page.getByTitle("Switch to dark mode").waitFor();
    assert.equal(await surface("html"), "rgb(245, 247, 251)");
    await waitForAccent("rgb(39, 98, 239)");
    await click("Dark");
    await appearance("Dark");
    await page.reload();
    await loc("#launch").waitFor({ state: "detached" });
    await page.getByTitle("Switch to light mode").waitFor();
    await loc(".job").waitFor();
    assert.equal(await surface(".panel"), "rgb(27, 28, 31)");
    assert.equal(await page.title(), "Job Angler · Job workspace");
    assert.equal(await loc(".brand").innerText(), "Job Angler");
    assert.ok(
      await loc(".brand img").evaluate(
        (el) => el.complete && el.naturalWidth === 512,
      ),
    );
    assert.equal(await page.locator(".job").count(), 2);
    assert.deepEqual(
      await page.locator(".job .sourceBadges > span").allTextContents(),
      ["Example", "Talent Board"],
    );
    assert.equal(await page.locator(".detail .sourceBadges button").count(), 2);
    const sweden = page.getByRole("checkbox", { name: "Sweden", exact: true });
    const abroad = page.getByRole("checkbox", { name: "Abroad", exact: true });
    await sweden.check();
    assert.equal(await page.locator(".job").count(), 1);
    assert.match(await loc(".job").innerText(), /Stockholm/);
    await abroad.check();
    assert.equal(await page.locator(".job").count(), 2);
    await sweden.uncheck();
    assert.equal(await page.locator(".job").count(), 1);
    assert.match(await loc(".job").innerText(), /Paris/);
    await loc(".location input").fill("Lund");
    await page.getByText("No matching jobs").waitFor();
    await click("Clear all");
    assert.equal(await abroad.isChecked(), false);
    assert.equal(await page.locator(".job").count(), 2);
    await click("Job map");
    await loc(".geoCity").waitFor();
    assert.equal(await surface(".geoBar"), "rgb(27, 28, 31)");
    assert.equal(await surface('.geoBar button[aria-pressed="true"]'), sky);
    assert.equal(await loc(".geoStats b").innerText(), "1");
    await click("Globe");
    assert.equal(await loc(".geoStats b").innerText(), "2");
    await click("Pins");
    await page.getByLabel("Work mode", { exact: true }).selectOption("Remote");
    assert.equal(await loc(".geoStats b").innerText(), "1");
    await page.getByTitle("Reset filters").click();
    await loc(".geoSearch input").fill("Paris");
    await loc(".geoCity").click();
    await loc(".geoRole").click();
    await loc("dialog .detail").waitFor();
    assert.equal(await surface("dialog"), "rgb(27, 28, 31)");
    assert.match(await loc("dialog .detail h2").innerText(), /Cybersecurity/);
    await click("Close");
    await click("All locations");
    const map = loc(".geoSurface canvas[tabindex]");
    await map.click();
    assert.equal(await loc(".geoTitle h3").innerText(), "Paris");
    await click("All locations");
    await page.getByTitle("Reset view").click();
    const rect = await map.boundingBox();
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 5 });
    await page.mouse.up();
    await page.mouse.move(x, y);
    await page.waitForFunction(
      () =>
        !document.querySelector(".geoCoords").textContent.includes("13.00°E"),
    );
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(
      () => !document.querySelector(".geoCoords").textContent.includes("1.0×"),
    );
    assert.equal(await page.locator(".geoTitle").count(), 0);
    await click("Sweden");
    await page.locator(".geoStats button").click();
    await page.getByText("No matching jobs here.").waitFor();
    await click("Job feed");
    await click("Entry level");
    assert.equal(await page.locator(".job").count(), 1);
    await click("Preferred");
    assert.equal(await page.locator(".job").count(), 1);
    await click("0–3 years");
    await click("Work mode");
    await click("Remote");
    assert.equal(await page.locator(".job").count(), 1);
    await click("Clear all");
    await loc(".setup").click();
    await loc("dialog textarea").fill(
      "Example Person\nSoftware engineer with Python experience",
    );
    await click("Save and continue");
    // Saving each document waits for an IPC round trip. Target the new
    // field so a slow machine cannot write the letter into the résumé.
    await page
      .getByPlaceholder(/Paste your general cover letter/)
      .fill("Dear hiring team");
    await click("Save and continue");
    await click("Finish setup");
    await loc("dialog").waitFor({ state: "detached" });
    await loc(".job .save").click();
    await loc(".job .marked").waitFor();
    await click("Notes");
    await loc(".notes textarea").fill("Follow up Tuesday");
    await click("Save notes");
    await page.getByText("Notes saved", { exact: true }).waitFor();
    await click("Overview");
    await click("Tailor with AI");
    await loc(".draft").fill(
      '{"resume":"Example Person\\nSKILLS\\nPython development","letter":"Hello team"}',
    );
    await click("Load JSON");
    assert.match(await loc(".draft").inputValue(), /Python development/);
    const pdf = path.join(home, "resume.pdf");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath });
      dialog.showOpenDialog = async () => ({ filePaths: [filePath] });
    }, pdf);
    await click("PDF");
    await page.getByText("Document exported", { exact: true }).waitFor();
    assert.ok(fs.statSync(pdf).size > 500);
    await click("Save drafts");
    await loc("dialog").waitFor({ state: "detached" });
    await page.locator(".nav").filter({ hasText: "Applications" }).click();
    await loc(".job").waitFor();
    assert.equal(await page.locator(".job").count(), 1);
    await click("Preparing");
    await click("Applied");
    await click("Notes");
    assert.equal(
      await loc(".notes textarea").inputValue(),
      "Follow up Tuesday",
    );
    await click("Documents");
    await click("Import file");
    await page.waitForFunction(
      () =>
        document
          .querySelector(".doc textarea")
          ?.value.includes("Python development"),
      null,
      { timeout: 7000 },
    );
    await click("AI tools");
    assert.ok(
      JSON.parse(await loc("pre").innerText()).mcpServers["job-angler"],
    );
    // Test the provider contract without sending any data to an external service.
    await loc("select").selectOption("Ollama");
    await click("Save AI settings");
    await page.getByText("AI settings saved").waitFor();
    await app.evaluate(() => {
      globalThis.fetch = async (url, opts) => {
        const prompt = JSON.parse(opts.body).messages[0].content;
        if (
          !url.startsWith("http://127.0.0.1:11434/") ||
          !prompt.includes("Example Person") ||
          !prompt.includes("Dear hiring team") ||
          !prompt.includes("Software Engineer")
        )
          throw Error("Bad request");
        const content = JSON.stringify({
          resume: "Sample tailored profile",
          letter: "Example draft",
        });
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content } }] }),
        };
      };
    });
    await page.locator(".nav").filter({ hasText: "Applications" }).click();
    await click("View AI drafts");
    await click("Generate drafts");
    await click("Replace both drafts");
    await page.waitForFunction(
      () =>
        document.querySelector(".draft")?.value === "Sample tailored profile",
    );
    await click("Save drafts");
    await loc("dialog").waitFor({ state: "detached" });
    await click("Settings");
    const years = page.getByLabel("Maximum years");
    await years.selectOption("1");
    await click("Save preferences");
    await page.getByText("Preferences saved", { exact: true }).waitFor();
    await page.locator(".nav").filter({ hasText: "Job feed" }).click();
    await loc(".job").waitFor();
    assert.equal(await page.locator(".job").count(), 1);
    await click("Settings");
    await years.selectOption("3");
    await loc(".check input").check();
    await click("Save preferences");
    await page.locator(".nav").filter({ hasText: "Sources" }).click();
    const search = page.getByLabel("Search sources");
    await search.fill("Unrelated");
    await page.getByText("No sources match these filters.").waitFor();
    await search.fill("exam");
    await page.getByLabel("Filter sources").selectOption("watch");
    await page.getByText("No sources match these filters.").waitFor();
    await page.getByLabel("Filter sources").selectOption("direct");
    await loc(".sourceCount").click();
    await loc(".sourceView").waitFor();
    await click("Show all roles");
    await click("Only show matches");
    await click("← Sources");
    await page.getByTitle("Pause source").first().click();
    await page.getByTitle("Enable source").waitFor();
    await click("Add source");
    await loc("dialog input").fill("https://127.0.0.1/");
    await loc("dialog .primary").click();
    await page.getByText("Use a public HTTPS page.").waitFor();
    await click("Can’t import a board? Save a single job");
    await loc("dialog input").fill("https://example.com/hidden");
    await page.locator("dialog input").nth(1).fill("QA Engineer");
    await page.locator("dialog input").nth(2).fill("New Company");
    await click("Save job");
    await page
      .locator(".detail h2")
      .filter({ hasText: "QA Engineer" })
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Desktop checks passed for startup, reduced motion, appearance, map navigation, globe rotation, zoom, marker selection, filters, onboarding, tracking, notes, JSON, PDF export/import, MCP config, settings and source controls.",
    );
  } catch (e) {
    if (page)
      console.error((await page.locator("body").innerText()).slice(-900));
    throw e;
  } finally {
    await app.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});

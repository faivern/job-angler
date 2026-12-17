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
  const launch = () =>
    _electron.launch({
      executablePath: exe || require("electron"),
      args: exe ? [] : ["."],
      env: { ...process.env, SCOUT_HOME: home },
      timeout: 15000,
    });
  let app = await launch();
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
    const badge = loc(".fetchBadge");
    assert.equal(await badge.innerText(), "Manual only");
    const setIntervalMinutes = async (value) => {
      await click("Settings");
      await page.getByLabel("Check for new jobs").selectOption(String(value));
      await click("Save preferences");
      await page.waitForFunction(
        async (expected) =>
          (await window.jobAngler.run("snapshot")).prefs.interval === expected,
        value,
      );
      await click("Job feed");
    };
    await setIntervalMinutes(10);
    await page.getByRole("timer").waitFor();
    const countdown = await badge.innerText();
    assert.match(countdown, /^Next fetch in (09:\d\d|10:00)$/);
    await page.waitForFunction(
      (previous) =>
        document.querySelector(".fetchBadge").innerText !== previous,
      countdown,
    );
    assert.match(await badge.getAttribute("title"), /Every 10 minutes/);
    if (process.env.SCOUT_PREVIEW)
      await loc("header > div").screenshot({
        path: process.env.SCOUT_PREVIEW + "-timer.png",
      });
    await setIntervalMinutes(5);
    assert.match(await badge.innerText(), /^Next fetch in (04:\d\d|05:00)$/);
    await setIntervalMinutes(0);
    assert.equal(await badge.innerText(), "Manual only");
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
    // Keep these checks isolated from the user's OS clipboard.
    await app.evaluate(({ clipboard, BrowserWindow }) => {
      clipboard.writeText = (text) => {
        globalThis.testClipboard = text;
      };
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      contents.cut = () => {
        globalThis.testEdit = "cut";
      };
      contents.paste = () => {
        globalThis.testEdit = "paste";
      };
    });
    const toolbar = loc(".selectionMenu");
    const copy = toolbar.getByRole("button", { name: /^Copy/ });
    const highlight = async (target, multiline = false) => {
      const bounds = await target.boundingBox();
      const start = multiline ? 0.25 : 0.5;
      await page.mouse.move(bounds.x + 1, bounds.y + bounds.height * start);
      await page.mouse.down();
      await page.mouse.move(
        bounds.x + 70,
        bounds.y + bounds.height * (1 - start),
        {
          steps: 8,
        },
      );
      await page.mouse.up();
      await toolbar.waitFor();
    };
    const heading = loc(".detail h2");
    await heading.evaluate((el) => (el.style.width = "min-content"));
    await highlight(heading, true);
    assert.ok(
      await toolbar.evaluate((el) => {
        const range = getSelection().getRangeAt(0);
        const text = range.getBoundingClientRect();
        const menu = el.getBoundingClientRect();
        return (
          range.getClientRects().length > 1 &&
          (menu.bottom <= text.top || menu.top >= text.bottom)
        );
      }),
      "Clipboard menu clears both lines of a wrapped selection",
    );
    const highlighted = await page.evaluate(() => getSelection().toString());
    assert.ok(highlighted.trim().length > 0);
    assert.equal(await toolbar.locator("button").count(), 1);
    await copy.click();
    await page.getByText("Copied to clipboard", { exact: true }).waitFor();
    assert.equal(
      await app.evaluate(() => globalThis.testClipboard),
      highlighted,
    );
    await toolbar.waitFor({ state: "detached" });
    await heading.evaluate((el) => el.style.removeProperty("width"));
    await loc(".description p").dblclick({ position: { x: 12, y: 10 } });
    await copy.waitFor();
    await page.keyboard.press("Escape");
    await toolbar.waitFor({ state: "detached" });
    const location = loc(".location input");
    await location.click({ button: "right" });
    await toolbar.getByText("Paste", { exact: true }).click();
    assert.equal(await app.evaluate(() => globalThis.testEdit), "paste");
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
    const land = () =>
      loc(".geoSurface canvas").evaluate(
        (canvas) => canvas.getContext("2d").getImageData(8, 8, 1, 1).data[0],
      );
    assert.ok((await land()) < 100);
    await page.getByTitle("Switch to light mode").click();
    await page.getByTitle("Switch to dark mode").waitFor();
    await waitForAccent("rgb(39, 98, 239)");
    assert.equal(await surface(".geoBar"), "rgb(255, 255, 255)");
    assert.ok((await land()) > 140);
    if (process.env.SCOUT_PREVIEW)
      await loc(".toast").waitFor({ state: "hidden" });
    if (process.env.SCOUT_PREVIEW)
      await page.screenshot({
        path: process.env.SCOUT_PREVIEW + "-sweden.png",
      });
    await click("Globe");
    assert.equal(await loc(".geoStats b").innerText(), "2");
    assert.ok((await land()) > 140);
    await page.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector('.geoBar button[aria-pressed="true"]'),
        ).backgroundColor === "rgb(39, 98, 239)",
    );
    if (process.env.SCOUT_PREVIEW)
      await page.screenshot({ path: process.env.SCOUT_PREVIEW + "-globe.png" });
    await page.getByTitle("Switch to dark mode").click();
    await waitForAccent(sky);
    assert.ok((await land()) < 100);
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
    await highlight(loc("dialog .detail h2"));
    await loc("dialog .selectionMenu").waitFor();
    await copy.click();
    await toolbar.waitFor({ state: "detached" });
    await highlight(loc("dialog .detail h2"));
    await page.keyboard.press("Escape");
    await toolbar.waitFor({ state: "detached" });
    assert.ok(await loc("dialog .detail").isVisible());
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
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await toolbar.getByText("Cut", { exact: true }).click();
    assert.equal(await app.evaluate(() => globalThis.testEdit), "cut");
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowRight");
    await toolbar.getByText("Select all", { exact: true }).click();
    await copy.click();
    await page.getByText("Copied to clipboard", { exact: true }).waitFor();
    assert.equal(
      await app.evaluate(() => globalThis.testClipboard),
      "Follow up Tuesday",
    );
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
    // A prepared cross-post stays in the feed until it is submitted.
    await loc(".status").filter({ hasText: "Preparing" }).waitFor();
    assert.equal(await page.locator(".job").count(), 2);
    await click("Preparing");
    await click("Applied");
    await loc(".detail h2")
      .filter({ hasText: "Cybersecurity Analyst" })
      .waitFor();
    assert.equal(await page.locator(".job").count(), 1);
    assert.equal(await loc(".feedAreas .check span").innerText(), "0");
    assert.equal(
      await page.locator(".nav").filter({ hasText: "Saved jobs" }).count(),
      0,
    );
    await page.reload();
    await loc("#launch").waitFor({ state: "detached" });
    await loc(".job").waitFor();
    assert.equal(await page.locator(".job").count(), 1);
    assert.match(await loc(".job").innerText(), /Cybersecurity/);
    await page.locator(".nav").filter({ hasText: "Applications" }).click();
    await loc(".job").waitFor();
    assert.equal(await page.locator(".job").count(), 1);
    assert.match(await loc(".status").innerText(), /Applied/);
    assert.equal(await page.locator(".job .sourceBadges > span").count(), 2);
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
    await loc('input[type="password"]').fill("dummy");
    await page.keyboard.press("Control+a");
    assert.equal(await toolbar.count(), 0);
    await loc('input[type="password"]').fill("");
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
    await click("Applied");
    await click("Not applied");
    await loc(".status").filter({ hasText: "Not applied" }).waitFor();
    await click("Filters");
    await page.getByLabel("Bookmarks only").check();
    await click("Apply filters");
    await loc(".job .marked").waitFor();
    await loc(".detail").filter({ hasText: "View AI drafts" }).waitFor();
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
    await page.getByLabel("Desktop alerts for new matches").check();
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
    // Hold a real source request open while checking the modal and cancellation.
    // All network responses in this section come from the isolated test profile.
    await app.evaluate(() => {
      const https = process.getBuiltinModule("node:https");
      globalThis.boardRequests = 0;
      const { Readable } = process.getBuiltinModule("node:stream");
      globalThis.restoreGet = https.get;
      https.get = (url, opts, respond) => {
        globalThis.boardRequests++;
        const stream = Readable.from([
          Buffer.from(
            JSON.stringify([
              {
                title: "Junior Python Developer",
                company: "Example",
                url: "/new-job",
              },
            ]),
          ),
        ]);
        stream.statusCode = 200;
        if (url.includes("second.example.org")) {
          globalThis.releaseBoard = (status) => {
            stream.statusCode = status;
            respond(stream);
          };
          opts.signal.addEventListener(
            "abort",
            () => stream.destroy(Error("Stopped")),
            { once: true },
          );
        } else respond(stream);
        return stream;
      };
    });
    const refresh = loc("dialog.refreshScreen");
    const halfway = loc(".refreshTrack[aria-valuenow='50']");
    await page.getByTitle("Switch to light mode").click();
    await page.getByTitle("Switch to dark mode").waitFor();
    await click("Job feed");
    await click("Refresh");
    await page.getByText(/Check 2 enabled sources/).waitFor();
    await click("Cancel");
    await click("Refresh");
    await page.keyboard.press("Escape");
    await loc("dialog").waitFor({ state: "detached" });
    assert.equal(await app.evaluate(() => globalThis.boardRequests), 0);
    await click("Refresh");
    await click("Refresh now");
    await halfway.waitFor();
    assert.equal(await badge.innerText(), "Fetching…");
    assert.equal(await loc(".refreshStats dd").textContent(), "1 / 2");
    assert.equal(
      await page.locator(".refreshStats dd").nth(1).textContent(),
      "1",
    );
    assert.ok(await refresh.evaluate((el) => el.matches(":modal")));
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.mouse.click(74, 250);
    await halfway.waitFor();
    assert.equal(await loc("header h1").textContent(), "Job feed");
    await page.getByText("00:01", { exact: true }).waitFor();
    assert.ok(
      await refresh.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.animationName === "boatFloat"),
      ),
    );
    if (process.env.SCOUT_PREVIEW)
      await page.screenshot({ path: process.env.SCOUT_PREVIEW + "-light.png" });
    await click("Stop refresh");
    await page.getByText("Refresh stopped", { exact: true }).waitFor();
    assert.equal(
      await page.locator(".refreshStats dd").last().textContent(),
      "1",
    );
    await click("Done");
    await refresh.waitFor({ state: "detached" });
    assert.equal(await badge.innerText(), "Manual only");
    await page.locator(".nav").filter({ hasText: "Sources" }).click();
    await page.getByTitle("Switch to dark mode").click();
    await page.getByTitle("Switch to light mode").waitFor();
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: null });
    await click("Refresh");
    await click("Refresh now");
    await halfway.waitFor();
    assert.equal(
      await refresh.evaluate(
        (el) => el.getAnimations({ subtree: true }).length,
      ),
      0,
    );
    if (process.env.SCOUT_PREVIEW)
      await page.screenshot({ path: process.env.SCOUT_PREVIEW + "-dark.png" });
    await app.evaluate(() => globalThis.releaseBoard(503));
    await page.getByText(/1 check failed/).waitFor();
    assert.equal(await loc(".refreshPercent").textContent(), "100%");
    await click("Done");
    await page.getByTitle("Refresh source", { exact: true }).first().click();
    await page.getByText("Refresh this source?").waitFor();
    await click("Refresh now");
    await page.getByText("Feed updated", { exact: true }).waitFor();
    assert.equal(await loc(".refreshStats dd").textContent(), "1 / 1");
    await refresh.waitFor({ state: "detached" });
    await app.evaluate(() => {
      process.getBuiltinModule("node:https").get = globalThis.restoreGet;
    });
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
    assert.equal(await loc("header h1").innerText(), "Applications");
    await click("Settings");
    await page.getByLabel("Preferred locations").fill("Umeå, Lund, Göteborg");
    await page
      .getByLabel("Include job title keywords")
      .fill("nyexaminerad, IT-samordnare");
    await page.getByLabel("Exclude job title keywords").fill("chef, senior");
    await page.getByLabel("IT support", { exact: true }).uncheck();
    await page.getByText("Saved locally", { exact: true }).waitFor();
    if (process.env.SCOUT_PREVIEW)
      await loc(".toast").waitFor({ state: "hidden" });
    if (process.env.SCOUT_PREVIEW)
      await page.screenshot({
        path: process.env.SCOUT_PREVIEW + "-settings.png",
      });
    await app.close();
    app = await launch();
    page = await app.firstWindow({ timeout: 10000 });
    page.setDefaultTimeout(10000);
    await loc("header h1").waitFor();
    await click("Settings");
    assert.equal(
      await page.getByLabel("Preferred locations").inputValue(),
      "Umeå, Lund, Göteborg",
    );
    assert.equal(
      await page.getByLabel("Include job title keywords").inputValue(),
      "nyexaminerad, IT-samordnare",
    );
    assert.equal(
      await page.getByLabel("Exclude job title keywords").inputValue(),
      "chef, senior",
    );
    assert.equal(
      await page.getByLabel("IT support", { exact: true }).isChecked(),
      false,
    );
    // Test a Dot round trip in the temporary workspace, without sharing data.
    const reviewStore = dbOpen(home, false);
    try {
      reviewStore.toggle(b.id, true);
      reviewStore.ingest(
        b,
        parse(
          b,
          JSON.stringify([
            {
              title: "Software Developer",
              company: "Example",
              location: "Lund",
              url: "/review",
              description: "This could be your first job after graduation.",
            },
            {
              title: "Software Developer",
              company: "Example",
              location: "Paris",
              url: "/other",
              description: "Work with distributed systems.",
            },
          ]),
        ),
      );
    } finally {
      reviewStore.db.close();
    }
    await page.reload();
    await loc("#launch").waitFor({ state: "detached" });
    const jsonFile = path.join(home, "review.json");
    await app.evaluate(({ clipboard, dialog }, filePath) => {
      clipboard.writeText = (text) => {
        globalThis.testClipboard = text;
      };
      dialog.showSaveDialog = async () => ({ filePath });
    }, jsonFile);
    await click("Experience unknown");
    await click("Screened out");
    await page.getByText("No experience cues or description").waitFor();
    assert.match(await loc(".job").innerText(), /Paris/);
    await click("Back to unknown");
    await page.getByRole("checkbox", { name: "Sweden", exact: true }).check();
    await click("Review with Dot");
    if (process.env.SCOUT_REVIEW_PREVIEW)
      await page
        .locator("dialog[open]")
        .screenshot({ path: process.env.SCOUT_REVIEW_PREVIEW + "-review.png" });
    await click("Copy batch");
    await page.getByText(/Copied 1 job with instructions/).waitFor();
    const batch = JSON.parse(
      await app.evaluate(() => globalThis.testClipboard),
    );
    assert.equal(batch.jobs.length, 1);
    const job = batch.jobs[0];
    assert.match(job.description, /graduation/);
    await click("Save JSON");
    await page.getByText(/Saved 1 job/).waitFor();
    assert.deepEqual(JSON.parse(fs.readFileSync(jsonFile, "utf8")), batch);
    await page.locator(".reviewFlow summary").click();
    await click("Copy review config");
    await page.getByText(/configuration copied/).waitFor();
    assert.equal(
      JSON.parse(await app.evaluate(() => globalThis.testClipboard)).mcpServers[
        "job-angler-review"
      ].env.SCOUT_REVIEW_ONLY,
      "1",
    );
    await page
      .getByLabel("Dot reply")
      .fill(
        JSON.stringify([
          { key: job.key, kind: "entry", years: 0, evidence: job.description },
        ]),
      );
    await click("Preview results");
    await page.locator(".reviewList article").waitFor();
    const choice = page.locator(".reviewList input");
    await choice.uncheck();
    assert.ok(
      await page.getByRole("button", { name: "Save 0 reviews" }).isDisabled(),
    );
    await choice.check();
    if (process.env.SCOUT_REVIEW_PREVIEW)
      await page.locator("dialog[open]").screenshot({
        path: process.env.SCOUT_REVIEW_PREVIEW + "-preview.png",
      });
    await click("Save 1 review");
    await page
      .getByText(/1 saved · 1 match/)
      .first()
      .waitFor();
    await page.keyboard.press("Escape");
    await click("Reviewed");
    await click("Reviewed · Reset");
    await click("Back to unknown");
    await page.getByText("1 ready for review").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Desktop checks passed for refresh progress, interruption, partial failure, startup, reduced motion, appearance, clipboard actions, map navigation, globe rotation, zoom, marker selection, filters, onboarding, tracking, notes, JSON, PDF export/import, MCP config, settings and source controls.",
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

const {
  app,
  BrowserWindow,
  nativeTheme,
  nativeImage,
  ipcMain,
  Notification,
  dialog,
  clipboard,
  shell,
  safeStorage,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { dbOpen, folder, defaults, nextFetchAt } = require("./store.cjs");
const { safeUrl } = require("./sources.cjs");
const { restorePreferences, savePreferences } = require("./preferences.cjs");
if (process.env.SCOUT_HOME) {
  const profile = path.resolve(folder, "desktop-profile");
  require("node:fs").mkdirSync(profile, { recursive: true });
  app.setPath("userData", profile);
} else {
  // Retain the original Chromium profile and single-instance lock after renaming.
  app.setPath("userData", path.join(app.getPath("appData"), "Scout"));
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win, store, version, manual, reviews;
  const active = new Map();
  const currentProgress = () => active.values().next().value ?? null;
  const icon = path.join(__dirname, "../public/job-angler.ico");
  const appearances = ["light", "dark", "system"];
  const companyLogo = require("./company-logos.cjs").createLogoCache(folder, nativeImage);
  const windowColor = () =>
    nativeTheme.shouldUseDarkColors ? "#111214" : "#f5f8ff";
  app.setAppUserModelId("dev.jobangler.desktop");
  function show() {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  }
  app.on("second-instance", show);
  app.on("window-all-closed", () => app.quit());
  function event(data) {
    if (win && !win.isDestroyed()) win.webContents.send("update", data);
  }
  async function sync(id, due = false, publicOnly = false, foreground = false) {
    if (foreground && active.size) throw Error("A refresh is already running.");
    const controller = new AbortController();
    if (foreground) manual = controller;
    let timer;
    function sendProgress() {
      clearTimeout(timer);
      timer = null;
      const progress = active.get(controller);
      if (!progress || progress !== currentProgress()) return;
      event({ progress });
      if (foreground && !win.isDestroyed())
        win.setProgressBar(
          progress.checked ? progress.checked / progress.total : 2,
        );
    }
    function onProgress(progress) {
      const previous = active.get(controller);
      active.set(controller, progress);
      if (currentProgress() !== progress) return;
      if (progress.phase !== previous?.phase) sendProgress();
      else timer ??= setTimeout(sendProgress, 100);
    }
    active.set(controller, null);
    event({ busy: true });
    try {
      const r = await store.sync(id, due, require("./render.cjs"), publicOnly, {
        signal: controller.signal,
        onProgress,
      });
      if (
        r.alerts.length &&
        store.settings().notify &&
        Notification.isSupported()
      ) {
        const j = r.alerts[0];
        const n = new Notification({
          title:
            r.alerts.length === 1
              ? "Job Angler · New match"
              : "Job Angler · " + r.alerts.length + " new matches",
          body: j.title + " · " + j.company,
          icon,
        });
        n.on("click", () => {
          show();
          event({ select: j.id });
        });
        n.show();
      }
      return r;
    } finally {
      clearTimeout(timer);
      active.delete(controller);
      reviews.schedule();
      if (foreground) {
        manual = null;
        if (!win.isDestroyed()) win.setProgressBar(-1);
      }
      // The manual caller awaits its own snapshot before releasing the workspace.
      event({ busy: active.size > 0, refresh: !foreground });
      if (!foreground || active.size) event({ progress: currentProgress() });
    }
  }
  async function generate(id) {
    const prompt = store.prompt(id);
    const p = store.settings(),
      local = p.provider === "Ollama";
    const headers = { "Content-Type": "application/json" };
    if (!local) {
      const secret = store.read("key");
      if (!secret)
        throw Error(
          "Connect OpenAI in AI tools, or copy the prompt to your assistant.",
        );
      headers.Authorization =
        "Bearer " + safeStorage.decryptString(Buffer.from(secret, "base64"));
    }
    let r;
    try {
      r = await fetch(
        local
          ? "http://127.0.0.1:11434/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(180000),
          body: JSON.stringify({
            model: local ? p.localModel : p.model,
            messages: [{ role: "user", content: prompt }],
            response_format: { type: "json_object" },
          }),
        },
      );
    } catch {
      throw Error(
        local
          ? "Could not reach Ollama on port 11434. Check that the service and model are available."
          : "Could not reach OpenAI. Check your connection and try again.",
      );
    }
    if (!r.ok)
      throw Error(
        "Provider returned HTTP " +
          r.status +
          ". Check your model, access and usage limits.",
      );
    const response = await r.json();
    try {
      const parsed = JSON.parse(response.choices[0].message.content);
      if (
        !["resume", "letter"].every(
          (k) => typeof parsed[k] === "string" && parsed[k].trim(),
        )
      )
        throw Error();
      return { resume: parsed.resume, letter: parsed.letter };
    } catch {
      throw Error(
        "The model did not return both documents as text. Try another model.",
      );
    }
  }
  async function importFile() {
    const { filePaths } = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [
        { name: "Documents", extensions: ["pdf", "docx", "md", "txt"] },
      ],
    });
    if (!filePaths.length) return;
    const file = filePaths[0];
    if ((await fs.stat(file)).size > 12e6)
      throw Error("Please use a file smaller than 12 MB.");
    const buffer = await fs.readFile(file);
    if (/\.pdf$/i.test(file)) return { pdf: Uint8Array.from(buffer) };
    const text = /\.docx$/i.test(file)
      ? (await require("mammoth").extractRawText({ buffer })).value
      : buffer.toString("utf8");
    return { text };
  }
  async function exportFile({ name, text, format }) {
    if (!text.trim()) throw Error("The document is empty.");
    const ext = ["pdf", "json"].includes(format) ? format : "txt";
    const { filePath } = await dialog.showSaveDialog(win, {
      defaultPath: name.replace(/[^\p{L}\d -]/gu, "") + "." + ext,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!filePath) return false;
    let data = text;
    if (ext === "pdf") {
      const view = new BrowserWindow({
        show: false,
        webPreferences: { sandbox: true, javascript: false },
      });
      try {
        const body = text
          .split("\n")
          .map((l, i) => {
            const safe = l
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;");
            return !i && l.length < 75
              ? "<h1>" + safe + "</h1>"
              : l && l.length < 55 && l === l.toUpperCase()
                ? "<h2>" + safe + "</h2>"
                : safe + "<br>";
          })
          .join("");
        await view.loadURL(
          "data:text/html;charset=utf-8," +
            encodeURIComponent(
              '<meta charset="utf-8"><style>body{font:11pt/1.48 Arial;color:#15223a;overflow-wrap:anywhere}h1{font-size:20pt;color:#1c3964}h2{font-size:12pt;break-after:avoid}</style>' +
                body,
            ),
        );
        data = await view.webContents.printToPDF({
          pageSize: "A4",
          margins: { top: 0.65, left: 0.75, right: 0.75, bottom: 0.65 },
        });
      } finally {
        view.destroy();
      }
    }
    await fs.writeFile(filePath, data);
    return true;
  }
  async function action(_e, op, a = {}) {
    switch (op) {
      case "companyLogo":
        return typeof a.company === "string" ? companyLogo(a.company) : null;
      case "snapshot":
        if (!reviews.status().running) reviews.schedule();
        return {
          ...store.snapshot(),
          reviewStatus: reviews.status(),
          appearance: nativeTheme.themeSource,
          busy: active.size > 0,
          progress: currentProgress(),
          folder,
          config: JSON.stringify(
            {
              mcpServers: {
                "job-angler": {
                  command: "node",
                  args: [
                    app.isPackaged
                      ? path.join(process.resourcesPath, "job-angler-mcp.cjs")
                      : path.join(__dirname, "mcp.cjs"),
                  ],
                  env: { SCOUT_HOME: folder },
                },
              },
            },
            null,
            2,
          ),
        };
      case "appearance":
        if (!appearances.includes(a.mode)) throw Error("Unknown appearance.");
        store.write("appearance", a.mode);
        nativeTheme.themeSource = a.mode;
        return nativeTheme.themeSource;
      case "get":
        return store.job(a.id);
      case "autoReview":
        return reviews.enable(a.enabled);
      case "experienceBatch":
        return store.batch(a);
      case "previewExperience":
        return store.review(a.results);
      case "applyExperience":
        return store.review(a.results, true);
      case "resetExperience":
        return store.resetReview(a.key);
      case "update":
        return store.update(a.id, a.patch);
      case "docs":
        store.write("masters", {
          resume: String(a.resume).slice(0, 80000),
          letter: String(a.letter).slice(0, 80000),
        });
        break;
      case "prefs": {
        const p = store.settings();
        for (const field of Object.keys(defaults))
          if (typeof a[field] === typeof defaults[field]) p[field] = a[field];
        if (![0, 2, 5, 10, 15, 30, 60].includes(p.interval))
          throw Error("Invalid interval");
        if (a.apiKey?.trim()) {
          if (!safeStorage.isEncryptionAvailable())
            throw Error("Secure key storage unavailable.");
          store.write(
            "key",
            safeStorage.encryptString(a.apiKey.trim()).toString("base64"),
          );
        } else if (a.forget) store.write("key", null);
        savePreferences(folder, store, p);
        break;
      }
      case "savePosting":
        return store.savePosting(a);
      case "publicSector": {
        const added = store.addPublic();
        if (added) sync(null, false, true).catch(console.error);
        return added;
      }
      case "add": {
        const b = store.add(a.url, a.name, a.watch ? [] : undefined);
        sync(b.id).catch(console.error);
        return b;
      }
      case "remove":
        store.remove(a.id);
        break;
      case "toggle":
        store.toggle(a.id, a.on);
        if (a.on) sync(a.id).catch(console.error);
        break;
      case "sync":
        return sync(a.id, false, false, true);
      case "stopSync":
        manual?.abort();
        break;
      case "importLinks":
        return store.importLinks(a.id, clipboard.readHTML().slice(0, 5000000));
      case "seen":
        store.seen();
        break;
      case "generate":
        return generate(a.id);
      case "prompt":
        clipboard.writeText(store.prompt(a.id));
        break;
      case "copy":
        clipboard.writeText(String(a.text));
        break;
      case "cut":
        win.webContents.cut();
        break;
      case "paste":
        win.webContents.paste();
        break;
      case "open":
        await shell.openExternal(safeUrl(a.url));
        break;
      case "import":
        return importFile();
      case "export":
        return exportFile(a);
      case "min":
        win.minimize();
        break;
      case "max":
        win.isMaximized() ? win.unmaximize() : win.maximize();
        break;
      case "close":
        win.close();
        break;
      default:
        throw Error("Unknown command");
    }
  }
  app.whenReady().then(() => {
    store = dbOpen();
    reviews = require("./auto-review.cjs").autoReview({
      store,
      folder,
      event,
      refreshing: () => active.size > 0,
    });
    app.once("before-quit", () => reviews.close());
    try {
      restorePreferences(folder, store);
    } catch (error) {
      console.error(
        "Could not restore search preferences. Using the database copy.",
        error,
      );
    }
    const appearance = store.read("appearance", "system");
    nativeTheme.themeSource = appearances.includes(appearance)
      ? appearance
      : "system";
    version = store.version();
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1480,
      height: 960,
      minWidth: 1060,
      minHeight: 690,
      show: false,
      frame: false,
      icon,
      backgroundColor: windowColor(),
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    nativeTheme.on("updated", () => {
      if (!win.isDestroyed()) win.setBackgroundColor(windowColor());
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.on("closed", () => app.quit());
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.session.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    ipcMain.handle("jobAngler", async (...args) => {
      try {
        if (
          args[0].sender !== win.webContents ||
          args[0].senderFrame !== win.webContents.mainFrame
        )
          throw Error("Unknown source.");
        return { data: await action(...args) };
      } catch (e) {
        return { error: e.message };
      }
    });
    win.once("ready-to-show", () => win.show());
    win.loadFile(path.join(__dirname, "../dist/index.html"));
    const check = () => {
      if (store.sweep() || version !== store.version()) {
        version = store.version();
        event({ refresh: true });
      }
      const p = store.settings();
      if (active.size || !p.interval) return;
      const next = nextFetchAt(store.boards(), p);
      if (next !== null && next <= Date.now())
        sync(null, true).catch(console.error);
    };
    check();
    setInterval(check, 5000);
  });
}

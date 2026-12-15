// These two public boards render listings on the client. Never render arbitrary
// user URLs, expose preload APIs, keep cookies or allow navigation to other sites.
const { BrowserWindow, session } = require("electron");
const { randomUUID } = require("node:crypto");
const allow = {
  Avielu: [
    "https://avielu.com/jobs",
    "pvrgcdoyacdrrgjxdmer.supabase.co",
    "/rest/v1/jobs",
    'a[href^="/jobs/"]',
  ],
  "Infuse Talent": [
    "https://www.infusetalent.se/lediga-jobb",
    "c--3ef53ab3-8dfd-4458-99e4-ebf8d00c461c-prod.lovable.cloud",
    "/functions/v1/ponty-jobs",
    'a[href^="/lediga-jobb/"]',
  ],
};
async function render(plan, signal) {
  signal?.throwIfAborted();
  const [root, host, path, listing] = allow[plan.type] || [];
  const url = plan.url;
  const detail =
    plan.type === "Infuse Talent" &&
    url.startsWith(root + "/") &&
    /^[a-z0-9%-]+$/i.test(url.slice(root.length + 1));
  const selector = detail ? ".prose p" : listing;
  if (!root || (root !== url && !detail))
    throw Error("Unsupported rendering origin.");
  const ses = session.fromPartition("public-" + randomUUID(), { cache: false });
  const origin = new URL(url).origin;
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on("will-download", (e) => e.preventDefault());
  ses.webRequest.onBeforeRequest((d, cb) => {
    const u = new URL(d.url);
    const local =
      u.origin === origin &&
      ((d.url === url && d.resourceType === "mainFrame") ||
        (["script", "stylesheet"].includes(d.resourceType) &&
          u.pathname.startsWith("/assets/")));
    const data =
      u.origin === "https://" + host &&
      u.pathname === path &&
      d.resourceType === "xhr";
    cb({ cancel: !(local || data) });
  });
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      webSecurity: true,
      webviewTag: false,
      disableDialogs: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  let timer;
  const stop = () => {
    if (!win.isDestroyed()) win.destroy();
  };
  signal?.addEventListener("abort", stop, { once: true });
  try {
    return await Promise.race([
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error("Public listings did not finish loading.")),
          detail ? 6000 : 18000,
        );
      }),
      (async () => {
        await win.loadURL(url);
        while (!win.isDestroyed()) {
          const body = await win.webContents.executeJavaScriptInIsolatedWorld(
            1001,
            [
              {
                code:
                  "document.querySelector(" +
                  JSON.stringify(selector) +
                  ') ? document.body.outerHTML.slice(0,3000000) : ""',
              },
            ],
          );
          if (body) return body;
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      })(),
    ]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    stop();
    ses.webRequest.onBeforeRequest(null);
    await ses.clearStorageData().catch(() => {});
  }
}
module.exports = render;

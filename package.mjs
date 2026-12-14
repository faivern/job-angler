import { packager } from "@electron/packager";

const output = await packager({
  dir: ".",
  name: "Job Angler",
  platform: "win32",
  arch: "x64",
  out: process.env.SCOUT_OUT || "release",
  icon: "public/job-angler.ico",
  asar: true,
  overwrite: true,
  extraResource: "bridge/job-angler-mcp.cjs",
  ignore: [
    /^\/(?!node_modules(?:\/|$)|desktop(?:\/|$)|dist(?:\/|$)|public(?:\/|$)|package\.json$|LICENSE$).+/,
    /^\/desktop\/mcp\.cjs$/,
    /\.(sqlite|sqlite-wal|sqlite-shm|env)$/,
  ],
});
console.log("Windows build written to", output[0]);

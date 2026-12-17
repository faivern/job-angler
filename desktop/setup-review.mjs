// Optional Windows runtime. Keep the model and native dependencies out of the app bundle.
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { folder } from "./store.cjs";

const dir = path.join(folder, "experience-ai");
await mkdir(dir, { recursive: true });
const model = path.join(dir, "qwen3-4b.gguf");
const revision = "a06e946bb6b655725eafa393f4a9745d460374c9";
const sha = "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597";
const url =
  "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/" +
  revision +
  "/Qwen3-4B-Instruct-2507-Q4_K_M.gguf";
if (process.platform !== "win32" || process.arch !== "x64")
  throw Error("This setup requires Windows x64.");
await writeFile(
  path.join(dir, "package.json"),
  JSON.stringify({
    private: true,
    dependencies: {
      "node-llama-cpp": "3.22.4",
      "@node-llama-cpp/win-x64-vulkan": "3.22.4",
      "@node-llama-cpp/win-x64": "3.22.4",
    },
  }),
);
execFileSync(
  process.execPath,
  [
    process.env.npm_execpath ||
      path.join(
        path.dirname(process.execPath),
        "node_modules/npm/bin/npm-cli.js",
      ),
    "install",
    "--ignore-scripts",
    "--omit=optional",
    "--no-audit",
    "--no-fund",
  ],
  { cwd: dir, stdio: "inherit" },
);
const file = existsSync(model) ? model : model + ".part";
if (file !== model)
  execFileSync(
    "curl.exe",
    [
      "--fail",
      "--location",
      "--retry",
      "3",
      "--continue-at",
      "-",
      "--output",
      file,
      url,
    ],
    { stdio: "inherit" },
  );
const hash = createHash("sha256");
for await (const chunk of createReadStream(file)) hash.update(chunk);
if (hash.digest("hex") !== sha)
  throw Error("Model checksum failed. Remove the incomplete file and retry.");
if (file !== model) await rename(file, model);
console.log("Local experience model ready. Reopen Job Angler.");

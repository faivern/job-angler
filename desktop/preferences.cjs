const fs = require("node:fs");
const path = require("node:path");
const { fieldNames } = require("./interests.mjs");

// Keep identity, notification settings, model configuration and secrets out of the file.
function searchValues(p) {
  const { focus, fields, include, exclude, prefer, minYears, maxYears } = p;
  if (
    !["tech", "custom", "all"].includes(focus) ||
    !Array.isArray(fields) ||
    !fields.length ||
    !fields.every((f) => fieldNames.includes(f)) ||
    ![include, exclude, prefer].every((s) => typeof s === "string")
  )
    throw Error("Choose valid fields of interest and search terms.");
  if (
    !Number.isInteger(maxYears) ||
    !Number.isInteger(minYears) ||
    minYears < 0 ||
    minYears > 50 ||
    maxYears > 50 ||
    maxYears < -1 ||
    (maxYears !== -1 && maxYears < minYears)
  )
    throw Error("Choose a valid experience range.");
  return {
    focus,
    fields: [...new Set(fields)],
    include,
    exclude,
    prefer,
    minYears,
    maxYears,
  };
}

function searchFile(dir) {
  return path.join(dir, "search-preferences.json");
}

function persist(dir, values) {
  const file = searchFile(dir);
  const temp = file + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(values, null, 2) + "\n", {
    mode: 0o600,
    flush: true,
  });
  fs.renameSync(temp, file);
}

function restorePreferences(dir, store) {
  const file = searchFile(dir);
  const existing = store.settings();
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    let values;
    try {
      values = searchValues({
        ...existing,
        ...JSON.parse(raw.replace(/^\uFEFF/, "")),
      });
    } catch {
      // Preserve a damaged or hand-edited file before recovering the SQLite copy.
      fs.copyFileSync(file, file + "." + Date.now() + ".bak");
    }
    if (values) {
      if (JSON.stringify(values) !== JSON.stringify(searchValues(existing)))
        store.write("settings", { ...existing, ...values });
      return;
    }
  }
  persist(dir, searchValues(existing));
}

function savePreferences(dir, store, p) {
  const values = searchValues(p);
  if (
    !fs.existsSync(searchFile(dir)) ||
    JSON.stringify(searchValues(store.settings())) !== JSON.stringify(values)
  )
    persist(dir, values);
  store.write("settings", { ...p, ...values });
}

module.exports = { restorePreferences, savePreferences, searchValues };

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Avoid skipping a whole 12-hour window when the preceding run started late.
export function dueScopes(manifest, now = Date.now()) {
  const scopes = ["hts", "policyRules", "forcedLabor301", "forcedLaborExemptions",
    "section232", "adcvd", "epaFlags", "fdaFlags", "translations"];
  for (const id of ["cotton","section122"]) {
    const state = manifest.sources.find(s => s.id === id)?.state;
    const last = Date.parse(state?.lastCheckedAt);
    if (!Number.isFinite(last) || now < last || now - last >= 22 * 3600000 ||
        state.status === "error" || state.detail?.retainedPreviousRows) scopes.push(id);
  }
  return scopes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(readFileSync(new URL("../public/data/manifest.json", import.meta.url)));
  console.log(dueScopes(manifest).join(","));
}

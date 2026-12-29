import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// A delayed scheduled run also collects overdue feeds. AI translations keep their separate cadence.
export function dueScopes(manifest, now = Date.now()) {
  const scopes = new Set(["hts", "policyRules", "forcedLabor301", "forcedLaborExemptions"]);
  const feedIds = {section232: "section232", adcvdOfficial: "adcvd", adcvdLocal: "adcvd",
    epaFlags: "epaFlags", fdaFlags: "fdaFlags", cotton: "cotton", section122: "section122"};
  for (const [id, scope] of Object.entries(feedIds)) {
    const state = manifest.sources.find(s => s.id === id)?.state;
    const next = Date.parse(state?.nextSyncAt);
    if (!Number.isFinite(next) || next <= now + 5 * 60000 || state.status === "error" || state.detail?.retainedPreviousRows || state.detail?.retainedPreviousRules) scopes.add(scope);
  }
  return [...scopes];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(readFileSync(new URL("../public/data/manifest.json", import.meta.url)));
  console.log(dueScopes(manifest).join(","));
}

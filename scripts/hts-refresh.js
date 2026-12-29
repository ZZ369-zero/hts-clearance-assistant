import { isDeepStrictEqual } from "node:util";

export const fullCheckMs = 6 * 60 * 60 * 1000;

// A check may skip the ordinary chapters only with positive evidence of an
// unchanged release, chapter inventory, Chapter 99 and China mapping.
export function needsFullCheck(manifest, status, chapters, now = Date.now()) {
  const age = now - Date.parse(manifest.htsFetchedAt);
  if (!Number.isFinite(age) || age < 0 || age >= fullCheckMs) return true;
  if (!status?.release?.name || !status.release.description ||
      !isDeepStrictEqual(status.release, manifest.release) ||
      !isDeepStrictEqual(chapters, manifest.chapters) || !chapters?.length) return true;
  return ["htsStatus","chapter99","chinaTariffs301"].some(id => {
    const source = manifest.sources.find(s => s.id === id);
    const audit = manifest.integrity?.[id];
    return source?.state?.status !== "ok" || !source.state.lastSyncAt ||
      !audit || audit.invalid || audit.differences?.length || audit.unmatched?.length;
  });
}

export function sameMapping(before, after) {
  return Boolean(before?.entries?.length && after?.entries?.length &&
    !after.retainedPreviousRows && !after.warning &&
    isDeepStrictEqual(before.byHts, after.byHts) &&
    isDeepStrictEqual(before.entries, after.entries));
}

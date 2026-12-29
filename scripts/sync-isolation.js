import { cp, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

// A feed may touch multiple files. Restore all its files and metadata together.
export async function refreshGroup({ root, files, refresh, validate, manifest, retries = 1 }) {
  const backup = await mkdtemp(join(tmpdir(), "hts-export-"));
  const present = new Set();
  try {
    for (const file of files) {
      try {
        await cp(join(root, file), join(backup, file), { recursive: true });
        present.add(file);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    for (let attempt = 0; ; attempt++) {
      const next = structuredClone(manifest);
      try {
        await refresh(next);
        await validate(next);
        Object.assign(manifest, next);
        return null;
      } catch (error) {
        for (const file of files) {
          await rm(join(root, file), { recursive: true, force: true });
          if (present.has(file)) await cp(join(backup, file), join(root, file), { recursive: true });
        }
        if (present.size !== files.length) throw error;
        console.warn("Refresh failed:", files[0], error.message.slice(0, 250));
        if (attempt >= retries) return error;
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  } finally {
    await rm(backup, { recursive: true, force: true });
  }
}

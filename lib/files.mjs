// The player's folder. It is theirs: nothing of it is thrown away without a copy.
import fs from "node:fs";
import path from "node:path";

export function list(dir, below = "") {
  return fs.readdirSync(path.join(dir, below), { withFileTypes: true }).flatMap(entry => {
    const name = path.join(below, entry.name);
    return entry.isDirectory() ? list(dir, name) : [name];
  });
}
// The folders in `dir`, each before those that are in it
const folders = (dir, below = "") => fs.readdirSync(path.join(dir, below), { withFileTypes: true }).filter(entry => entry.isDirectory())
  .flatMap(entry => [path.join(below, entry.name), ...folders(dir, path.join(below, entry.name))]);
const same = (a, b) => { try { return fs.readFileSync(a).equals(fs.readFileSync(b)); } catch { return false; } };

// Makes `dir` like `original`. Files that differ or are new are copied to `keep` first. Returns how many.
// It writes into the files and folders that are there, because containers have them mounted.
export function restore(original, dir, keep) {
  fs.mkdirSync(dir, { recursive: true });
  const wanted = list(original), there = list(dir), known = new Set(wanted);
  const changed = there.filter(name => !known.has(name) || !same(path.join(original, name), path.join(dir, name)));
  for (const name of changed) {
    fs.mkdirSync(path.dirname(path.join(keep, name)), { recursive: true });
    fs.cpSync(path.join(dir, name), path.join(keep, name), { verbatimSymlinks: true });
  }
  for (const name of there) if (!known.has(name)) fs.rmSync(path.join(dir, name));
  for (const folder of folders(dir).reverse()) if (!fs.existsSync(path.join(original, folder)) && !fs.readdirSync(path.join(dir, folder)).length) fs.rmdirSync(path.join(dir, folder));
  for (const name of wanted) if (!same(path.join(original, name), path.join(dir, name))) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), fs.readFileSync(path.join(original, name)));
    const { atime, mtime } = fs.statSync(path.join(original, name)); fs.utimesSync(path.join(dir, name), atime, mtime);
  }
  return changed.length;
}

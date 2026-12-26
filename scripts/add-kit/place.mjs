// Where a write really lands. add-kit.mjs holds every write to this rule, and so does new-brand.mjs --mine.
import fs from "node:fs";
import path from "node:path";

/** Where a write to `file` would land: every link on the way followed, also one to something that isn't there yet. */
export function landing(file) {
  const root = path.parse(file).root;
  let steps = file.slice(root.length).split(path.sep);
  let at = root;
  for (let links = 0; steps.length; ) {
    const step = steps.shift();
    if (!step || step === ".") continue;
    const next = step === ".." ? path.dirname(at) : path.join(at, step);
    if (!fs.lstatSync(next, { throwIfNoEntry: false })?.isSymbolicLink()) {
      at = next;
      continue;
    }
    if (++links > 40) throw new Error(`${file} is a link that goes round in a circle. Nothing was changed`);
    const to = fs.readlinkSync(next);
    if (path.isAbsolute(to)) at = path.parse(to).root;
    steps = [...to.slice(path.parse(to).root.length).split(path.sep), ...steps];
  }
  return at;
}
export const within = (folder, file) => {
  const way = path.relative(folder, file);
  return way !== ".." && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way);
};
/** The one rule for everything written into an app: where it really lands is inside the app, and inside `folder` when given. */
export function placeIn(app, file, folder = app, done = "Nothing was copied", fix = "put a real folder or file there") {
  const real = landing(path.resolve(app, file));
  const where = !within(app, real) ? "your app" : !within(folder, real) ? path.relative(app, folder) : null;
  if (where) throw new Error(`${file}${real === path.resolve(app, file) ? "" : ` leads to ${real}, which`} is outside ${where}. ${done}; ${fix}`);
  return real;
}

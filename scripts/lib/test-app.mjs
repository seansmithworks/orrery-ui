// What the two install tests share: an app in a temp folder, commands run in it, and a server that always stops.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = fileURLToPath(new URL("../..", import.meta.url));

/** The add-kit under test: this repo's, or another checkout's, to see an older one fail. */
export const ADD_KIT = process.env.ADD_KIT ?? path.join(REPO, "scripts/add-kit.mjs");

const servers = new Set();
const stopAll = () => servers.forEach((stop) => stop());
process.on("exit", stopAll);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

/** A new folder with a space in its name, as people's folders have. */
export function testApp(kind) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `orrery ${kind} `));
  const app = path.join(home, "app");
  return {
    home,
    app,
    /** Runs a program with its arguments as they are: no shell, so no quoting. */
    run(command, args, cwd = app) {
      console.log(`$ ${[command, ...args].join(" ")}`);
      execFileSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, CI: "1", NEXT_TELEMETRY_DISABLED: "1" } });
    },
    write(file, text) {
      fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
      fs.writeFileSync(path.join(app, file), text);
    },
    edit(file, from, to) {
      const text = fs.readFileSync(path.join(app, file), "utf8");
      if (!from.test(text)) throw new Error(`the ${kind} template changed: ${file} has no ${from}. Update kit/README.md too`);
      fs.writeFileSync(path.join(app, file), text.replace(from, to));
    },
    remove: () => fs.rmSync(home, { recursive: true, force: true }),
  };
}

/** Starts a server and waits until it answers. It is stopped when this process ends, however it ends. */
export async function serve(command, args, cwd, base) {
  const child = spawn(command, args, { cwd, stdio: "ignore", detached: true });
  const stop = () => {
    servers.delete(stop);
    try {
      process.kill(-child.pid);
    } catch {
      // Already gone.
    }
  };
  servers.add(stop);
  await answers(base);
  return stop;
}

export async function answers(base) {
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("the app never answered");
}

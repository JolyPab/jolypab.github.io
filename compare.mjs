// Run in a folder containing the official simulator, test harness and starter.
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const harness = readFileSync("local-test.mjs", "utf8");
const changes = [
  ["function freshController() {", "function freshController(program = source) {"],
  ["new Function(source)();", "new Function(program)();"],
  ["const house = makeHouseBot({ style: opp, seed: 7 });",
   'const house = freshController(readFileSync(new URL("./official-starter.js", import.meta.url), "utf8"));']
];
let comparativeHarness = harness;
for (const [needle, replacement] of changes) {
  if (comparativeHarness.split(needle).length !== 2) throw Error("Unsupported harness revision");
  comparativeHarness = comparativeHarness.replace(needle, replacement);
}
const temp = mkdtempSync(join(tmpdir(), "cue-beacons-"));
try {
  for (const name of ["arena-sim.mjs", "official-starter.js"]) copyFileSync(name, join(temp, name));
  const entry = join(temp, "compare.mjs");
  writeFileSync(entry, comparativeHarness);
  const run = spawnSync(process.execPath, [entry, resolve("controller.js"), "--seeds", "10",
    "--vs", "published-starter", "--rules", "s3", "--quiet"], { stdio: "inherit" });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}

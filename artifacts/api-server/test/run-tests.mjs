import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";

const entries = [
  "test/stocks-service.test.mjs",
  "test/brokers.test.mjs", "test/demo-session.test.mjs",
];

const bundles = [];

for (const [index, entry] of entries.entries()) {
  const outfile = join(tmpdir(), `stockroom-tests-${index}.mjs`);
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
  });
  bundles.push(outfile);
}

const result = spawnSync(process.execPath, ["--test", ...bundles], {
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

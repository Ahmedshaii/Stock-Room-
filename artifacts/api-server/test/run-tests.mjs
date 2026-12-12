import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync } from "node:fs";
import { build } from "esbuild";

const entries = [
  "test/stocks-service.test.mjs",
  "test/brokers.test.mjs", "test/demo-fees.test.mjs", "test/demo-session.test.mjs",
  "test/demo-routes.test.mjs",
];

const bundles = [];

for (const [index, entry] of entries.entries()) {
  const isRouteTest = entry === "test/demo-routes.test.mjs";
  const outfile = isRouteTest
    ? join(process.cwd(), "test/.demo-routes.bundle.cjs")
    : join(tmpdir(), `stockroom-tests-${index}.mjs`);
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: isRouteTest ? "cjs" : "esm",
    ...(isRouteTest ? { external: ["tty"] } : {}),
    outfile,
  });
  bundles.push(outfile);
}

const result = spawnSync(process.execPath, ["--test", ...bundles], {
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
rmSync(join(process.cwd(), "test/.demo-routes.bundle.cjs"), { force: true });

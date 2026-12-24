// Provon serverin e programit të paketuar: instalim, kyçje, kopje rezervë,
// përditësim dhe rikthim, me të dhëna sintetike në një dosje të përkohshme.
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const release = resolve(
  fileURLToPath(new URL("../apps/desktop/release", import.meta.url)),
);
const executable = {
  linux: () => join(release, "linux-unpacked/digital-school-erp"),
  win32: () => join(release, "win-unpacked/Shkolla Digjitale ERP.exe"),
  darwin: () =>
    join(
      release,
      globSync("mac*/*.app/Contents/MacOS/*", { cwd: release })[0] ?? "",
    ),
}[process.platform]();
const resources =
  process.platform === "darwin"
    ? join(dirname(executable), "../Resources")
    : join(dirname(executable), "resources");
if (!existsSync(join(resources, "server/apps/api")))
  throw new Error(`Paketa pa server: ${resources}`);
// Hapësira dhe shkronja shqipe, si te emri i një përdoruesi të vërtetë.
const directory = await mkdtemp(join(tmpdir(), "Shkolla ë "));
try {
  const result = spawnSync(
    executable,
    [
      fileURLToPath(new URL("./desktop-server-smoke.cjs", import.meta.url)),
      resources,
      directory,
    ],
    {
      // Programi i Windows-it nuk shkruan në konzolë; dalja merret me tuba.
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      timeout: 240000,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    },
  );
  console.log(result.stdout, result.stderr);
  if (result.status !== 0) {
    console.error("Prova dështoi:", result.status, result.signal, result.error);
    process.exitCode = 1;
  }
} finally {
  await rm(directory, { recursive: true, force: true, maxRetries: 5 });
}

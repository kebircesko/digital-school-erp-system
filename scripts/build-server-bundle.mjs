// Përgatit serverin (API, Prisma, PostgreSQL, cloudflared) që futet brenda instaluesit.
// Ndërtohet në vetë sistemin për të cilin është: binarët dallojnë.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  chmod,
  copyFile,
  cp,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const out = join(root, "apps/desktop/server-bundle");
const target = `${process.platform}-${process.arch}`;
const postgres = {
  "win32-x64": "windows-x64",
  "linux-x64": "linux-x64",
  "darwin-arm64": "darwin-arm64",
  "darwin-x64": "darwin-x64",
}[target];
if (!postgres) throw new Error(`Sistemi ${target} nuk mbështetet.`);
const CLOUDFLARED = "2026.12.2";
const cloudflared = {
  "win32-x64": [
    "cloudflared-windows-amd64.exe",
    "6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264",
  ],
  "linux-x64": [
    "cloudflared-linux-amd64",
    "758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2",
  ],
  "darwin-arm64": [
    "cloudflared-darwin-arm64.tgz",
    "9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3",
  ],
  "darwin-x64": [
    "cloudflared-darwin-amd64.tgz",
    "f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97",
  ],
}[target];

const json = async (file) => JSON.parse(await readFile(file, "utf8"));
// Njësoj si Node: kërko te node_modules më i afërt, pastaj më lart.
function locate(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    if (dir === root || dir === dirname(dir)) return null;
  }
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "bin"), { recursive: true });
const api = join(root, "apps/api");
// "assets" ka fontet e PDF-ve; pa to fatura nuk printohet.
for (const part of [
  "src",
  "assets",
  "prisma",
  "scripts/restore.js",
  "package.json",
])
  await cp(join(api, part), join(out, "apps/api", part), { recursive: true });

// Pjesë që serveri nuk i lexon kurrë: motorë për databaza tjera, tipa dhe harta kodi.
const unused =
  /wasm-base64|\.(map|d\.ts|d\.mts|d\.cts|md)$|node_modules\/pdfjs-dist\/(?!package\.json|legacy$|legacy\/build($|\/pdf(\.worker)?\.mjs))|node_modules\/prisma\/(prisma-client|libquery_engine|build\/public)/;
const copied = new Set();
async function add(name, from, optional) {
  // Vetëm për vizatim; pdf.js këtu lexon vetëm tekst.
  if (name === "@napi-rs/canvas") return;
  const source = locate(name, from);
  if (!source) {
    if (optional) return;
    throw new Error(`Mungon varësia ${name}.`);
  }
  if (copied.has(source)) return;
  copied.add(source);
  await cp(source, join(out, relative(root, source)), {
    recursive: true,
    dereference: true,
    // Varësitë e brendshme kopjohen veç, vetëm nëse duhen.
    filter: (file) =>
      !relative(source, file).startsWith("node_modules") &&
      !unused.test(relative(root, file).replaceAll("\\", "/")),
  });
  const data = await json(join(source, "package.json"));
  for (const dependency of Object.keys(data.dependencies ?? {}))
    await add(
      dependency,
      source,
      dependency in (data.optionalDependencies ?? {}),
    );
  for (const dependency of Object.keys(data.optionalDependencies ?? {}))
    await add(dependency, source, true);
  for (const dependency of Object.keys(data.peerDependencies ?? {}))
    if (!data.peerDependenciesMeta?.[dependency]?.optional)
      await add(dependency, source, true);
}
const { dependencies } = await json(join(api, "package.json"));
for (const name of Object.keys(dependencies)) await add(name, api);
await add("prisma", api);
await cp(
  join(root, "node_modules/.prisma"),
  join(out, "node_modules/.prisma"),
  { recursive: true, dereference: true },
);

await cp(
  join(root, "node_modules/@embedded-postgres", postgres, "native"),
  join(out, "postgres"),
  { recursive: true, verbatimSymlinks: true },
);
if (process.platform === "win32")
  // Windows i pastër mund të mos e ketë Visual C++ runtime.
  for (const dll of ["vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"])
    await copyFile(
      join(process.env.SystemRoot, "System32", dll),
      join(out, "postgres/bin", dll),
    );
else
  for (const tool of ["initdb", "pg_ctl", "postgres"])
    await chmod(join(out, "postgres/bin", tool), 0o755);

const [asset, checksum] = cloudflared;
const cache = join(root, ".local/downloads", CLOUDFLARED);
const download = join(cache, asset);
if (!existsSync(download)) {
  const address = `https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED}/${asset}`;
  let body;
  for (let attempt = 1; !body; attempt++)
    try {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      body = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
    }
  await mkdir(cache, { recursive: true });
  await writeFile(download, body);
}
const digest = createHash("sha256")
  .update(await readFile(download))
  .digest("hex");
if (digest !== checksum) {
  await rm(download);
  throw new Error("cloudflared nuk përputhet me shumën e kontrollit.");
}
if (asset.endsWith(".tgz"))
  execFileSync("tar", ["-xzf", download, "-C", join(out, "bin")]);
else
  await copyFile(
    download,
    join(
      out,
      "bin",
      process.platform === "win32" ? "cloudflared.exe" : "cloudflared",
    ),
  );
if (process.platform !== "win32")
  await chmod(join(out, "bin/cloudflared"), 0o755);
console.log(`Serveri u përgatit për ${target}: ${copied.size} paketa.`);

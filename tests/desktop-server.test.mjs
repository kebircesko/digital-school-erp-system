import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import setup from "../apps/desktop/electron/setup-ipc.cjs";
import configuration from "../apps/desktop/electron/config.cjs";
import site from "../apps/desktop/electron/web.cjs";

test("the setup accepts only HTTPS addresses and plain public host names", () => {
  assert.equal(
    setup.parseAddress(" https://erp.shkolla.com/ "),
    "https://erp.shkolla.com/api",
  );
  assert.equal(
    setup.parseAddress("https://erp.shkolla.com/api"),
    "https://erp.shkolla.com/api",
  );
  for (const bad of ["http://192.168.1.5", "erp", "https://a:b@erp.com"])
    assert.throws(() => setup.parseAddress(bad));
  assert.equal(setup.parseHost("https://ERP.shkolla.com/"), "erp.shkolla.com");
  assert.equal(setup.parseHost(""), "");
  assert.throws(() => setup.parseHost("erp.shkolla.com/path"));
});
test("the first administrator needs matching passwords of 12 characters", () => {
  const admin = {
    name: " Ana ",
    email: "ana@test.invalid",
    password: "x".repeat(12),
    repeat: "x".repeat(12),
  };
  assert.equal(setup.validateAdmin(admin).name, "Ana");
  assert.throws(() => setup.validateAdmin({ ...admin, repeat: "tjetër" }));
  assert.throws(() =>
    setup.validateAdmin({ ...admin, password: "short", repeat: "short" }),
  );
});
test("a damaged configuration is never treated as a new installation", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "erp-config-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = configuration.createConfig(dir);
  config.save({ mode: "server" });
  assert.equal(configuration.createConfig(dir).get().mode, "server");
  await writeFile(config.file, "{");
  assert.throws(() => configuration.createConfig(dir));
  assert.equal(await readFile(config.file, "utf8"), "{");
});
test("the web server refuses foreign hosts and paths outside the client", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "erp-web-"));
  const dist = join(dir, "dist");
  await mkdir(dist);
  await writeFile(join(dist, "index.html"), "faqja");
  await writeFile(join(dir, "sekret.txt"), "sekret");
  const api = http.createServer((req, res) => res.end(`api ${req.url}`));
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
  const web = site.createWeb({
    dist,
    apiPort: api.address().port,
    publicHost: () => "erp.shkolla.com",
  });
  await new Promise((resolve) => web.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    web.closeAllConnections();
    web.close();
    api.closeAllConnections();
    api.close();
    await rm(dir, { recursive: true, force: true });
  });
  const get = (path, host = "erp.shkolla.com") =>
    new Promise((resolve, reject) =>
      http
        .get(
          {
            port: web.address().port,
            host: "127.0.0.1",
            path,
            headers: { host },
          },
          async (res) => {
            let body = "";
            for await (const chunk of res) body += chunk;
            resolve([res.statusCode, body]);
          },
        )
        .on("error", reject),
    );
  assert.deepEqual(await get("/"), [200, "faqja"]);
  assert.deepEqual(await get("/api/x?y=1"), [200, "api /api/x?y=1"]);
  assert.equal((await get("/", "evil.example"))[0], 421);
  assert.equal((await get("/..%2fsekret.txt"))[0], 404);
});

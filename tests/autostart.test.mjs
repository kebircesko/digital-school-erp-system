import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const { createAutostart } = createRequire(import.meta.url)(
  "../apps/desktop/electron/autostart.cjs",
);

test(
  "autostart follows the AppImage after an update",
  { skip: process.platform !== "linux" },
  (context) => {
    const directory = mkdtempSync(join(tmpdir(), "nisja $ë "));
    const previous = process.env.APPIMAGE;
    context.after(() => {
      if (previous === undefined) delete process.env.APPIMAGE;
      else process.env.APPIMAGE = previous;
      rmSync(directory, { recursive: true, force: true });
    });
    const [old, updated, copy] = ["0.2.0", "0.2.1", "kopje"].map((name) =>
      join(directory, `ERP-${name}.AppImage`),
    );
    const entry = join(directory, "autostart/digital-school-erp.desktop");
    const autostart = createAutostart({
      isPackaged: true,
      getPath: () => directory,
    });
    process.env.APPIMAGE = old;
    writeFileSync(old, "");
    autostart.refresh();
    assert.equal(existsSync(entry), false, "a disabled autostart stays off");
    autostart.set(true);

    // Një kopje tjetër nuk e merr vendin e programit që ende ekziston.
    process.env.APPIMAGE = copy;
    autostart.refresh();
    assert.match(
      readFileSync(entry, "utf8"),
      /ERP-0\.2\.0\.AppImage" --hidden/,
    );

    rmSync(old);
    process.env.APPIMAGE = updated;
    autostart.refresh();
    assert.match(
      readFileSync(entry, "utf8"),
      /ERP-0\.2\.1\.AppImage" --hidden/,
    );
  },
);

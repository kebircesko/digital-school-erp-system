const fs = require("node:fs");
const path = require("node:path");

// Konfigurimi i këtij kompjuteri: lloji (server/client), adresa dhe sekretet e serverit.
function createConfig(directory) {
  const file = path.join(directory, "konfigurimi.json");
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    // Një file i dëmtuar nuk guxon të duket si instalim i ri: do të humbte çelësi.
    if (error.code !== "ENOENT") throw error;
  }
  return {
    file,
    get: () => data,
    save(patch) {
      const next = { ...data, ...patch };
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      const temporary = `${file}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(next, null, 2), {
        mode: 0o600,
      });
      fs.renameSync(temporary, file);
      data = next;
      return data;
    },
  };
}
module.exports = { createConfig };

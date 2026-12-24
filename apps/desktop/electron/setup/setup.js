const $ = (selector) => document.querySelector(selector);
const message = $("#message");
let backupFile = null;
let copyDirectory = "";
const LABELS = {
  SMTP_HOST: "Serveri i email-it (SMTP)",
  SMTP_PORT: "Porta",
  SMTP_USER: "Përdoruesi i email-it",
  SMTP_PASS: "Fjalëkalimi i email-it",
  SMTP_FROM: "Dërguesi, p.sh. Shkolla <info@shkolla.com>",
  GROQ_API_KEY: "Çelësi Groq për Asistentin AI",
};
const TUNNEL = {
  off: "Qasja nga jashtë: e fikur.",
  connecting: "Qasja nga jashtë: duke u lidhur…",
  connected: "Qasja nga jashtë: e lidhur.",
  error: "Qasja nga jashtë: nuk u lidh. Kontrolloni internetin dhe token-in.",
};

function show(page) {
  for (const section of document.querySelectorAll("[data-page]"))
    section.hidden = section.dataset.page !== page;
  say("");
  $(`[data-page="${page}"] input`)?.focus();
}
function say(text, info = false) {
  message.textContent = text;
  message.hidden = !text;
  message.className = info ? "info" : "";
}
async function run(action, working) {
  for (const button of document.querySelectorAll("button"))
    button.disabled = true;
  say(working ?? "", true);
  try {
    // Gabimet kthehen si tekst, që të mos dalin me parathënien teknike të Electron-it.
    const result = await action();
    if (result?.error) return say(result.error);
    say("");
    return result ?? {};
  } catch {
    say("Veprimi dështoi. Provoni përsëri.");
  } finally {
    for (const button of document.querySelectorAll("button"))
      button.disabled = false;
  }
}
function showKey(key) {
  $(".backup-key").textContent = key;
  show("key");
}
function status(state) {
  const texts = {
    running: "Serveri punon.",
    starting: state.message || "Serveri po niset…",
    stopped: "Serveri është i ndalur.",
    error: `Serveri nuk punon: ${state.message}`,
  };
  $("#server-status").textContent =
    `${texts[state.status]} ${state.status === "running" ? TUNNEL[state.tunnel] : ""}`;
  if (state.status === "starting" && $('[data-page="settings"]').hidden)
    say(state.message, true);
}
function folder(value) {
  copyDirectory = value ?? "";
  $("#folder-name").textContent = copyDirectory || "Nuk është zgjedhur";
  $("#clear-folder").hidden = !copyDirectory;
}

for (const button of document.querySelectorAll("[data-go]"))
  button.addEventListener("click", () => show(button.dataset.go));
$("#server-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  if (data.password !== data.repeat) return say("Fjalëkalimet nuk përputhen.");
  const result = await run(
    () => window.setup.createServer(data),
    "Po vendoset sistemi…",
  );
  if (result) {
    event.target.reset();
    showKey(result.key);
  }
});
$("#client-form").addEventListener("submit", (event) => {
  event.preventDefault();
  run(
    () => window.setup.connect(new FormData(event.target).get("address")),
    "Po kontrollohet adresa…",
  );
});
$("#choose-backup").addEventListener("click", async () => {
  const file = await window.setup.chooseBackup();
  if (!file) return;
  backupFile = file;
  $("#backup-name").textContent = file;
});
$("#restore-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!backupFile) return say("Zgjidhni file-in e kopjes rezervë.");
  const key = new FormData(event.target).get("key").trim().toLowerCase();
  const result = await run(
    () => window.setup.restoreServer({ file: backupFile, key }),
    "Po rikthehen të dhënat…",
  );
  if (result) showKey(result.key);
});
for (const id of ["#save-key", "#save-key-again"])
  $(id).addEventListener("click", () => run(() => window.setup.saveKey()));
$("#finish").addEventListener("click", () => run(() => window.setup.finish()));
$("#choose-folder").addEventListener("click", async () => {
  const value = await window.setup.chooseFolder();
  if (value) folder(value);
});
$("#clear-folder").addEventListener("click", () => folder(""));
$("#open-backups").addEventListener("click", () =>
  run(() => window.setup.openBackups()),
);
$("#restart").addEventListener("click", () =>
  run(() => window.setup.restart(), "Po riniset serveri…"),
);
$("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const result = await run(
    () =>
      window.setup.saveSettings({
        autostart: form.has("autostart"),
        publicHost: form.get("publicHost"),
        tunnelToken: form.get("tunnelToken"),
        backupCopyDir: copyDirectory,
        options: Object.fromEntries(
          Object.keys(LABELS).map((key) => [key, form.get(key) ?? ""]),
        ),
      }),
    "Po ruhen cilësimet…",
  );
  if (result) say("Cilësimet u ruajtën.", true);
});

window.setup.onState(status);
window.setup.info().then((info) => {
  $("#client-form [name=address]").value = info.address;
  if (!info.serverAvailable)
    for (const page of ["server", "restore"])
      $(`[data-go="${page}"]`).disabled = true;
  if (!info.settings) return show(info.mode === "client" ? "client" : "choose");
  $("#web-address").textContent = info.settings.webAddress;
  const form = $("#settings-form");
  form.autostart.checked = info.settings.autostart;
  form.publicHost.value = info.settings.publicHost;
  form.tunnelToken.value = info.settings.tunnelToken;
  folder(info.settings.backupCopyDir);
  for (const [key, text] of Object.entries(LABELS)) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.name = key;
    input.autocomplete = "off";
    input.value = info.settings.options[key] ?? "";
    if (key === "SMTP_PASS" || key === "GROQ_API_KEY") input.type = "password";
    label.append(text, input);
    $("#options").append(label);
  }
  status(info.state);
  show("settings");
});

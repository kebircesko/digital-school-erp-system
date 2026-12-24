// Shtimi i faqes si aplikacion në ekranin e telefonit.
let prompt = null;
const web = !window.desktop && /^https?:$/.test(window.location.protocol);
export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isPhone = () => isIos() || /Android/.test(navigator.userAgent);
export const canOfferInstall = () =>
  web && window.isSecureContext && isPhone() && !isInstalled();
// Kthen false kur shfletuesi nuk e ka dritaren e vet dhe duhen udhëzimet.
export async function install() {
  if (!prompt) return false;
  const event = prompt;
  prompt = null;
  await event.prompt();
  return true;
}
export function setupInstall() {
  if (!web) return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => {});
}

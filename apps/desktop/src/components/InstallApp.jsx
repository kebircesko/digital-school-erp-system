import { useState } from "react";
import { Smartphone } from "lucide-react";
import { t } from "../services/i18n.js";
import { canOfferInstall, install, isIos } from "../services/install";

export default function InstallApp() {
  const [help, setHelp] = useState(false);
  if (!canOfferInstall()) return null;
  return (
    <div className="install-app">
      <button
        type="button"
        className="secondary"
        onClick={async () => setHelp(!(await install()))}
      >
        <Smartphone size={17} />
        {t("Shto si aplikacion në telefon")}
      </button>
      {help && (
        <p role="status">
          {isIos()
            ? t(
                "Hape këtë faqe në Safari, shtyp butonin Shpërndaj dhe zgjidh “Shto në ekranin bazë”.",
              )
            : t(
                "Hape menynë e shfletuesit (⋮) dhe zgjidh “Shto në ekranin bazë” ose “Instalo aplikacionin”.",
              )}
        </p>
      )}
    </div>
  );
}

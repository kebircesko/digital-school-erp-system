import { t } from "../services/i18n.js";
import { date, dateTime } from "../services/format";

// Data e zgjedhur me orën e regjistrimit; nëse u regjistrua një ditë tjetër, shihet edhe ajo.
export default function RegisteredDate({ day, at }) {
  if (!at) return date(day);
  if (date(day) === date(at)) return dateTime(at);
  return (
    <>
      {date(day)}
      <small>{t("regjistruar {0}", [dateTime(at)])}</small>
    </>
  );
}

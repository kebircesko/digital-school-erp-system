import { useState, useEffect } from "react";
import { t } from "../services/i18n.js";
import { date, monthLabel } from "../services/format";
import { whatsappUrl } from "../services/payment-reminder";
import { useDialog } from "../hooks/useDialog";

const invoiceMessage = (invoice) =>
  t(
    "Përshëndetje {0}, ju kujtojmë se për nxënësin {1}, fatura {2} për muajin {3} ka mbetje {4} €. Afati i pagesës: {5}. Faleminderit, Shkolla Digjitale Prizren.",
    [
      invoice.student?.parentName ?? invoice.parentName ?? "",
      invoice.studentName,
      invoice.number,
      monthLabel(invoice.period),
      invoice.balance,
      date(invoice.dueDate),
    ],
  );
// Një mesazh i vetëm për të gjithë muajt e papaguar të nxënësit.
export const debtMessage = (debt) =>
  debt.invoices.length === 1
    ? invoiceMessage({ ...debt.invoices[0], parentName: debt.parentName })
    : t(
        "Përshëndetje {0}, ju kujtojmë se për nxënësin {1} kanë mbetur pa paguar: {2}. Gjithsej: {3} €. Faleminderit, Shkolla Digjitale Prizren.",
        [
          debt.parentName,
          debt.studentName,
          debt.invoices
            .map((row) => `${monthLabel(row.period)} (${row.balance} €)`)
            .join(", "),
          debt.amount,
        ],
      );

function MessageForm({ phone, initial }) {
  const [number, setNumber] = useState(phone);
  const [message, setMessage] = useState(initial);
  useEffect(() => {
    setNumber(phone);
  }, [phone]);
  // Mesazhi rivendoset kur ndryshon fatura, mbetja, afati ose gjuha.
  useEffect(() => {
    setMessage(initial);
  }, [initial]);
  const url = whatsappUrl(number, message);
  return (
    <div className="reminder-preview">
      <label>
        {t("Telefoni i prindit")}
        <input
          type="tel"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
      </label>
      <small>
        {t(
          "Numrat lokalë me 0 përdorin prefiksin +383. Për shtete të tjera vendosni kodin ndërkombëtar.",
        )}
      </small>
      <label>
        {t("Mesazhi për prindin")}
        <textarea
          rows={5}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {!url && (
        <p className="error">
          {t("Vendosni një numër telefoni të vlefshëm me kodin e shtetit.")}
        </p>
      )}
      {url && message.trim() && (
        <a
          className="primary"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Hap WhatsApp")}
        </a>
      )}
      <small>{t("Kontrolloni mesazhin dhe dërgojeni vetë në WhatsApp.")}</small>
    </div>
  );
}
// Për listat: dritare më vete, që rreshti i tabelës të mos zgjatet.
export function WhatsAppDialog({ name, phone, message, close }) {
  useDialog(close);
  return (
    <div className="modal-backdrop">
      <section
        className="modal small whatsapp-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("Kujtesë WhatsApp")}
      >
        <h2>{t("Kujtesë WhatsApp")}</h2>
        <p>{name}</p>
        <MessageForm phone={phone ?? ""} initial={message} />
        <div className="modal-actions">
          <button className="secondary" onClick={close}>
            {t("Mbyll")}
          </button>
        </div>
      </section>
    </div>
  );
}
export function InvoiceWhatsAppDialog({ invoice, close }) {
  return (
    <WhatsAppDialog
      name={`${invoice.studentName} · ${monthLabel(invoice.period)}`}
      phone={invoice.student?.parentPhone}
      message={invoiceMessage(invoice)}
      close={close}
    />
  );
}
export default function WhatsAppReminder({ invoice }) {
  if (
    !["UNPAID", "PARTIAL"].includes(invoice.status) ||
    Number(invoice.balance) <= 0
  )
    return null;
  return (
    <details className="whatsapp-reminder">
      <summary className="secondary">{t("Kujtesë WhatsApp")}</summary>
      <MessageForm
        phone={invoice.student?.parentPhone ?? invoice.parentPhone ?? ""}
        initial={invoiceMessage(invoice)}
      />
    </details>
  );
}

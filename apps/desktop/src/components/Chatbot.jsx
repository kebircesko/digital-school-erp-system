import { useContext, useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X, RotateCcw } from "lucide-react";
import { api } from "../services/api";
import { t, tm } from "../services/i18n.js";
import { useDialog } from "../hooks/useDialog";
import { StudentWorkspaceContext } from "./StudentLink";
import { PaymentEditor } from "./PaymentEditor";
import { WhatsAppDialog, debtMessage } from "./WhatsAppReminder";

export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [configured, setConfigured] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Pagesa ose mesazhi hapet mbi faqe; biseda kthehet kur mbyllet.
  const [paying, setPaying] = useState(null);
  const [messaging, setMessaging] = useState(null);
  const openStudent = useContext(StudentWorkspaceContext);
  const request = useRef(null);
  const conversation = useRef(null);
  useDialog(() => setOpen(false), false, open);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api("/chatbot/status", { signal: controller.signal })
      .then((result) => setConfigured(result.configured))
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [open]);
  useEffect(() => {
    conversation.current?.scrollTo({ top: conversation.current.scrollHeight });
  }, [messages, busy, open]);
  async function send(value) {
    const content = value.trim();
    if (!content || request.current || !configured) return;
    const next = [...messages, { role: "user", content }];
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 25000);
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    try {
      const result = await api("/chatbot", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          // Rezultatet nga databaza (emra, shuma) nuk i dërgohen modelit të jashtëm.
          messages: next.slice(-11).map(({ role, content, fromModel }) => ({
            role,
            content:
              role === "assistant" && !fromModel
                ? "[Rezultat nga databaza i fshehur për privatësi]"
                : content,
          })),
        }),
      });
      if (!controller.signal.aborted)
        setMessages([
          ...next,
          {
            role: "assistant",
            content: result.reply,
            students: result.students,
            groups: result.groups,
            fromModel: Boolean(result.fromModel),
          },
        ]);
    } catch (e) {
      setMessages(next.slice(0, -1));
      setInput(content);
      setError(e.message);
    } finally {
      clearTimeout(timeout);
      request.current = null;
      setBusy(false);
    }
  }
  const back = () => {
    setPaying(null);
    setMessaging(null);
    setOpen(true);
  };
  return (
    <>
      <button
        className="secondary chatbot-launcher"
        title={t("Asistenti AI")}
        onClick={() => setOpen(true)}
        aria-label={t("Hap asistentin AI")}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <MessageCircle size={18} aria-hidden="true" />
        <span className="label-text">{t("Asistenti AI")}</span>
      </button>
      {open && (
        <div className="modal-backdrop">
          <section
            className="modal chatbot"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chatbot-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="chatbot-title">{t("Asistenti AI")}</h2>
                <p>{t("Nxënës, fatura dhe pagesa · Groq")}</p>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  title={t("Bisedë e re")}
                  aria-label={t("Bisedë e re")}
                  disabled={busy}
                  onClick={() => {
                    setMessages([]);
                    setError("");
                    setInput("");
                  }}
                >
                  <RotateCcw size={17} />
                </button>
                <button
                  type="button"
                  aria-label={t("Mbyll")}
                  onClick={() => setOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <p className="chatbot-privacy">
              {t(
                "Pyetjet tuaja përpunohen nga Groq (shërbim i jashtëm). Mos shkruani të dhëna të ndjeshme; telefonat dhe email-at fshihen automatikisht.",
              )}
            </p>
            {configured === false && (
              <div className="chatbot-setup" role="status">
                {t(
                  "Për ta aktivizuar, krijoni një API key te Groq Console dhe vendoseni si GROQ_API_KEY në server. Pastaj rinisni API-në.",
                )}
              </div>
            )}
            <div
              className="chatbot-messages"
              ref={conversation}
              role="log"
              aria-live="polite"
              aria-label={t("Biseda me asistentin")}
            >
              {!messages.length && (
                <div className="chatbot-welcome">
                  <MessageCircle size={30} />
                  <h3>{t("Si mund t’ju ndihmoj?")}</h3>
                  <p>
                    {t(
                      "Pyetni për borxhet, pagesat, grupet ose mungesat. Mund të shkruani edhe “Ardi pagoi 40 € cash” dhe pagesa ju del gati për konfirmim.",
                    )}
                  </p>
                </div>
              )}
              {messages.map((message, index) => (
                <div key={index} className={`chatbot-message ${message.role}`}>
                  <strong>
                    {message.role === "user" ? t("Ju") : t("Asistenti")}
                  </strong>
                  <p>{message.content}</p>
                  {!!message.students?.length && (
                    <div className="chatbot-results">
                      {message.students.map((student, i) => (
                        <div
                          key={`${student.id}:${i}`}
                          className="chatbot-result"
                        >
                          <button
                            type="button"
                            title={t("Hap profilin")}
                            onClick={() => {
                              setOpen(false);
                              openStudent(student.id);
                            }}
                          >
                            <strong>{student.name}</strong>
                            <span>{student.detail}</span>
                          </button>
                          {student.debt && (
                            <div className="chatbot-actions">
                              <button
                                type="button"
                                className="primary"
                                onClick={() => {
                                  setOpen(false);
                                  setPaying(student);
                                }}
                              >
                                {student.payment
                                  ? t("Hape pagesën")
                                  : t("Paguaj")}
                              </button>
                              {!student.payment && (
                                <button
                                  type="button"
                                  className="secondary"
                                  onClick={() => {
                                    setOpen(false);
                                    setMessaging(student.debt);
                                  }}
                                >
                                  WhatsApp
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {!!message.groups?.length && (
                    <div className="chatbot-results">
                      {message.groups.map((group) => (
                        <div key={group.id} className="chatbot-result">
                          <strong>{group.name}</strong>
                          <span>{group.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {busy && (
                <p className="chatbot-pending" role="status">
                  {t("Duke përpunuar pyetjen…")}
                </p>
              )}
            </div>
            {!messages.length && (
              <div className="chatbot-suggestions">
                {[
                  "Kush ka borxhin më të vjetër?",
                  "Sa kemi marrë sot?",
                  "Cilat grupe kanë vende të lira?",
                  "Kush ka munguar më së shumti?",
                  "Cilët nxënës kanë muaj pa faturë?",
                ].map((question) => (
                  <button
                    type="button"
                    key={question}
                    disabled={busy || !configured}
                    onClick={() => send(t(question))}
                  >
                    {t(question)}
                  </button>
                ))}
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                {tm(error)}
              </div>
            )}
            <form
              className="chatbot-compose"
              onSubmit={(event) => {
                event.preventDefault();
                send(input);
              }}
            >
              <input
                autoFocus
                aria-label={t("Pyetja për asistentin")}
                placeholder={t("Shkruani pyetjen…")}
                maxLength={2000}
                value={input}
                disabled={busy || !configured}
                onChange={(event) => setInput(event.target.value)}
              />
              <button
                className="primary"
                type="submit"
                aria-label={t("Dërgo pyetjen")}
                disabled={busy || !configured || !input.trim()}
              >
                <Send size={18} />
              </button>
            </form>
            <small className="chatbot-note">
              {t(
                "AI mund të gabojë, prandaj kontrolloni përgjigjet. Asistenti nuk regjistron asgjë pa konfirmimin tuaj.",
              )}
            </small>
          </section>
        </div>
      )}
      {paying && (
        <PaymentEditor
          initialStudentId={paying.id}
          initialLabel={paying.name}
          initialAmount={paying.payment?.amount}
          initialMethod={paying.payment?.method}
          initialDate={paying.payment?.paidAt}
          close={back}
          saved={(payment) => {
            setMessages((previous) => [
              ...previous,
              {
                role: "assistant",
                content: t("Pagesa u regjistrua: {0}, {1} €.", [
                  paying.name,
                  payment.amount,
                ]),
              },
            ]);
            back();
          }}
        />
      )}
      {messaging && (
        <WhatsAppDialog
          name={messaging.studentName}
          phone={messaging.parentPhone}
          message={debtMessage(messaging)}
          close={back}
        />
      )}
    </>
  );
}

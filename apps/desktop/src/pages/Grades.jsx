import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { t } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay } from "../services/format";
import ConfirmDialog from "../components/ConfirmDialog";
import { Messages } from "../components/ListParts";
import RegisteredDate from "../components/RegisteredDate";
import DateInput from "../components/DateInput";
import StudentLink from "../components/StudentLink";

const percent = (grade) =>
  Math.round((Number(grade.score) / Number(grade.maxScore)) * 100);

// Notat: instruktori zgjedh grupin, vendos titullin e vlerësimit dhe pikët për secilin nxënës.
export default function Grades({ user }) {
  const canGrade = user.role !== "FINANCE";
  const [groups, setGroups] = useState([]),
    [groupId, setGroupId] = useState(""),
    [roster, setRoster] = useState(null),
    [grades, setGrades] = useState(null),
    [revision, setRevision] = useState(0),
    [deleting, setDeleting] = useState(null),
    [form, setForm] = useState({
      title: "",
      date: calendarDay(),
      maxScore: "100",
    }),
    [scores, setScores] = useState({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");

  useEffect(() => {
    api("/grades/schedule")
      .then((items) => {
        setGroups(items);
        if (items.length === 1) setGroupId(items[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  // Ndërrimi i shpejtë i grupit nuk lë përgjigjen e vonuar të grupit tjetër.
  useEffect(() => {
    if (!groupId) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      api(`/grades/roster?groupId=${groupId}`, options),
      api(`/grades?groupId=${groupId}`, options),
    ])
      .then(([students, list]) => {
        if (controller.signal.aborted) return;
        setRoster(students);
        setGrades(list);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [groupId, revision]);
  function chooseGroup(id) {
    setGroupId(id);
    setScores({});
    setRoster(null);
    setGrades(null);
    setError("");
    setNotice("");
  }
  const tooHigh = (value) =>
    Number((value ?? "").replace(",", ".")) >
    Number(form.maxScore.replace(",", "."));
  async function save(event) {
    event.preventDefault();
    const entries = Object.entries(scores)
      .filter(([, value]) => value.trim() !== "")
      .map(([studentId, score]) => ({
        studentId,
        score: score.replace(",", "."),
      }));
    if (!entries.length) return setError(t("Shkruani të paktën një notë."));
    if (entries.some((entry) => tooHigh(entry.score)))
      return setError(
        t("Nota nuk mund të jetë më e madhe se pikët maksimale."),
      );
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/grades", {
        method: "POST",
        body: JSON.stringify({
          groupId,
          ...form,
          maxScore: form.maxScore.replace(",", "."),
          entries,
        }),
      });
      setScores({});
      setForm({ ...form, title: "" });
      setNotice(t("U ruajtën notat: {0}", [result.created]));
      setRevision((value) => value + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    await api(`/grades/${deleting.id}`, { method: "DELETE" });
    setRevision((value) => value + 1);
  }
  return (
    <section className="page grades-page">
      <div className="page-heading">
        <div>
          <h1>{t("Notat")}</h1>
          <p>
            {canGrade
              ? t(
                  "Zgjidhni grupin, shkruani titullin e vlerësimit dhe pikët për secilin nxënës.",
                )
              : t("Zgjidhni grupin për t'i parë notat e nxënësve.")}
          </p>
        </div>
      </div>
      <div className="toolbar filter-bar">
        <label>
          {t("Grupi")}
          <select value={groupId} onChange={(e) => chooseGroup(e.target.value)}>
            <option value="">{t("Zgjidhni grupin")}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} · {group.course.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      {!groupId && (
        <div className="card empty">
          <h3>{t("Zgjidhni një grup për të filluar")}</h3>
          <p>{t("Do të shfaqen nxënësit dhe notat e grupit.")}</p>
        </div>
      )}
      {groupId && canGrade && (
        <form className="panel" onSubmit={save}>
          <h2>{t("Vlerësim i ri")}</h2>
          <div className="form-row">
            <label>
              {t("Titulli")}
              <input
                required
                maxLength={120}
                placeholder={t("p.sh. Testi 1, Projekti final")}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label>
              {t("Data")}
              <DateInput
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
              />
            </label>
            <label>
              {t("Pikët maksimale")}
              <input
                required
                inputMode="decimal"
                pattern="\d{1,3}([.,]\d{1,2})?"
                value={form.maxScore}
                onChange={(e) => setForm({ ...form, maxScore: e.target.value })}
              />
            </label>
          </div>
          {!roster ? (
            <p role="status">{t("Duke ngarkuar…")}</p>
          ) : roster.length ? (
            <table className="score-table">
              <thead>
                <tr>
                  <th>{t("Nxënësi")}</th>
                  <th>{t("Pikët")}</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.id}>
                    <td>
                      {student.firstName} {student.lastName}
                    </td>
                    <td>
                      <input
                        inputMode="decimal"
                        pattern="\d{1,3}([.,]\d{1,2})?"
                        placeholder="—"
                        aria-invalid={tooHigh(scores[student.id])}
                        aria-label={`${t("Pikët për")} ${student.firstName} ${student.lastName}`}
                        value={scores[student.id] ?? ""}
                        onChange={(e) =>
                          setScores({ ...scores, [student.id]: e.target.value })
                        }
                      />
                      <small> / {form.maxScore || "—"}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>{t("Grupi nuk ka nxënës aktivë.")}</p>
          )}
          <div className="modal-actions">
            <button className="primary" disabled={busy || !roster?.length}>
              {busy ? t("Duke ruajtur…") : t("Ruaj notat")}
            </button>
          </div>
        </form>
      )}
      {groupId && (
        <div className="panel">
          <h2>{t("Notat e grupit")}</h2>
          {!grades ? (
            <p role="status">{t("Duke ngarkuar…")}</p>
          ) : grades.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("Data")}</th>
                    <th>{t("Nxënësi")}</th>
                    <th>{t("Titulli")}</th>
                    <th>{t("Pikët")}</th>
                    <th>%</th>
                    <th>{t("Vlerësoi")}</th>
                    {canGrade && <th />}
                  </tr>
                </thead>
                <tbody>
                  {grades.map((grade) => (
                    <tr key={grade.id}>
                      <td>
                        <RegisteredDate day={grade.date} at={grade.createdAt} />
                      </td>
                      <td>
                        <StudentLink id={grade.studentId}>
                          {grade.student.firstName} {grade.student.lastName}
                        </StudentLink>
                      </td>
                      <td>{grade.title}</td>
                      <td>
                        {grade.score} / {grade.maxScore}
                      </td>
                      <td>{percent(grade)}%</td>
                      <td>{grade.user.name}</td>
                      {canGrade && (
                        <td>
                          <button
                            className="icon"
                            title={t("Fshi")}
                            aria-label={t("Fshi")}
                            onClick={() => setDeleting(grade)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>{t("Ende nuk ka nota për këtë grup.")}</p>
          )}
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title={t("Fshi notën?")}
          label={t("Fshi")}
          danger
          run={remove}
          close={() => setDeleting(null)}
        >
          <p>
            {deleting.student.firstName} {deleting.student.lastName} ·{" "}
            {deleting.title} · {deleting.score} / {deleting.maxScore}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}

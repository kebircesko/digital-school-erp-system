import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay, date } from "../services/format";
import DateInput from "../components/DateInput";
import StudentLink from "../components/StudentLink";

const percent = (grade) =>
  Math.round((Number(grade.score) / Number(grade.maxScore)) * 100);

// Notat: instruktori zgjedh grupin, vendos titullin e vlerësimit dhe pikët për secilin nxënës.
export default function Grades({ user }) {
  const canGrade = user.role !== "FINANCE";
  const [groups, setGroups] = useState([]),
    [groupId, setGroupId] = useState(""),
    [roster, setRoster] = useState([]),
    [grades, setGrades] = useState([]),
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

  async function load(id = groupId) {
    if (!id) return;
    const [students, list] = await Promise.all([
      api(`/grades/roster?groupId=${id}`),
      api(`/grades?groupId=${id}`),
    ]);
    setRoster(students);
    setGrades(list);
  }

  useEffect(() => {
    setScores({});
    setRoster([]);
    setGrades([]);
    if (groupId) load(groupId).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  async function save(event) {
    event.preventDefault();
    const entries = Object.entries(scores)
      .filter(([, value]) => value.trim() !== "")
      .map(([studentId, score]) => ({
        studentId,
        score: score.replace(",", "."),
      }));
    if (!entries.length) return setError(t("Shkruani të paktën një notë."));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/grades", {
        method: "POST",
        body: JSON.stringify({ groupId, ...form, entries }),
      });
      setScores({});
      setForm({ ...form, title: "" });
      setNotice(`${t("U ruajtën notat:")} ${result.created}`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(grade) {
    if (
      !window.confirm(
        `${t("Fshi notën")} "${grade.title}" ${t("për")} ${grade.student.firstName}?`,
      )
    )
      return;
    try {
      await api(`/grades/${grade.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="page grades-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t("MËSIMI")}</span>
          <h1>{t("Notat")}</h1>
          <p>
            {t(
              "Zgjidhni grupin, shkruani titullin e vlerësimit dhe pikët për secilin nxënës.",
            )}
          </p>
        </div>
      </div>
      <div className="toolbar filter-bar">
        <label>
          {t("Grupi")}
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{t("Zgjidhni grupin")}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} · {group.course.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      {notice && (
        <div className="success" role="status">
          {notice}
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
          {roster.length ? (
            <table>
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
                        aria-label={`${t("Pikët për")} ${student.firstName} ${student.lastName}`}
                        value={scores[student.id] ?? ""}
                        onChange={(e) =>
                          setScores({ ...scores, [student.id]: e.target.value })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>{t("Grupi nuk ka nxënës aktivë.")}</p>
          )}
          <div className="modal-actions">
            <button className="primary" disabled={busy || !roster.length}>
              {t("Ruaj notat")}
            </button>
          </div>
        </form>
      )}
      {groupId && (
        <div className="panel">
          <h2>{t("Notat e grupit")}</h2>
          {grades.length ? (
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
                    <td>{date(grade.date)}</td>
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
                          onClick={() => remove(grade)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>{t("Ende nuk ka nota për këtë grup.")}</p>
          )}
        </div>
      )}
    </section>
  );
}

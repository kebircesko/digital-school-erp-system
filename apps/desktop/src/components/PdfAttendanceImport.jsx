import { t, tm } from "../services/i18n.js";
import { useEffect, useState } from "react";
import { monthLabel } from "../services/format";
import { api } from "../services/api";
import { readBase64 } from "../services/attendance";
export default function PdfAttendanceImport({ file, imported, close }) {
  const [upload, setUpload] = useState(null);
  const [preview, setPreview] = useState(null);
  const [matches, setMatches] = useState({});
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mapping = (values) =>
    Object.entries(values)
      .filter(([, studentId]) => studentId)
      .map(([row, studentId]) => ({
        row: Number(row),
        studentId,
      }));
  async function check(body, values = {}) {
    const result = await api("/attendance/import", {
      method: "POST",
      body: JSON.stringify({
        ...body,
        matches: mapping(values),
      }),
      signal: AbortSignal.timeout(60000),
    });
    setPreview(result);
    setMatches(
      Object.fromEntries(
        result.items
          .filter((r) => r.studentId)
          .map((r) => [r.row, r.studentId]),
      ),
    );
    setChanged(false);
  }
  async function open(body) {
    setPreview(null);
    setMatches({});
    setError("");
    setBusy(true);
    try {
      await check(body);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let current = true;
    readBase64(file)
      .then((content) => {
        if (!current) return;
        const body = { filename: file.name, content };
        setUpload(body);
        return open(body);
      })
      .catch((e) => current && setError(e.message));
    return () => {
      current = false;
    };
    // Komponenti hapet nga e para për çdo skedar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);
  async function recheck() {
    setBusy(true);
    setError("");
    try {
      await check(upload, matches);
    } catch (e) {
      setError(e.message);
      setChanged(true);
    } finally {
      setBusy(false);
    }
  }
  async function commit() {
    setBusy(true);
    setError("");
    try {
      const result = await api("/attendance/import", {
        method: "POST",
        body: JSON.stringify({
          ...upload,
          matches: mapping(matches),
          commit: true,
          previewToken: preview.previewToken,
        }),
        signal: AbortSignal.timeout(60000),
      });
      const period = preview.report.period;
      const message = t(
        "{0} nxënës u ruajtën për {1}. Tani vendosni çmimet te lista më poshtë.",
        [result.imported, period],
      );
      setPreview(null);
      setUpload(null);
      setMatches({});
      imported(period, upload.filename, message);
    } catch (e) {
      setError(e.message);
      setChanged(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="pdf-attendance-import">
      {busy && !preview && <p role="status">{t("Duke përpunuar…")}</p>}
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      {preview && (
        <div className="import-preview">
          <h3>
            {t("Muaji: {0} · {1} nxënës · {2} orë", [
              monthLabel(preview.report.period),
              preview.report.students,
              preview.report.totalLessons,
            ])}
          </h3>
          <p>
            {t("Klasa në raport: ")}
            <strong>{preview.report.className}</strong>
          </p>
          {preview.errors.length > 0 && (
            <div className="error pdf-import-errors" role="alert">
              {preview.errors.map((e, i) => (
                <p key={i}>{t("Rreshti {0}: {1}", [e.row, tm(e.message)])}</p>
              ))}
            </div>
          )}
          <p className="muted">
            {t(
              "Emrat lidhen vetë. Ata që mungojnë ose përsëriten zgjidhen nga lista; nxënësi duhet të jetë i regjistruar për këtë muaj.",
            )}
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("Emri në PDF")}</th>
                  <th>{t("Nxënësi në ERP")}</th>
                  <th>{t("Prezent (P)")}</th>
                  <th>{t("Mungesa (A)")}</th>
                  <th>{t("U")}</th>
                  <th>{t("T")}</th>
                  <th>{t("Pa shënim")}</th>
                  <th>{t("Veprimi")}</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((row) => (
                  <tr key={row.row}>
                    <td>{row.reportName}</td>
                    <td>
                      <select
                        aria-label={t("Nxënësi për rreshtin {0}", [row.row])}
                        value={matches[row.row] ?? ""}
                        disabled={busy}
                        onChange={(e) => {
                          setMatches({
                            ...matches,
                            [row.row]: e.target.value,
                          });
                          setChanged(true);
                        }}
                      >
                        <option value="">{t("Zgjidhni nxënësin…")}</option>
                        {preview.students.map((student) => (
                          <option key={student.id} value={student.id}>
                            {student.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <strong>{row.sourceCounts.present}</strong>
                    </td>
                    <td>{row.sourceCounts.absent}</td>
                    <td>{row.sourceCounts.undefined}</td>
                    <td>{row.sourceCounts.tardy}</td>
                    <td>{row.sourceCounts.noAttendance}</td>
                    <td>
                      {row.replacesExisting
                        ? t("Zëvendëson muajin ekzistues")
                        : t("I ri")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="modal-actions">
            <button className="secondary" disabled={busy} onClick={close}>
              {t("Anulo")}
            </button>
            <button className="secondary" disabled={busy} onClick={recheck}>
              {t("Kontrollo lidhjet")}
            </button>
            <button
              className="primary"
              disabled={busy || changed || !preview.valid}
              onClick={commit}
            >
              {t("Konfirmo vijueshmërinë")}
            </button>
          </div>
          {changed && (
            <p className="muted">
              {t(
                "Lidhjet ndryshuan. Shtypni “Kontrollo lidhjet” para konfirmimit.",
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import { t, tm } from "../services/i18n.js";
import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { api, download } from "../services/api";

import StudentLink from "./StudentLink";

import { presentCount, otherAttendance } from "../services/attendance";

import { calendarMonth } from "../services/calendar-month.js";

export default function AttendanceImport({ refresh }) {
  const [month, setMonth] = useState(calendarMonth()),
    [upload, setUpload] = useState(null),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function choose(file) {
    setUpload(null);
    setPreview(null);
    setError("");
    setNotice("");
    if (!file) return;
    if (
      !file.name.toLowerCase().endsWith(".xlsx") ||
      file.size > 2 * 1024 * 1024
    ) {
      setError(t("Zgjidhni një skedar .xlsx deri në 2 MB."));
      return;
    }
    setBusy(true);
    try {
      const content = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error(t("Skedari nuk u lexua.")));
        reader.readAsDataURL(file);
      });
      const body = {
        filename: file.name,
        content,
      };
      setPreview(
        await api("/attendance/import", {
          method: "POST",
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60000),
        }),
      );
      setUpload(body);
    } catch (e) {
      setError(e.message);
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
          commit: true,
          previewToken: preview.previewToken,
        }),
        signal: AbortSignal.timeout(60000),
      });
      setNotice(
        t(
          "{0} rreshta mungesash u ruajtën. Faturat ekzistuese ruajnë shumën dhe historikun e aprovimit.",
          [result.imported],
        ),
      );
      setUpload(null);
      setPreview(null);
      refresh(preview.items[0]?.period, upload.filename);
    } catch (e) {
      setError(e.message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card attendance-import">
      <div className="card-heading">
        <div>
          <h2>{t("Mungesat nga Excel")}</h2>
          <p>
            {t(
              "Plotësoni modelin dhe kontrolloni parashikimin para ruajtjes. Importi nuk ndryshon shumat e faturave.",
            )}
          </p>
        </div>
      </div>
      <div className="table-toolbar">
        <label>
          {t("Muaji i modelit")}
          <input
            type="month"
            value={month}
            max={calendarMonth()}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <button
          className="secondary"
          disabled={busy || !month}
          onClick={async () => {
            try {
              await download(
                `/attendance/template.xlsx?period=${month}`,
                `mungesat-${month}.xlsx`,
              );
            } catch (e) {
              setError(e.message);
            }
          }}
        >
          <Download size={16} />
          {t("Shkarko modelin")}
        </button>
        <label className="secondary upload-label">
          <Upload size={16} />
          {busy ? t("Duke përpunuar…") : t("Ngarko Excel")}
          <input
            aria-label={t("Ngarko Excel të mungesave")}
            type="file"
            accept=".xlsx"
            disabled={busy}
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="muted">
        {t(
          "Modeli përmban ID-të e nxënësve dhe kurseve. “Orë gjithsej” janë orët e mbajtura nga klasa gjatë muajit. Plotësoni “Orë gjithsej”, “Mungesa” dhe “Me arsye”. Mungesat me arsye janë pjesë e numrit të përgjithshëm.",
        )}
      </p>
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      {notice && (
        <div className="success" role="status">
          {tm(notice)}
        </div>
      )}
      {preview && (
        <div className="import-preview">
          <h3>
            {t("Parashikimi: ")}
            {preview.count}
            {t(" rreshta ·")}{" "}
            {preview.items.filter((r) => r.replacesExisting).length}
            {t(" zëvendësime")}
          </h3>
          {preview.errors.length > 0 && (
            <div className="error" role="alert">
              {preview.errors.map((e, i) => (
                <p key={i}>
                  {t("Rreshti ")}
                  {e.row}: {tm(e.message)}
                </p>
              ))}
            </div>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("Rreshti")}</th>
                  <th>{t("Nxënësi / Kursi")}</th>
                  <th>{t("Muaji")}</th>
                  <th>{t("Orë gjithsej")}</th>
                  <th>{t("Mungesa")}</th>
                  <th>{t("Me arsye")}</th>
                  <th>{t("Orë të ndjekura")}</th>
                  <th>{t("Veprimi")}</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>
                      <StudentLink id={r.studentId}>
                        {r.studentName}
                      </StudentLink>
                      <small>{r.courseName}</small>
                    </td>
                    <td>{r.period}</td>
                    <td>{r.totalLessons}</td>
                    <td>{r.absences}</td>
                    <td>{r.excusedAbsences}</td>
                    <td>
                      <strong>{presentCount(r)}</strong>
                    </td>
                    <td>
                      {r.replacesExisting
                        ? t("Zëvendëson P: {0}, A: {1}{2}", [
                            presentCount(r.previous),
                            r.previous.absences,
                            otherAttendance(r.previous)
                              ? ` · ${otherAttendance(r.previous)}`
                              : "",
                          ])
                        : t("I ri")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="modal-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPreview(null);
                setUpload(null);
              }}
            >
              {t("Anulo importin")}
            </button>
            <button
              className="primary"
              disabled={busy || !preview.valid}
              onClick={commit}
            >
              {t("Konfirmo importin")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

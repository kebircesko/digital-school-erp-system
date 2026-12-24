import { t, tm } from "../services/i18n.js";
import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { monthLabel } from "../services/format";
import { api, download } from "../services/api";

import StudentLink from "./StudentLink";

import {
  presentCount,
  otherAttendance,
  readBase64,
} from "../services/attendance";
import PdfAttendanceImport from "./PdfAttendanceImport";

import { calendarMonth } from "../services/calendar-month.js";

export default function AttendanceImport({ refresh }) {
  const [month, setMonth] = useState(calendarMonth()),
    [upload, setUpload] = useState(null),
    [pdf, setPdf] = useState(null),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function choose(file) {
    setUpload(null);
    setPreview(null);
    setPdf(null);
    setError("");
    if (!file) return;
    if (!/\.(pdf|xlsx|csv)$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      setError(
        t(
          "Lejohen PDF, Excel (.xlsx) dhe CSV deri në 2 MB. Skedarin .xls ruajeni si .xlsx.",
        ),
      );
      return;
    }
    if (/\.pdf$/i.test(file.name)) {
      setPdf(file);
      return;
    }
    setBusy(true);
    try {
      const content = await readBase64(file);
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
      const message = t(
        "{0} rreshta mungesash u ruajtën. Faturat ekzistuese ruajnë shumën dhe historikun e aprovimit.",
        [result.imported],
      );
      setUpload(null);
      setPreview(null);
      refresh(preview.items[0]?.period, upload.filename, message);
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
          <h2>{t("Ngarko vijueshmërinë")}</h2>
          <p>
            {t(
              "Raporti i klasës nga DSOS në PDF, ose modeli i plotësuar në Excel a CSV. Kontrollohet para ruajtjes dhe nuk ndryshon shumat e faturave.",
            )}
          </p>
        </div>
      </div>
      <div
        className="attendance-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy) choose(e.dataTransfer.files?.[0]);
        }}
      >
        <label className="primary upload-label">
          <Upload size={16} />
          {busy ? t("Duke përpunuar…") : t("Zgjidh skedarin")}
          <input
            aria-label={t("Ngarko skedarin e vijueshmërisë")}
            type="file"
            accept=".pdf,.xlsx,.csv"
            disabled={busy}
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <span>{t("ose lëshoje këtu · PDF, Excel (.xlsx), CSV")}</span>
      </div>
      <details className="attendance-template">
        <summary>{t("S'ke PDF? Shkarko modelin për Excel")}</summary>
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
        </div>
        <p className="muted">
          {t(
            "Modeli përmban ID-të e nxënësve dhe niveleve. “Orë gjithsej” janë orët e mbajtura nga klasa gjatë muajit. Plotësoni “Orë gjithsej”, “Mungesa” dhe “Me arsye”. Mungesat me arsye janë pjesë e numrit të përgjithshëm.",
          )}
        </p>
      </details>
      {pdf && (
        <PdfAttendanceImport
          key={`${pdf.name}:${pdf.lastModified}`}
          file={pdf}
          close={() => setPdf(null)}
          imported={(...result) => {
            setPdf(null);
            refresh(...result);
          }}
        />
      )}
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      {preview && (
        <div className="import-preview">
          <h3>
            {t("Parashikimi: {0} rreshta · {1} zëvendësime", [
              preview.count,
              preview.items.filter((r) => r.replacesExisting).length,
            ])}
          </h3>
          {preview.errors.length > 0 && (
            <div className="error" role="alert">
              {preview.errors.map((e, i) => (
                <p key={i}>{t("Rreshti {0}: {1}", [e.row, tm(e.message)])}</p>
              ))}
            </div>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("Rreshti")}</th>
                  <th>{t("Nxënësi / Niveli")}</th>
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
                    <td>{monthLabel(r.period)}</td>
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

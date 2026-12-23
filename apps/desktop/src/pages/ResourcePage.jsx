import { t } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "../services/api";
import ConfirmDialog from "../components/ConfirmDialog";
import DiscountDialog from "../components/DiscountDialog";
import EnrollmentAction from "../components/EnrollmentAction";
import { Messages } from "../components/ListParts";
import StudentLink from "../components/StudentLink";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import { getResources } from "./resources";
import { ResourceEditor } from "../components/ResourceEditor";
import { useShortcut } from "../hooks/useShortcut";

const descriptions = {
  courses: "Kurset, çmimet mujore dhe kohëzgjatja.",
  groups: "Grupet, oraret, instruktorët dhe vendet e lira.",
  enrollments: "Kush ndjek cilin kurs, nga cila datë dhe me çfarë çmimi.",
  users:
    "Administratori i ka të gjitha. Financat: nxënës, fatura, pagesa dhe raporte. Instruktori: vetëm grupet, nxënësit dhe notat e veta.",
};
const instructorDescriptions = {
  courses: "Kurset e shkollës dhe kohëzgjatja.",
  groups: "Grupet tuaja, orari dhe numri i nxënësve.",
  enrollments: "Nxënësit në grupet tuaja dhe periudha e tyre.",
};
export default function ResourcePage({
  kind,
  user,
  navigate,
  context,
  initialStatus,
}) {
  const updates = useSchoolUpdates();
  const config = getResources()[kind],
    canWrite = user.role !== "INSTRUCTOR",
    columns = config.columns.filter((c) => canWrite || !c.office);
  const [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(
      initialStatus ?? (kind === "groups" ? "ACTIVE" : ""),
    ),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [revision, setRevision] = useState(0),
    [editing, setEditing] = useState(null),
    [action, setAction] = useState(null);
  useEffect(() => {
    setPage(1);
    setSearch("");
    setStatus(initialStatus ?? (kind === "groups" ? "ACTIVE" : ""));
  }, [kind, initialStatus]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: String(page),
        search,
        ...(context?.groupId
          ? {
              groupId: context.groupId,
            }
          : {}),
        ...(context?.courseId
          ? {
              courseId: context.courseId,
            }
          : {}),
        ...(status
          ? {
              status,
            }
          : {}),
      });
      setError("");
      api(config.endpoint + "?" + params, {
        signal: controller.signal,
      })
        .then((result) => {
          if (controller.signal.aborted) return;
          // Pas fshirjes faqja e fundit mund të mos ekzistojë më.
          if (page > result.pages) setPage(result.pages);
          else setData(result);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [config.endpoint, page, search, status, revision, updates, context]);
  function saved() {
    setEditing(null);
    setAction(null);
    setNotice(t("Veprimi u krye me sukses."));
    setRevision((v) => v + 1);
    if (kind === "enrollments") {
      window.dispatchEvent(new Event("student-updated"));
      window.dispatchEvent(new Event("billing-updated"));
    }
  }
  async function remove() {
    await api(config.endpoint + "/" + action.row.id, { method: "DELETE" });
    saved();
  }
  useShortcut("n", () => setEditing("new"), canWrite && !editing);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{config.title}</h1>
          <p>{t((canWrite ? descriptions : instructorDescriptions)[kind])}</p>
        </div>
        {canWrite && (
          <button
            className="primary"
            title={t("Shkurtore: N")}
            onClick={() => setEditing("new")}
          >
            <Plus size={18} />
            {t("Shto ")}
            {config.singular}
          </button>
        )}
      </div>
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      {context && (
        <div className="context-filter" role="status">
          {t("Regjistrimet: ")}
          {context.label}
          <button className="text-button" onClick={() => navigate(kind)}>
            {t("Shiko të gjitha")}
          </button>
        </div>
      )}
      <section className="card">
        <div className="table-toolbar">
          <input
            aria-label={t("Kërko")}
            placeholder={
              kind === "enrollments" ? t("Kërko nxënësin…") : t("Kërko…")
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {config.status && (
            <select
              aria-label={t("Filtro statusin")}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("Të gjitha statuset")}</option>
              {config.status.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="table-scroll stacked-table">
          <table className="resource-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.label}>{c.label}</th>
                ))}
                {canWrite && <th>{t("Veprime")}</th>}
              </tr>
            </thead>
            <tbody>
              {data?.items.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.label} data-label={c.label}>
                      {kind === "enrollments" && c.label === t("Nxënësi") ? (
                        <StudentLink id={row.studentId ?? row.student?.id}>
                          {c.render(row)}
                        </StudentLink>
                      ) : ["courses", "groups"].includes(kind) &&
                        c.label ===
                          (kind === "courses" ? t("Kursi") : t("Grupi")) ? (
                        <button
                          className="student-link"
                          title={t("Shiko nxënësit dhe regjistrimet")}
                          onClick={() =>
                            navigate("enrollments", {
                              context: {
                                [kind === "courses" ? "courseId" : "groupId"]:
                                  row.id,
                                label: row.name,
                              },
                            })
                          }
                        >
                          {c.render(row)}
                        </button>
                      ) : (
                        c.render(row)
                      )}
                      {c.discount && canWrite && row.status === "ACTIVE" && (
                        <button
                          className="text-button discount-edit"
                          onClick={() => setAction({ row, kind: "discount" })}
                        >
                          {Number(row.discount) > 0
                            ? t("Ndrysho zbritjen")
                            : t("Shto zbritje")}
                        </button>
                      )}
                    </td>
                  ))}
                  {canWrite && (
                    <td>
                      <div className="row-actions">
                        {config.editable !== false && (
                          <button
                            title={t("Ndrysho")}
                            onClick={() => setEditing(row)}
                          >
                            <Pencil size={16} />
                          </button>
                        )}
                        {config.deletable && user.role === "ADMIN" && (
                          <button
                            title={t("Fshi")}
                            onClick={() =>
                              setAction({
                                row,
                                kind: "delete",
                              })
                            }
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                        {kind === "enrollments" && row.status === "ACTIVE" && (
                          <>
                            <button
                              className="secondary"
                              onClick={() =>
                                setAction({ row, kind: "transfer" })
                              }
                            >
                              {t("Ndërro grupin")}
                            </button>
                            <button
                              className="secondary"
                              onClick={() => setAction({ row, kind: "end" })}
                            >
                              {t("Përfundo")}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data ? (
          <div className="empty">{t("Duke ngarkuar…")}</div>
        ) : !data.items.length ? (
          <div className="empty">
            <p>{t("Nuk u gjetën regjistrime.")}</p>
            {(search || status) && (
              <button
                className="secondary"
                onClick={() => {
                  setSearch("");
                  setStatus("");
                  setPage(1);
                }}
              >
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            )}
          </div>
        ) : null}
        <div className="pagination">
          <span>
            {t("{0} regjistrime · Faqja {1} / {2}", [
              data?.total ?? 0,
              page,
              data?.pages ?? 1,
            ])}
          </span>
          <div>
            <button
              disabled={page <= 1}
              aria-label={t("Faqja e mëparshme")}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              disabled={!data || page >= data.pages}
              aria-label={t("Faqja tjetër")}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      {editing && (
        <ResourceEditor
          key={kind}
          config={config}
          row={editing}
          close={() => setEditing(null)}
          saved={saved}
        />
      )}
      {action?.kind === "delete" && (
        <ConfirmDialog
          title={t("Fshi {0}?", [action.row.name])}
          label={t("Fshi")}
          danger
          run={remove}
          close={() => setAction(null)}
        >
          <p>
            {t(
              "Fshihet vetëm nëse nuk është përdorur ende. Nëse ka regjistrime ose fatura, çaktivizojeni te “Ndrysho”.",
            )}
          </p>
        </ConfirmDialog>
      )}
      {action?.kind === "discount" && (
        <DiscountDialog
          row={action.row}
          name={`${action.row.student.firstName} ${action.row.student.lastName}`}
          close={() => setAction(null)}
          saved={saved}
        />
      )}
      {["end", "transfer"].includes(action?.kind) && (
        <EnrollmentAction
          {...action}
          close={() => setAction(null)}
          saved={saved}
        />
      )}
    </>
  );
}

import { sortLevels } from "../services/levels";
import { t } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { Plus, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "../services/api";
import { Messages } from "../components/ListParts";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import { getResources } from "./resources";
import { ResourceEditor } from "../components/ResourceEditor";
import { useShortcut } from "../hooks/useShortcut";

const descriptions = {
  courses:
    "Dy nivelet e shkollës. Çmimi vlen për regjistrimet e reja; nxënësit ekzistues e mbajnë çmimin e vet.",
  users:
    "Administratori i ka të gjitha. Financat: nxënës, fatura, pagesa dhe raporte.",
};
export default function ResourcePage({ kind, user }) {
  const updates = useSchoolUpdates();
  const config = getResources()[kind],
    canWrite = user.role !== "INSTRUCTOR",
    columns = config.columns;
  const [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [revision, setRevision] = useState(0),
    [editing, setEditing] = useState(null);
  useEffect(() => {
    setPage(1);
    setSearch("");
  }, [kind]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: String(page),
        search,
        // Vetëm nivelet në përdorim; kurset e vjetra janë historik.
        ...(config.fixed ? { status: "ACTIVE" } : {}),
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
  }, [config.endpoint, config.fixed, page, search, revision, updates]);
  function saved() {
    setEditing(null);
    setNotice(t("Veprimi u krye me sukses."));
    setRevision((v) => v + 1);
  }
  const canAdd = canWrite && !config.fixed;
  useShortcut("n", () => setEditing("new"), canAdd && !editing);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{config.title}</h1>
          <p>{t(descriptions[kind])}</p>
        </div>
        {canAdd && (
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
      <section className="card">
        {!config.fixed && (
          <div className="table-toolbar">
            <input
              aria-label={t("Kërko")}
              placeholder={t("Kërko…")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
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
              {(config.fixed && data
                ? sortLevels(data.items)
                : data?.items
              )?.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.label} data-label={c.label}>
                      {c.render(row)}
                    </td>
                  ))}
                  {canWrite && (
                    <td>
                      <div className="row-actions">
                        <button
                          title={t("Ndrysho")}
                          onClick={() => setEditing(row)}
                        >
                          <Pencil size={16} />
                        </button>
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
            {search && (
              <button
                className="secondary"
                onClick={() => {
                  setSearch("");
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
    </>
  );
}

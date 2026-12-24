import { t, tm } from "../services/i18n.js";
import StudentHistory from "../components/StudentHistory";
import StudentModal from "../components/StudentModal";
import StudentLink from "../components/StudentLink";
import { ResourceEditor } from "../components/ResourceEditor";
import { getResources } from "./resources";
import {
  rememberedFilters,
  useRememberFilters,
} from "../hooks/useRememberedFilters";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { api } from "../services/api";
import { date, dateTime } from "../services/format";
import ConfirmDialog from "../components/ConfirmDialog";
import ActionMenu from "../components/ActionMenu";
import Badge from "../components/Badge";
import SortableHeader from "../components/SortableHeader";
import Lookup from "../components/Lookup";
import StudentNoteDialog from "../components/StudentNoteDialog";
import EndEnrollmentDialog from "../components/EndEnrollmentDialog";
import { useShortcut } from "../hooks/useShortcut";
export default function StudentsPage({
  user,
  initialStatus = "",
  initialSearch = "",
  initialFilter = "",
  initialCreate = false,
}) {
  const updates = useSchoolUpdates();
  const [saved] = useState(() =>
    rememberedFilters(
      "students",
      !initialStatus && !initialSearch && !initialFilter && !initialCreate,
    ),
  );
  const [data, setData] = useState(null),
    [search, setSearch] = useState(saved.search ?? initialSearch),
    [query, setQuery] = useState(saved.search ?? initialSearch),
    [status, setStatus] = useState(saved.status ?? initialStatus),
    [sort, setSort] = useState(saved.sort ?? "newest"),
    [filter, setFilter] = useState(saved.filter ?? initialFilter),
    [courseId, setCourseId] = useState(saved.courseId ?? ""),
    [groupId, setGroupId] = useState(saved.groupId ?? ""),
    [page, setPage] = useState(1),
    [editing, setEditing] = useState(initialCreate ? "new" : null),
    [enrolling, setEnrolling] = useState(null),
    [ending, setEnding] = useState(null),
    [noting, setNoting] = useState(null),
    [history, setHistory] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [revision, setRevision] = useState(0),
    [deleting, setDeleting] = useState(null);
  useRememberFilters("students", {
    search,
    status,
    sort,
    filter,
    courseId,
    groupId,
  });
  const advancedCount = [
    status,
    courseId,
    groupId,
    filter && !["debt", "noGroup"].includes(filter),
  ].filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(advancedCount > 0);
  const filtered = Boolean(query || status || filter || courseId || groupId);
  function clearFilters() {
    setFilter("");
    setStatus("");
    setSearch("");
    setQuery("");
    setCourseId("");
    setGroupId("");
    setPage(1);
  }
  const previousSort = useRef(sort);
  const previousUpdates = useRef(updates);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    const sorting = previousSort.current !== sort;
    previousSort.current = sort;
    // Rifreskimi nga një ndryshim tjetër nuk e zbraz listën.
    const refreshing = previousUpdates.current !== updates;
    previousUpdates.current = updates;
    if (!sorting && !refreshing) setData(null);
    api(
      `/students?${new URLSearchParams({
        search: query,
        status,
        sort,
        ...(filter ? { filter } : {}),
        ...(courseId ? { courseId } : {}),
        ...(groupId ? { groupId } : {}),
        page: String(page),
      })}`.replace("status=&", ""),
      {
        signal: controller.signal,
      },
    )
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [query, status, sort, page, revision, updates, filter, courseId, groupId]);
  async function remove() {
    await api(`/students/${deleting.id}`, { method: "DELETE" });
    setNotice(t("Nxënësi u fshi me sukses."));
    setPage(1);
    setRevision((v) => v + 1);
  }
  const canWrite = user.role !== "INSTRUCTOR";
  const columns = [
    ["firstName", "Nxënësi"],
    ["birthDate", "Datëlindja"],
    ["parentName", "Prindi / Kujdestari"],
    ["parentPhone", "Telefoni"],
    ["group", "Grupi"],
    ["status", "Statusi"],
  ];
  const [sortKey, sortDirection] = sort.split(":");
  function sortColumn(key) {
    setSort(
      `${key}:${sortKey === key && sortDirection === "asc" ? "desc" : "asc"}`,
    );
    setPage(1);
  }
  const filterButtons = (options) =>
    options.map(([value, label]) => (
      <button
        key={value}
        className="secondary"
        aria-pressed={filter === value}
        onClick={() => {
          setFilter(filter === value ? "" : value);
          setPage(1);
        }}
      >
        {t(label)}
      </button>
    ));
  useShortcut("n", () => setEditing("new"), canWrite && !editing);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Nxënësit")}</h1>
          <p>
            {canWrite
              ? t(
                  "Të dhënat dhe kontaktet e çdo nxënësi, gjithmonë pranë jush.",
                )
              : t("Nxënësit e grupeve tuaja dhe kontakti i prindit.")}
          </p>
        </div>
      </div>
      {error && (
        <div className="error" role="alert">
          {tm(error)}
          <button onClick={() => setRevision((v) => v + 1)}>
            {t("Provo përsëri")}
          </button>
        </div>
      )}
      {notice && (
        <div className="success" role="status">
          <CheckCircle2 size={17} />
          {tm(notice)}
          <button onClick={() => setNotice("")}>×</button>
        </div>
      )}
      <section className="card student-table">
        <div className="table-toolbar">
          <div className="search">
            <Search size={18} />
            <input
              aria-label={t("Kërko nxënës")}
              placeholder={t("Kërko emër, prind ose telefon…")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="button-row student-quick-filters">
            {filterButtons([
              ...(canWrite
                ? [
                    ["debt", "Me borxh"],
                    ["noGroup", "Pa grup"],
                  ]
                : []),
            ])}
            <button
              className="secondary"
              aria-expanded={showFilters}
              aria-controls="student-filters"
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              {t("Filtra")}
              {advancedCount > 0 && ` (${advancedCount})`}
            </button>
            {filtered && (
              <button className="text-button" onClick={clearFilters}>
                {t("Pastro filtrat")}
              </button>
            )}
          </div>
        </div>
        {showFilters && (
          <div className="student-filters" id="student-filters">
            <div className="button-row">
              {filterButtons([
                ["recent", "Nxënës të rinj (30 ditë)"],
                ...(canWrite ? [["incompletePhone", "Telefon i paplotë"]] : []),
                ["endingSoon", "Regjistrime që përfundojnë"],
              ])}
            </div>
            {filter === "endingSoon" && (
              <p className="muted">
                {t(
                  "Ky filtër shfaq vetëm regjistrimet që përfundojnë brenda 30 ditëve. Nxënësit pa datë përfundimi gjenden te “Të gjithë” ose “Nxënës të rinj (30 ditë)”.",
                )}
              </p>
            )}
            <div className="form-grid">
              <Lookup
                endpoint="/courses"
                label={t("Sipas kursit")}
                alwaysSearch
                value={courseId}
                onChange={(id) => {
                  setCourseId(id);
                  setGroupId("");
                  setPage(1);
                }}
              />
              <Lookup
                key={courseId}
                endpoint={`/groups${courseId ? `?courseId=${courseId}` : ""}`}
                label={t("Sipas grupit")}
                alwaysSearch
                value={groupId}
                onChange={(id) => {
                  setGroupId(id);
                  setPage(1);
                }}
              />
            </div>
            <div className="button-row">
              <select
                aria-label={t("Filtro statusin")}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t("Të gjithë statuset")}</option>
                <option value="ACTIVE">{t("Aktivë")}</option>
                <option value="INACTIVE">{t("Joaktivë")}</option>
              </select>
              <select
                aria-label={t("Rendit nxënësit")}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="newest">{t("Më të rinjtë")}</option>
                <option value="oldest">{t("Më të vjetrit")}</option>
                {sort.includes(":") && (
                  <option value={sort}>
                    {t(columns.find(([key]) => key === sortKey)?.[1])}{" "}
                    {sortDirection === "asc" ? "↑" : "↓"}
                  </option>
                )}
              </select>
            </div>
          </div>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <SortableHeader
                    key={key}
                    column={key}
                    label={t(label)}
                    sort={{ key: sortKey, direction: sortDirection }}
                    onSort={sortColumn}
                  />
                ))}
                {canWrite && <th>{t("Shënim")}</th>}
                <th>{t("Veprime")}</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="name-cell">
                      <div className="student-avatar">
                        {s.firstName[0]}
                        {s.lastName[0]}
                      </div>
                      <div>
                        <StudentLink id={s.id}>
                          <strong>
                            {s.firstName} {s.lastName}
                          </strong>
                        </StudentLink>
                        {s.createdAt && (
                          <small>
                            {t("Regjistruar {0}", [dateTime(s.createdAt)])}
                          </small>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>{date(s.birthDate)}</td>
                  <td>{s.parentName}</td>
                  <td>{s.parentPhone}</td>
                  <td className="student-groups">
                    {s.enrollments?.length ? (
                      s.enrollments.map((e) => (
                        <div key={e.id} title={e.group.name}>
                          {e.group.name}
                        </div>
                      ))
                    ) : (
                      <>
                        <span>{t("Pa grup")}</span>
                        {canWrite && (
                          <button
                            className="secondary"
                            onClick={() => setEnrolling(s)}
                          >
                            {t("Regjistro në grup")}
                          </button>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    <Badge status={s.status} />
                  </td>
                  {canWrite && (
                    <td className="student-note">
                      <button
                        title={s.notes || undefined}
                        aria-label={t("Shënim për {0}", [
                          `${s.firstName} ${s.lastName}`,
                        ])}
                        onClick={() => setNoting(s)}
                      >
                        {s.notes || t("Shto shënim")}
                      </button>
                    </td>
                  )}
                  <td>
                    <div className="row-actions">
                      <StudentLink id={s.id}>
                        {canWrite ? t("Profili / Pagesat") : t("Profili")}
                      </StudentLink>
                      {canWrite && (
                        <ActionMenu
                          label={t("Veprime për {0}", [
                            `${s.firstName} ${s.lastName}`,
                          ])}
                          items={[
                            {
                              label: t("Ndrysho të dhënat"),
                              run: () => setEditing(s),
                            },
                            {
                              label: t("Historiku i nxënësit"),
                              run: () => setHistory(s),
                            },
                            ...(s.enrollments ?? []).map((e) => ({
                              key: e.id,
                              label: t("Largo nga {0}", [e.group.name]),
                              run: () =>
                                setEnding({
                                  enrollment: e,
                                  name: `${s.firstName} ${s.lastName}`,
                                }),
                            })),
                            user.role === "ADMIN" && {
                              label: t("Fshi nxënësin"),
                              danger: true,
                              run: () => setDeleting(s),
                            },
                          ]}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data && !error && (
          <div className="empty">{t("Duke ngarkuar nxënësit…")}</div>
        )}
        {data && !data.items.length && (
          <div className="empty">
            <Users size={34} />
            <h3>{t("Nuk u gjetën nxënës")}</h3>
            <p>
              {filtered
                ? t("Provoni një kërkim ose filtër tjetër.")
                : canWrite
                  ? t("Regjistroni nxënësin e parë për të filluar.")
                  : t("Zyra i cakton nxënësit në grupet tuaja.")}
            </p>
            {filtered ? (
              <button className="secondary" onClick={clearFilters}>
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            ) : (
              canWrite && (
                <button className="primary" onClick={() => setEditing("new")}>
                  <Plus size={16} />
                  {t("Shto nxënësin e parë")}
                </button>
              )
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {t("{0} nxënës · Faqja {1} nga {2}", [
              data?.total ?? 0,
              page,
              data?.pages ?? 1,
            ])}
          </span>
          <div>
            <button
              aria-label={t("Faqja e mëparshme")}
              disabled={page <= 1 || !data}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              aria-label={t("Faqja tjetër")}
              disabled={!data || page >= data.pages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      {history && (
        <StudentHistory
          canManageEnrollments={canWrite}
          canManageTasks={user.role === "ADMIN"}
          id={history.id}
          name={`${history.firstName} ${history.lastName}`}
          close={() => setHistory(null)}
        />
      )}
      {enrolling && (
        <ResourceEditor
          config={getResources().enrollments}
          row="new"
          initialValues={{ studentId: enrolling.id }}
          initialLabels={{
            studentId: `${enrolling.firstName} ${enrolling.lastName}`,
          }}
          close={() => setEnrolling(null)}
          saved={() => {
            setEnrolling(null);
            setNotice(t("Të dhënat u ruajtën me sukses."));
            window.dispatchEvent(new Event("student-updated"));
          }}
        />
      )}
      {noting && (
        <StudentNoteDialog
          student={noting}
          close={() => setNoting(null)}
          saved={() => {
            setNoting(null);
            setNotice(t("Shënimi u ruajt."));
            setRevision((v) => v + 1);
          }}
        />
      )}
      {ending && (
        <EndEnrollmentDialog
          {...ending}
          close={() => setEnding(null)}
          saved={() => {
            setEnding(null);
            setRevision((v) => v + 1);
          }}
        />
      )}
      {editing && (
        <StudentModal
          user={user}
          student={editing}
          readOnly={!canWrite}
          close={() => setEditing(null)}
          saved={(savedStudent) => {
            const isNew = editing === "new";
            setEditing(null);
            if (isNew) {
              setFilter("");
              setStatus("");
              setSearch("");
              setQuery("");
              setCourseId("");
              setGroupId("");
              setSort("newest");
              setPage(1);
            }
            setNotice(
              isNew
                ? t("Nxënësi {0} u regjistrua. Shfaqen nxënësit më të rinj.", [
                    `${savedStudent.firstName} ${savedStudent.lastName}`,
                  ])
                : t("Të dhënat u ruajtën me sukses."),
            );
            setRevision((v) => v + 1);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t("Fshi nxënësin?")}
          label={t("Fshi nxënësin")}
          danger
          run={remove}
          close={() => setDeleting(null)}
        >
          <p>
            {t(
              "Regjistrimi i {0} do të fshihet përgjithmonë. Ky veprim nuk mund të zhbëhet.",
              [`${deleting.firstName} ${deleting.lastName}`],
            )}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

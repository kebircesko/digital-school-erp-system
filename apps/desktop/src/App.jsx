import { useRemoteChanges } from "./hooks/useRemoteChanges";
import { t, tm } from "./services/i18n.js";
import LanguageSelector, { useLanguage } from "./components/LanguageSelector";
import PdfWorkspace from "./components/PdfWorkspace";
import QuickAccess from "./components/QuickAccess";
import Chatbot from "./components/Chatbot";
import DesktopUpdates from "./components/DesktopUpdates";
import ResourcePage from "./pages/ResourcePage";
import InvoiceWorkspace from "./pages/InvoiceWorkspace";
import Reports from "./pages/Reports";
import Debts from "./pages/Debts";
import Admin from "./pages/Admin";
import AdminTasks from "./components/AdminTasks";
import DataQuality from "./pages/DataQuality";
import CashClose from "./pages/CashClose";
import Grades from "./pages/Grades";
import Schedule from "./pages/Schedule";
import AccountSettings from "./components/AccountSettings";
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Receipt,
  ChartNoAxesCombined,
  Database,
  History,
  UserCog,
  HandCoins,
  Bell,
  ArrowLeft,
  GraduationCap,
  CalendarClock,
  Settings,
  ChevronDown,
  Search,
  Menu,
} from "lucide-react";
import ErrorBoundary from "./components/ErrorBoundary";
import ActionMenu from "./components/ActionMenu";
import CommandPalette from "./components/CommandPalette";
import Login from "./pages/Login";
import DashboardPage from "./pages/Dashboard";
import StudentsPage from "./pages/Students";
import Brand from "./components/Brand";
import StudentWorkspace from "./components/StudentWorkspace";
import { useEffect, useLayoutEffect, useState } from "react";
import { LayoutDashboard, Users, LogOut } from "lucide-react";
import { api, setToken, hasSession } from "./services/api";
const roleLabel = {
  get ADMIN() {
    return t("Administrator");
  },
  get FINANCE() {
    return t("Financat");
  },
  get INSTRUCTOR() {
    return t("Instruktor");
  },
};
const SECTION_PAGES = {
  teaching: ["courses", "groups", "enrollments", "schedule", "grades"],
  admin: ["cash-close", "data-quality", "tasks", "users", "audit", "backups"],
};
const RESOURCE_PAGES = ["courses", "groups", "enrollments", "users"];
const PAGES = {
  dashboard: ({
    user,
    navigate,
    route,
    reminders,
    openReview,
    openSettings,
  }) => (
    <DashboardPage
      user={user}
      invoiceReminders={reminders}
      openReview={openReview}
      openSettings={openSettings}
      navigate={navigate}
      focusPayments={route.focusPayments}
    />
  ),
  students: ({ user, route, routes }) => (
    <StudentsPage
      key={routes.length}
      user={user}
      initialStatus={route.status}
      initialFilter={route.filter}
      initialSearch={route.search}
      initialCreate={route.create}
    />
  ),
  tasks: ({ user }) =>
    user.role === "ADMIN" ? (
      <>
        <div className="page-heading">
          <div>
            <h1>{t("Detyrat")}</h1>
            <p>{t("Punët dhe rikujtimet që duhen përfunduar.")}</p>
          </div>
        </div>
        <AdminTasks />
      </>
    ) : undefined,
  "data-quality": ({ user, navigate }) =>
    user.role !== "INSTRUCTOR" ? (
      <DataQuality navigate={navigate} />
    ) : undefined,
  "cash-close": ({ user }) =>
    user.role !== "INSTRUCTOR" ? <CashClose /> : undefined,
  grades: ({ user }) => <Grades user={user} />,
  schedule: () => <Schedule />,
  invoices: ({ user, route, routes }) => (
    <InvoiceWorkspace
      key={routes.length}
      user={user}
      initialView={route.view ?? "list"}
      initialPeriod={route.period}
      initialSearch={route.search}
      initialStatus={route.status}
    />
  ),
};
function renderPage(context) {
  const { page, route, routes, user, navigate } = context;
  if (RESOURCE_PAGES.includes(page))
    return (
      <ResourcePage
        key={`${page}:${routes.length}`}
        kind={page}
        user={user}
        navigate={navigate}
        context={route.context}
        initialStatus={route.status}
      />
    );
  if (page === "debts")
    return (
      <Debts key={routes.length} user={user} initialStatus={route.status} />
    );
  if (page === "financial")
    return <Reports key={routes.length} initialPreset={route.preset} />;
  const element = Object.hasOwn(PAGES, page) ? PAGES[page](context) : undefined;
  return element === undefined ? <Admin key={page} kind={page} /> : element;
}

export default function App() {
  useLanguage();
  const [checkingSession, setCheckingSession] = useState(hasSession),
    [sessionError, setSessionError] = useState(""),
    [sessionAttempt, setSessionAttempt] = useState(0);
  const [account, setAccount] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [opened, setOpened] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("nav-opened")) ?? [];
    } catch {
      return [];
    }
  });
  function toggleSection(id) {
    setOpened((previous) => {
      const next = previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id];
      localStorage.setItem("nav-opened", JSON.stringify(next));
      return next;
    });
  }
  const [user, setUser] = useState(null),
    [routes, setRoutes] = useState([
      {
        page: "dashboard",
      },
    ]),
    [dark, setDark] = useState(localStorage.getItem("theme") === "dark"),
    [message, setMessage] = useState(""),
    [notice, setNotice] = useState(""),
    [offline, setOffline] = useState(false),
    [reminders, setReminders] = useState(null),
    [paymentReminders, setPaymentReminders] = useState(null);
  useEffect(() => {
    setRoutes([
      {
        page: "dashboard",
      },
    ]);
  }, [user]);
  // Kur hapet një faqe, hapet edhe menyja e saj; pastaj mund të mbyllet lirisht.
  const currentPage = routes.at(-1).page;
  useEffect(() => {
    const section = Object.keys(SECTION_PAGES).find((id) =>
      SECTION_PAGES[id].includes(currentPage),
    );
    if (section)
      setOpened((previous) =>
        previous.includes(section) ? previous : [...previous, section],
      );
  }, [currentPage]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const expired = () => {
      setToken(null);
      setUser(null);
      setMessage(t("Sesioni ka skaduar. Kyçuni përsëri."));
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  useEffect(() => {
    const changed = (event) => setOffline(!event.detail);
    window.addEventListener("api-connection", changed);
    return () => window.removeEventListener("api-connection", changed);
  }, []);
  useEffect(() => {
    if (!hasSession()) {
      setCheckingSession(false);
      return;
    }
    const controller = new AbortController();
    setCheckingSession(true);
    setSessionError("");
    api("/auth/me", {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) setUser(value);
      })
      .catch((error) => {
        if (!controller.signal.aborted && hasSession())
          setSessionError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCheckingSession(false);
      });
    return () => controller.abort();
  }, [sessionAttempt]);
  useEffect(() => {
    if (!user || user.role === "INSTRUCTOR") {
      setReminders(null);
      setPaymentReminders(null);
      return;
    }
    const controller = new AbortController();
    const load = () =>
      Promise.allSettled([
        api("/invoice-review/reminders", {
          signal: controller.signal,
        })
          .then((r) => {
            if (!controller.signal.aborted) setReminders(r);
          })
          .catch(() => {}),
        api("/dashboard/payment-reminders", {
          signal: controller.signal,
        })
          .then((r) => {
            if (!controller.signal.aborted) setPaymentReminders(r);
          })
          .catch(() => {}),
      ]);
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("billing-updated", load);
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("billing-updated", load);
      window.removeEventListener("focus", load);
    };
  }, [user]);
  useRemoteChanges(user?.id);
  const route = routes.at(-1);
  const page = route.page;
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [route]);
  function navigate(nextPage, options = {}) {
    setMenuOpen(false);
    setNotice("");
    setRoutes((previous) => [
      ...previous,
      {
        page: nextPage,
        ...options,
      },
    ]);
  }
  function openReview() {
    const period = reminders?.current.count
      ? reminders.current.period
      : reminders?.next.count
        ? reminders.next.period
        : undefined;
    navigate("invoices", {
      view: "review",
      period,
    });
  }
  async function logout() {
    try {
      await api("/auth/logout", {
        method: "POST",
      });
      localStorage.removeItem("student-draft");
      sessionStorage.clear();
      setToken(null);
      setUser(null);
    } catch (e) {
      setMessage(e.message);
    }
  }
  if (checkingSession || (!user && sessionError && hasSession()))
    return (
      <div className="session-check">
        <section className="card">
          <LanguageSelector />
          <h2>
            {checkingSession
              ? t("Duke kontrolluar sesionin…")
              : t("Nuk u lidhëm me serverin")}
          </h2>
          <p role={checkingSession ? "status" : "alert"}>
            {checkingSession ? t("Ju lutemi prisni.") : tm(sessionError)}
          </p>
          {!checkingSession && (
            <div className="modal-actions">
              <button
                className="secondary"
                onClick={() => {
                  setToken(null);
                  setSessionError("");
                }}
              >
                {t("Kthehu te kyçja")}
              </button>
              <button
                className="primary"
                onClick={() => setSessionAttempt((v) => v + 1)}
              >
                {t("Riprovo lidhjen")}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  if (!user) return <Login message={message} onLogin={setUser} />;
  const navigation = [
    {
      id: "dashboard",
      label: t("Përmbledhja"),
      icon: LayoutDashboard,
    },
    {
      id: "students",
      label: t("Nxënësit"),
      icon: Users,
    },
    {
      id: "courses",
      label: t("Kurset"),
      icon: BookOpen,
    },
    {
      id: "groups",
      label: t("Grupet"),
      icon: CalendarDays,
    },
    {
      id: "enrollments",
      label: t("Regjistrimet"),
      icon: ClipboardList,
    },
    {
      id: "schedule",
      label: t("Orari"),
      icon: CalendarClock,
    },
    {
      id: "grades",
      label: t("Notat"),
      icon: GraduationCap,
    },
    ...(user.role !== "INSTRUCTOR"
      ? [
          {
            id: "invoices",
            label: t("Faturat"),
            icon: Receipt,
          },
          {
            id: "debts",
            label: t("Borxhet"),
            icon: HandCoins,
          },
          {
            id: "financial",
            label: t("Raportet"),
            icon: ChartNoAxesCombined,
          },
          {
            id: "data-quality",
            label: t("Kontrolli i të dhënave"),
            icon: ClipboardList,
          },
          { id: "cash-close", label: t("Mbyllja e arkës"), icon: HandCoins },
        ]
      : []),
    ...(user.role === "ADMIN"
      ? [
          {
            id: "users",
            label: t("Përdoruesit"),
            icon: UserCog,
          },
          {
            id: "audit",
            label: t("Historiku"),
            icon: History,
          },
          {
            id: "backups",
            label: t("Backup"),
            icon: Database,
          },
          { id: "tasks", label: t("Detyrat"), icon: Bell },
        ]
      : []),
  ];
  const paymentCount = paymentReminders
    ? paymentReminders.upcoming.total + paymentReminders.overdue.total
    : 0;
  const alertCount = paymentCount + (reminders?.total ?? 0);
  // Numri te zilja tregon vetëm vonesat; të tjerat janë brenda menysë.
  const overdueCount = paymentReminders?.overdue.total ?? 0;
  const instructor = user.role === "INSTRUCTOR";
  const navSections = [
    {
      id: "daily",
      ids: instructor
        ? ["dashboard", "students", "schedule", "grades"]
        : ["dashboard", "students", "invoices", "debts", "financial"],
    },
    {
      id: "teaching",
      label: t("Mësimi"),
      ids: instructor
        ? ["courses", "groups", "enrollments"]
        : SECTION_PAGES.teaching,
    },
    {
      id: "admin",
      label: t("Administrimi"),
      ids: SECTION_PAGES.admin,
    },
  ];
  const currentSection = navSections.find((section) =>
    section.ids.includes(page),
  );
  return (
    <PdfWorkspace>
      <StudentWorkspace user={user}>
        <CommandPalette
          user={user}
          navigation={navigation}
          navigate={navigate}
        />
        <div className="app-shell">
          <aside className={`sidebar${menuOpen ? " menu-open" : ""}`}>
            <Brand />
            <div className="workspace">{t("HAPËSIRA E SHKOLLËS")}</div>
            <nav>
              {navSections.map((section) => {
                const items = navigation.filter((item) =>
                  section.ids.includes(item.id),
                );
                if (!items.length) return null;
                const open = !section.label || opened.includes(section.id);
                return (
                  <div
                    key={section.id}
                    className={`nav-section${open ? " open" : ""}`}
                  >
                    {section.label && (
                      <button
                        type="button"
                        className="nav-section-title"
                        aria-expanded={open}
                        onClick={() => toggleSection(section.id)}
                      >
                        {section.label}
                        <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    )}
                    {open &&
                      items.map((item) => (
                        <button
                          key={item.id}
                          className={page === item.id ? "selected" : ""}
                          aria-current={page === item.id ? "page" : undefined}
                          onClick={() => navigate(item.id)}
                        >
                          <item.icon size={20} />
                          {item.label}
                        </button>
                      ))}
                  </div>
                );
              })}
            </nav>
            <div className="profile">
              <div className="avatar">{user.name.slice(0, 1)}</div>
              <div>
                <strong>{user.name}</strong>
                <small>{roleLabel[user.role]}</small>
              </div>
              <button
                title={t("Llogaria ime")}
                aria-label={t("Llogaria ime")}
                onClick={() => setAccount(true)}
              >
                <Settings size={18} />
              </button>
              <button title={t("Çkyçu")} onClick={logout}>
                <LogOut size={18} />
              </button>
            </div>
          </aside>
          {menuOpen && (
            <div
              className="menu-backdrop"
              aria-hidden="true"
              onClick={() => setMenuOpen(false)}
            />
          )}
          <div className="main-area">
            <header>
              <button
                type="button"
                className="icon-button menu-toggle"
                aria-label={t("Menyja")}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <Menu size={20} />
              </button>
              {routes.length > 1 && (
                <button
                  type="button"
                  className="icon-button back-button"
                  title={t("Kthehu")}
                  aria-label={t("Kthehu")}
                  onClick={() => setRoutes((previous) => previous.slice(0, -1))}
                >
                  <ArrowLeft size={18} />
                </button>
              )}
              <div className="header-title">
                <span className="breadcrumb">
                  {t("Shkolla Digjitale")}
                  <span>/</span>
                  {currentSection?.label && (
                    <>
                      {currentSection.label}
                      <span>/</span>
                    </>
                  )}
                </span>
                <strong>
                  {navigation.find((item) => item.id === page)?.label}
                </strong>
              </div>
              <div className="header-tools">
                <button
                  type="button"
                  className="palette-trigger"
                  onClick={() =>
                    window.dispatchEvent(new Event("open-command-palette"))
                  }
                >
                  <Search size={16} aria-hidden="true" />
                  <span className="label-text">{t("Kërko kudo…")}</span>
                  <kbd>Ctrl K</kbd>
                </button>
                <DesktopUpdates />
                {user.role !== "INSTRUCTOR" && <Chatbot key={user.id} />}
                {alertCount > 0 && (
                  <ActionMenu
                    className="billing-alert"
                    label={t("Njoftimet ({0} me vonesë)", [overdueCount])}
                    trigger={
                      <>
                        <Bell size={18} aria-hidden="true" />
                        {overdueCount > 0 && overdueCount}
                      </>
                    }
                    items={[
                      paymentCount > 0 && {
                        key: "payments",
                        label: t(
                          "Pagesat: {0} me vonesë, {1} me afat brenda 7 ditëve",
                          [
                            paymentReminders.overdue.total,
                            paymentReminders.upcoming.total,
                          ],
                        ),
                        run: () =>
                          navigate("dashboard", { focusPayments: true }),
                      },
                      reminders?.total > 0 && {
                        key: "invoices",
                        label: t(
                          user.role === "ADMIN"
                            ? "{0} fatura për të përgatitur"
                            : "{0} fatura në pritje të adminit",
                          [reminders.total],
                        ),
                        run: openReview,
                      },
                    ]}
                  />
                )}
                {offline && (
                  <span className="connection offline" role="status">
                    <i />
                    {t("Pa lidhje me serverin")}
                  </span>
                )}
                <QuickAccess
                  user={user}
                  navigate={navigate}
                  notify={setNotice}
                  showSearch={false}
                />
              </div>
            </header>
            <main>
              {message && (
                <div role="alert" className="error">
                  {tm(message)}
                  <button onClick={() => setMessage("")}>×</button>
                </div>
              )}
              {notice && (
                <div role="status" className="success">
                  {notice}
                  <button onClick={() => setNotice("")}>×</button>
                </div>
              )}
              <ErrorBoundary key={routes.length}>
                {renderPage({
                  page,
                  route,
                  routes,
                  user,
                  navigate,
                  reminders,
                  openReview,
                  openSettings: () => setAccount(true),
                })}
              </ErrorBoundary>
            </main>
            <footer>
              {t("Shkolla Digjitale Prizren")}{" "}
              <span>{t("Platforma e menaxhimit · ERP")}</span>
            </footer>
          </div>
        </div>
        {account && (
          <AccountSettings
            user={user}
            close={() => setAccount(false)}
            updated={setUser}
            dark={dark}
            setDark={setDark}
          />
        )}
      </StudentWorkspace>
    </PdfWorkspace>
  );
}

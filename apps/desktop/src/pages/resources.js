import { t } from "../services/i18n.js";
import { calendarDay, euro } from "../services/format";
import { pill } from "../components/Pill";
export function getResources() {
  return {
    courses: {
      title: t("Nivelet dhe çmimet"),
      singular: t("nivel"),
      endpoint: "/courses",
      fixed: true,
      fields: [
        { key: "name", label: t("Emri i nivelit") },
        { key: "monthlyPrice", label: t("Çmimi mujor EUR"), type: "money" },
      ],
      // Fushat që nuk preken këtu, por i kërkon serveri.
      keep: ["description", "durationMonths", "status"],
      columns: [
        { label: t("Niveli"), render: (r) => r.name },
        { label: t("Çmimi mujor"), render: (r) => euro(r.monthlyPrice) },
      ],
    },
    enrollments: {
      title: t("Regjistrimet"),
      singular: t("regjistrim"),
      endpoint: "/enrollments",
      fields: [
        {
          key: "studentId",
          label: t("Nxënësi"),
          endpoint: "/students?status=ACTIVE",
          initialLabel: (r) =>
            r.student ? `${r.student.firstName} ${r.student.lastName}` : "",
        },
        {
          key: "groupId",
          label: t("Niveli"),
          type: "level",
          // Çmimi i nivelit vendoset vetë; mund të ndryshohet më poshtë.
          onSelect: (group) =>
            group?.course?.monthlyPrice === undefined
              ? {}
              : { monthlyPrice: Number(group.course.monthlyPrice).toFixed(2) },
        },
        {
          key: "startDate",
          label: t("Data e fillimit"),
          type: "date",
          default: calendarDay(),
        },
        {
          key: "endDate",
          label: t("Data e përfundimit"),
          type: "date",
          required: false,
        },
        {
          key: "monthlyPrice",
          label: t("Çmimi individual mujor EUR"),
          type: "money",
          default: "0.00",
        },
        {
          key: "discount",
          label: t("Zbritja mujore EUR"),
          type: "money",
          default: "0.00",
        },
        { key: "discountMonths", type: "discountMonths", default: "" },
        {
          key: "offer",
          label: t("Oferta / Shënime"),
          required: false,
          default: "",
        },
      ],
      columns: [],
    },
    users: {
      title: t("Përdoruesit"),
      singular: t("përdorues"),
      endpoint: "/users",
      fields: [
        {
          key: "name",
          label: t("Emri"),
        },
        {
          key: "email",
          label: t("Emaili"),
          type: "email",
        },
        {
          key: "password",
          label: t("Fjalëkalimi (minimum 12 karaktere)"),
          editLabel: t("Fjalëkalim i ri (lëre bosh për ta mbajtur të vjetrin)"),
          type: "password",
          required: "new",
        },
        {
          key: "role",
          label: t("Roli"),
          type: "select",
          options: [
            ["ADMIN", t("Administrator")],
            ["FINANCE", t("Financat")],
          ],
          default: "FINANCE",
        },
        {
          key: "active",
          label: t("Llogari aktive"),
          type: "checkbox",
          default: true,
        },
        {
          key: "resetTwoFactor",
          label: t("Rivendos 2FA (nëse përdoruesi e ka humbur telefonin)"),
          type: "checkbox",
          default: false,
          editOnly: true,
        },
      ],
      columns: [
        {
          label: t("Emri"),
          render: (r) => r.name,
        },
        {
          label: t("Emaili"),
          render: (r) => r.email,
        },
        {
          label: t("Roli"),
          render: (r) =>
            pill(
              {
                ADMIN: t("Administrator"),
                FINANCE: t("Financat"),
                INSTRUCTOR: t("Instruktor"),
              }[r.role],
              { ADMIN: "info", FINANCE: "warning", INSTRUCTOR: "neutral" }[
                r.role
              ],
            ),
        },
        {
          label: t("Statusi"),
          render: (r) =>
            !r.active
              ? pill(t("Joaktiv"), "neutral")
              : r.lockedUntil && new Date(r.lockedUntil) > new Date()
                ? pill(t("I bllokuar përkohësisht"), "danger")
                : pill(t("Aktiv"), "success"),
        },
        {
          label: t("2FA"),
          render: (r) =>
            r.totpEnabled ? pill(t("Po"), "success") : pill(t("Jo"), "neutral"),
        },
      ],
    },
  };
}

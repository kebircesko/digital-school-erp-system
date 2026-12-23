import { t } from "../services/i18n.js";
import { calendarDay, date, dateTime, euro } from "../services/format";
import { pill, capacity, enrollmentPrice, twoLines } from "../components/Pill";
export function getResources() {
  const status = {
    key: "status",
    label: t("Statusi"),
    type: "select",
    options: [
      ["ACTIVE", t("Aktiv")],
      ["INACTIVE", t("Joaktiv")],
    ],
    default: "ACTIVE",
  };
  return {
    courses: {
      title: t("Kurset"),
      singular: t("kurs"),
      endpoint: "/courses",
      status: [
        ["ACTIVE", t("Aktivë")],
        ["INACTIVE", t("Joaktivë")],
      ],
      deletable: true,
      fields: [
        {
          key: "name",
          label: t("Emri i kursit"),
        },
        {
          key: "description",
          label: t("Përshkrimi"),
          type: "textarea",
          required: false,
          default: "",
        },
        {
          key: "monthlyPrice",
          label: t("Çmimi mujor EUR"),
          type: "money",
          default: "0.00",
        },
        {
          key: "durationMonths",
          label: t("Kohëzgjatja në muaj"),
          type: "number",
          default: 12,
          max: 120,
        },
        status,
      ],
      columns: [
        {
          label: t("Kursi"),
          render: (r) => r.name,
        },
        {
          label: t("Çmimi mujor"),
          office: true,
          render: (r) =>
            r.monthlyPrice === undefined ? "—" : euro(r.monthlyPrice),
        },
        {
          label: t("Kohëzgjatja"),
          render: (r) => t("{0} muaj", [r.durationMonths]),
        },
        {
          label: t("Statusi"),
          render: (r) =>
            r.status === "ACTIVE"
              ? pill(t("Aktiv"), "success")
              : pill(t("Joaktiv"), "neutral"),
        },
      ],
    },
    groups: {
      title: t("Grupet"),
      singular: t("grup"),
      endpoint: "/groups",
      status: [
        ["ACTIVE", t("Aktivë")],
        ["INACTIVE", t("Joaktivë")],
      ],
      deletable: true,
      fields: [
        {
          key: "name",
          label: t("Emri i grupit"),
        },
        {
          key: "courseId",
          label: t("Kursi"),
          endpoint: "/courses?status=ACTIVE",
          initialLabel: (r) => r.course?.name,
        },
        {
          key: "instructorId",
          label: t("Instruktori"),
          endpoint: "/groups/instructors",
          initialLabel: (r) => r.instructor?.name,
        },
        {
          key: "days",
          label: t("Ditët e mësimit"),
          type: "days",
          default: [1, 3],
        },
        {
          key: "startTime",
          label: t("Ora e fillimit"),
          type: "time",
          default: "16:00",
        },
        {
          key: "durationMinutes",
          label: t("Kohëzgjatja në minuta"),
          type: "number",
          default: 90,
          min: 15,
          max: 480,
        },
        {
          key: "capacity",
          label: t("Kapaciteti"),
          type: "number",
          default: 15,
          max: 500,
        },
        status,
      ],
      columns: [
        {
          label: t("Grupi"),
          render: (r) => r.name,
        },
        {
          label: t("Kursi"),
          render: (r) => r.course.name,
        },
        {
          label: t("Instruktori"),
          office: true,
          render: (r) => r.instructor.name,
        },
        {
          label: t("Orari"),
          render: (r) =>
            r.days
              .map(
                (d) =>
                  [
                    "",
                    t("Hën"),
                    t("Mar"),
                    t("Mër"),
                    t("Enj"),
                    t("Pre"),
                    t("Sht"),
                    t("Die"),
                  ][d],
              )
              .join(", ") +
            " · " +
            r.startTime,
        },
        {
          label: t("Nxënës"),
          render: (r) => capacity(r._count?.enrollments ?? 0, r.capacity),
        },
        {
          label: t("Statusi"),
          render: (r) =>
            r.status === "ACTIVE"
              ? pill(t("Aktiv"), "success")
              : pill(t("Joaktiv"), "neutral"),
        },
      ],
    },
    enrollments: {
      title: t("Regjistrimet"),
      singular: t("regjistrim"),
      endpoint: "/enrollments",
      status: [
        ["ACTIVE", t("Aktivë")],
        ["ENDED", t("Të përfunduar")],
      ],
      editable: false,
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
          label: t("Grupi"),
          endpoint: "/groups?status=ACTIVE",
          initialLabel: (r) => r.group?.name,
          // Çmimi i kursit vendoset vetë; mund të ndryshohet më poshtë.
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
      columns: [
        {
          label: t("Nxënësi"),
          render: (r) => r.student.firstName + " " + r.student.lastName,
        },
        {
          label: t("Kursi / Grupi"),
          render: (r) => twoLines(r.course.name, r.group.name),
        },
        {
          label: t("Periudha"),
          render: (r) =>
            twoLines(
              t("Nga {0}", [date(r.startDate)]),
              r.endDate ? t("deri {0}", [date(r.endDate)]) : t("Pa afat"),
            ),
        },
        {
          label: t("Regjistruar më"),
          render: (r) => (r.createdAt ? dateTime(r.createdAt) : "—"),
        },
        {
          label: t("Çmimi në muaj"),
          office: true,
          discount: true,
          render: (r) =>
            r.monthlyPrice === undefined ? "—" : enrollmentPrice(r),
        },
        {
          label: t("Statusi"),
          render: (r) =>
            !r.endDate ||
            r.endDate.slice(0, 10) > calendarDay() ||
            (r.status === "ACTIVE" && r.endDate.slice(0, 10) === calendarDay())
              ? pill(t("Aktiv"), "success")
              : pill(t("Përfunduar"), "neutral"),
        },
      ],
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
            ["INSTRUCTOR", t("Instruktor")],
          ],
          default: "INSTRUCTOR",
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

"use strict";
var _a, _b, _c, _d, _e, _f, _g;
Object.defineProperty(exports, "__esModule", { value: true });
exports.StudentsController =
  exports.UpdateStudentDto =
  exports.StudentDto =
    void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../common/prisma.service");
const auth_1 = require("../auth/auth");
const { invoiceGaps } = require("../common/invoice-gaps");
const {
  activeEnrollment,
  studentFilters,
  checkDuplicate,
} = require("./helpers");
class StudentDto {
  firstName;
  lastName;
  birthDate;
  parentName;
  parentPhone;
  parentEmail;
  address;
  notes;
  status;
  allowDuplicate;
}
exports.StudentDto = StudentDto;
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean),
  ],
  StudentDto.prototype,
  "allowDuplicate",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_transformer_1.Transform)(({ value }) =>
      typeof value === "string" ? value.trim() : value,
    ),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(80),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "firstName",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_transformer_1.Transform)(({ value }) =>
      typeof value === "string" ? value.trim() : value,
    ),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(80),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "lastName",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "birthDate",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_transformer_1.Transform)(({ value }) =>
      typeof value === "string" ? value.trim() : value,
    ),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(160),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "parentName",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.Matches)(/^\+?[0-9 ()-]{6,30}$/),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "parentPhone",
  void 0,
);
tslib_1.__decorate(
  [
    // Opsional: bosh ose një email i vlefshëm.
    (0, class_validator_1.ValidateIf)(
      (o) => o.parentEmail != null && o.parentEmail !== "",
    ),
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "parentEmail",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "address",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String),
  ],
  StudentDto.prototype,
  "notes",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsEnum)(client_1.StudentStatus),
    tslib_1.__metadata(
      "design:type",
      typeof (_a =
        typeof client_1.StudentStatus !== "undefined" &&
        client_1.StudentStatus) === "function"
        ? _a
        : Object,
    ),
  ],
  StudentDto.prototype,
  "status",
  void 0,
);
class UpdateStudentDto extends StudentDto {
  version;
}
exports.UpdateStudentDto = UpdateStudentDto;
tslib_1.__decorate(
  [
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number),
  ],
  UpdateStudentDto.prototype,
  "version",
  void 0,
);
class StudentNotesDto {
  notes;
  version;
}
tslib_1.__decorate(
  [
    (0, class_transformer_1.Transform)(({ value }) =>
      typeof value === "string" ? value.trim() : value,
    ),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String),
  ],
  StudentNotesDto.prototype,
  "notes",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number),
  ],
  StudentNotesDto.prototype,
  "version",
  void 0,
);
class StudentQuery {
  search;
  status;
  page = 1;
  limit = 12;
  sort = "name";
  filter;
  courseId;
  groupId;
}
for (const field of ["courseId", "groupId"])
  tslib_1.__decorate(
    [
      (0, class_validator_1.IsOptional)(),
      (0, class_validator_1.IsUUID)(),
      tslib_1.__metadata("design:type", String),
    ],
    StudentQuery.prototype,
    field,
    void 0,
  );
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)([
      "noGroup",
      "debt",
      "incompletePhone",
      "endingSoon",
      "recent",
    ]),
    tslib_1.__metadata("design:type", String),
  ],
  StudentQuery.prototype,
  "filter",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    tslib_1.__metadata("design:type", String),
  ],
  StudentQuery.prototype,
  "search",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.StudentStatus),
    tslib_1.__metadata(
      "design:type",
      typeof (_b =
        typeof client_1.StudentStatus !== "undefined" &&
        client_1.StudentStatus) === "function"
        ? _b
        : Object,
    ),
  ],
  StudentQuery.prototype,
  "status",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Object),
  ],
  StudentQuery.prototype,
  "page",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(100),
    tslib_1.__metadata("design:type", Object),
  ],
  StudentQuery.prototype,
  "limit",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)({
      name: "name",
      newest: "newest",
      oldest: "oldest",
      ...Object.fromEntries(
        [
          "firstName",
          "birthDate",
          "parentName",
          "parentPhone",
          "group",
          "status",
        ].flatMap((key) =>
          ["asc", "desc"].map((direction) => [
            `${key}:${direction}`,
            `${key}:${direction}`,
          ]),
        ),
      ),
    }),
    tslib_1.__metadata("design:type", String),
  ],
  StudentQuery.prototype,
  "sort",
  void 0,
);
function data(dto) {
  const birthDate = new Date(dto.birthDate + "T00:00:00Z");
  if (
    !Number.isFinite(birthDate.getTime()) ||
    birthDate.toISOString().slice(0, 10) !== dto.birthDate ||
    birthDate > new Date() ||
    birthDate.getUTCFullYear() < 1900
  )
    throw new common_1.BadRequestException(
      "Data e lindjes është e pavlefshme.",
    );
  return {
    firstName: dto.firstName,
    lastName: dto.lastName,
    birthDate,
    parentName: dto.parentName,
    parentPhone: dto.parentPhone,
    parentEmail: dto.parentEmail?.trim().toLowerCase() || null,
    address: dto.address ?? null,
    notes: dto.notes ?? null,
    status: dto.status,
  };
}
exports.studentData = data;
// Instruktori sheh vetëm nxënësit e grupeve të veta, pa të dhënat e zyrës.
const isInstructor = (req) => req?.user?.role === "INSTRUCTOR";
const withoutOffice = (student) => ({
  ...student,
  parentEmail: undefined,
  address: undefined,
  notes: undefined,
  registrationKey: undefined,
});
let StudentsController = class StudentsController {
  db;
  constructor(db) {
    this.db = db;
  }
  async list(query, req) {
    const own = isInstructor(req)
      ? { group: { instructorId: req.user.id } }
      : null;
    if (query.filter === "debt" && own) throw new common_1.ForbiddenException();
    const filters = await studentFilters(this.db, query);
    if (own)
      filters.push({
        enrollments: { some: { ...activeEnrollment(), ...own } },
      });
    const [sortKey, direction] = query.sort.split(":");
    const groupSort = sortKey === "group";
    const orderBy =
      direction && !groupSort
        ? [
            { [sortKey]: direction },
            ...(sortKey === "firstName" ? [{ lastName: direction }] : []),
            { id: "asc" },
          ]
        : query.sort === "newest"
          ? [{ createdAt: "desc" }, { id: "asc" }]
          : query.sort === "oldest"
            ? [{ createdAt: "asc" }, { id: "asc" }]
            : [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }];
    const where = {
      ...(filters.length ? { AND: filters } : {}),
      status: query.status,
      ...(query.search?.trim()
        ? {
            AND: [
              ...filters,
              ...query.search
                .trim()
                .split(/\s+/)
                .map((term) => ({
                  OR: [
                    "firstName",
                    "lastName",
                    "parentName",
                    "parentPhone",
                  ].map((key) => ({
                    [key]: { contains: term, mode: "insensitive" },
                  })),
                })),
            ],
          }
        : {}),
    };
    const [total, items] = await this.db.$transaction(
      [
        this.db.student.count({ where }),
        this.db.student.findMany({
          where,
          include: {
            enrollments: {
              where: { ...activeEnrollment(), ...own },
              select: {
                id: true,
                version: true,
                startDate: true,
                group: { select: { id: true, name: true } },
              },
              orderBy: { createdAt: "asc" },
            },
          },
          orderBy,
          ...(!groupSort
            ? { skip: (query.page - 1) * query.limit, take: query.limit }
            : {}),
        }),
      ],
      {
        isolationLevel:
          client_1.Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
    if (groupSort) {
      const collator = new Intl.Collator("sq", {
        numeric: true,
        sensitivity: "base",
      });
      const groupName = (student) =>
        student.enrollments
          .map((e) => e.group.name)
          .sort(collator.compare)
          .join(" · ");
      items.sort(
        (a, b) =>
          collator.compare(groupName(a), groupName(b)) *
          (direction === "desc" ? -1 : 1),
      );
    }
    const pageItems = groupSort
      ? items.slice((query.page - 1) * query.limit, query.page * query.limit)
      : items;
    return {
      items: own ? pageItems.map(withoutOffice) : pageItems,
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }
  async history(id, req) {
    const financial = !isInstructor(req);
    if (!financial) await this.assertOwn(id, req);
    const enrollments = await this.db.enrollment.findMany({
      where: {
        studentId: id,
        ...(!financial ? { group: { instructorId: req.user.id } } : {}),
      },
      include: {
        course: { select: { name: true } },
        group: { select: { name: true } },
      },
      orderBy: { startDate: "desc" },
    });
    const invoices = financial
      ? await this.db.invoice.findMany({
          where: { studentId: id },
          orderBy: { period: "desc" },
        })
      : [];
    return {
      enrollments: enrollments.map((e) =>
        financial
          ? e
          : {
              ...e,
              monthlyPrice: undefined,
              discount: undefined,
              discountUntil: undefined,
              offer: undefined,
            },
      ),
      ...(financial
        ? {
            invoices,
            missingInvoices: invoiceGaps(enrollments, invoices),
            payments: await this.db.payment.findMany({
              where: { studentId: id },
              orderBy: { paidAt: "desc" },
              include: { user: { select: { name: true } } },
            }),
          }
        : {}),
    };
  }
  // Edhe ish-nxënësit e grupit hapen, që notat e vjetra të kenë profil.
  async assertOwn(id, req) {
    const own = await this.db.enrollment.count({
      where: { studentId: id, group: { instructorId: req.user.id } },
    });
    if (!own)
      throw new common_1.ForbiddenException(
        "Ky nxënës nuk është në grupet tuaja.",
      );
  }
  async get(id, req) {
    const student = await this.db.student.findUnique({ where: { id } });
    if (!student) throw new common_1.NotFoundException("Nxënësi nuk u gjet.");
    if (!isInstructor(req)) return student;
    await this.assertOwn(id, req);
    return withoutOffice(student);
  }
  async create(dto, req) {
    return this.db.$transaction(async (tx) => {
      await checkDuplicate(tx, dto);
      const student = await tx.student.create({ data: data(dto) });
      await tx.auditLog.create({
        data: {
          userId: req.user.id,
          action: "STUDENT_CREATE",
          entityId: student.id,
        },
      });
      return student;
    });
  }
  async update(id, dto, req) {
    return this.save(id, dto.version, data(dto), req, (tx) =>
      checkDuplicate(tx, dto, id),
    );
  }
  async updateNotes(id, dto, req) {
    return this.save(id, dto.version, { notes: dto.notes || null }, req);
  }
  async save(id, version, values, req, check) {
    return this.db.$transaction(async (tx) => {
      await check?.(tx);
      const result = await tx.student.updateMany({
        where: { id, version },
        data: { ...values, version: { increment: 1 } },
      });
      if (!result.count) {
        if (!(await tx.student.findUnique({ where: { id } })))
          throw new common_1.NotFoundException("Nxënësi nuk u gjet.");
        throw new common_1.ConflictException(
          "Të dhënat u ndryshuan nga një përdorues tjetër. Rifreskoni listën.",
        );
      }
      await tx.auditLog.create({
        data: { userId: req.user.id, action: "STUDENT_UPDATE", entityId: id },
      });
      return tx.student.findUnique({ where: { id } });
    });
  }
  async remove(id, req) {
    return this.db.$transaction(async (tx) => {
      if (
        (await tx.enrollment.count({ where: { studentId: id } })) ||
        (await tx.invoice.count({ where: { studentId: id } })) ||
        (await tx.payment.count({ where: { studentId: id } }))
      )
        throw new common_1.ConflictException(
          "Nxënësi ka historik. Çaktivizojeni në vend të fshirjes.",
        );
      const result = await tx.student.deleteMany({ where: { id } });
      if (!result.count)
        throw new common_1.NotFoundException("Nxënësi nuk u gjet.");
      await tx.auditLog.create({
        data: { userId: req.user.id, action: "STUDENT_DELETE", entityId: id },
      });
      return { message: "Nxënësi u fshi." };
    });
  }
};
exports.StudentsController = StudentsController;
tslib_1.__decorate(
  [
    (0, common_1.Get)(),
    tslib_1.__param(0, (0, common_1.Query)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [StudentQuery, Object]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "list",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Get)(":id/history"),
    tslib_1.__param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [
      String,
      typeof (_d =
        typeof auth_1.AuthRequest !== "undefined" && auth_1.AuthRequest) ===
      "function"
        ? _d
        : Object,
    ]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "history",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Get)(":id"),
    tslib_1.__param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "get",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)(),
    (0, auth_1.Roles)("ADMIN", "FINANCE"),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [
      StudentDto,
      typeof (_e =
        typeof auth_1.AuthRequest !== "undefined" && auth_1.AuthRequest) ===
      "function"
        ? _e
        : Object,
    ]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "create",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Patch)(":id/notes"),
    (0, auth_1.Roles)("ADMIN", "FINANCE"),
    tslib_1.__param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__param(2, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, StudentNotesDto, Object]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "updateNotes",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Patch)(":id"),
    (0, auth_1.Roles)("ADMIN", "FINANCE"),
    tslib_1.__param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__param(2, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [
      String,
      UpdateStudentDto,
      typeof (_f =
        typeof auth_1.AuthRequest !== "undefined" && auth_1.AuthRequest) ===
      "function"
        ? _f
        : Object,
    ]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "update",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Delete)(":id"),
    (0, auth_1.Roles)("ADMIN"),
    tslib_1.__param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [
      String,
      typeof (_g =
        typeof auth_1.AuthRequest !== "undefined" && auth_1.AuthRequest) ===
      "function"
        ? _g
        : Object,
    ]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  StudentsController.prototype,
  "remove",
  null,
);
exports.StudentsController = StudentsController = tslib_1.__decorate(
  [
    (0, common_1.Controller)("students"),
    tslib_1.__metadata("design:paramtypes", [
      typeof (_c =
        typeof prisma_service_1.PrismaService !== "undefined" &&
        prisma_service_1.PrismaService) === "function"
        ? _c
        : Object,
    ]),
  ],
  StudentsController,
);

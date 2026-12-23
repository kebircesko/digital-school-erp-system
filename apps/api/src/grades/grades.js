"use strict";
// Notat (vlerësimet) për nxënësit e grupeve dhe orari javor i grupeve.
const {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Query,
  Param,
  Req,
  ParseUUIDPipe,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} = require("@nestjs/common");
const {
  IsUUID,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} = require("class-validator");
const { Type } = require("class-transformer");
const { Prisma } = require("@prisma/client");
const { __decorate, __metadata, __param } = require("tslib");
const { PrismaService } = require("../common/prisma.service");
const { Roles } = require("../auth/auth");
const { audit, calendarDate } = require("../common/finance");
const { activeEnrollment } = require("../students/helpers");

const SCORE = /^\d{1,3}(\.\d{1,2})?$/;

class GradeQuery {}
__decorate(
  [IsOptional(), IsUUID(), __metadata("design:type", String)],
  GradeQuery.prototype,
  "groupId",
);
__decorate(
  [IsOptional(), IsUUID(), __metadata("design:type", String)],
  GradeQuery.prototype,
  "studentId",
);

class GroupQuery {}
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  GroupQuery.prototype,
  "groupId",
);

class GradeEntry {}
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  GradeEntry.prototype,
  "studentId",
);
__decorate(
  [Matches(SCORE), __metadata("design:type", String)],
  GradeEntry.prototype,
  "score",
);
__decorate(
  [IsOptional(), IsString(), MaxLength(500), __metadata("design:type", String)],
  GradeEntry.prototype,
  "notes",
);

class GradeBatchDto {}
__decorate(
  [IsUUID(), __metadata("design:type", String)],
  GradeBatchDto.prototype,
  "groupId",
);
__decorate(
  [IsString(), MinLength(1), MaxLength(120), __metadata("design:type", String)],
  GradeBatchDto.prototype,
  "title",
);
__decorate(
  [Matches(/^\d{4}-\d{2}-\d{2}$/), __metadata("design:type", String)],
  GradeBatchDto.prototype,
  "date",
);
__decorate(
  [Matches(SCORE), __metadata("design:type", String)],
  GradeBatchDto.prototype,
  "maxScore",
);
__decorate(
  [
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(200),
    ValidateNested({ each: true }),
    Type(() => GradeEntry),
    __metadata("design:type", Array),
  ],
  GradeBatchDto.prototype,
  "entries",
);

const gradeSelect = {
  id: true,
  studentId: true,
  groupId: true,
  courseId: true,
  title: true,
  date: true,
  score: true,
  maxScore: true,
  notes: true,
  createdAt: true,
  student: { select: { firstName: true, lastName: true } },
  course: { select: { name: true } },
  group: { select: { name: true } },
  user: { select: { name: true } },
};

class GradesController {
  constructor(db) {
    this.db = db;
  }
  async group(id, user) {
    const group = await this.db.group.findUnique({ where: { id } });
    if (!group) throw new NotFoundException("Grupi nuk u gjet.");
    if (user.role === "INSTRUCTOR" && group.instructorId !== user.id)
      throw new ForbiddenException("Ky grup nuk është i juaji.");
    return group;
  }
  async list(q, req) {
    if (!q.groupId && !q.studentId)
      throw new BadRequestException("Zgjidhni grupin ose nxënësin.");
    if (q.groupId) await this.group(q.groupId, req.user);
    return this.db.grade.findMany({
      where: {
        ...(q.groupId ? { groupId: q.groupId } : {}),
        ...(q.studentId ? { studentId: q.studentId } : {}),
        ...(req.user.role === "INSTRUCTOR"
          ? { group: { instructorId: req.user.id } }
          : {}),
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 500,
      select: gradeSelect,
    });
  }
  async roster(q, req) {
    await this.group(q.groupId, req.user);
    const enrollments = await this.db.enrollment.findMany({
      where: { groupId: q.groupId, ...activeEnrollment() },
      select: {
        student: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [
        { student: { lastName: "asc" } },
        { student: { firstName: "asc" } },
      ],
    });
    return enrollments.map((row) => row.student);
  }
  async create(dto, req) {
    const group = await this.group(dto.groupId, req.user);
    const maxScore = new Prisma.Decimal(dto.maxScore);
    if (maxScore.lte(0))
      throw new BadRequestException("Pikët maksimale duhet të jenë > 0.");
    const studentIds = dto.entries.map((entry) => entry.studentId);
    if (new Set(studentIds).size !== studentIds.length)
      throw new BadRequestException("Një nxënës është shënuar dy herë.");
    // Lejohet kush është në grup sot ose ishte në ditën e notës.
    const day = calendarDate(dto.date);
    const active = await this.db.enrollment.findMany({
      where: {
        groupId: group.id,
        studentId: { in: studentIds },
        OR: [
          activeEnrollment(),
          {
            startDate: { lte: day },
            OR: [{ endDate: null }, { endDate: { gte: day } }],
          },
        ],
      },
      distinct: ["studentId"],
      select: { studentId: true },
    });
    if (active.length !== studentIds.length)
      throw new BadRequestException(
        "Disa nxënës nuk janë të regjistruar në këtë grup.",
      );
    for (const entry of dto.entries)
      if (new Prisma.Decimal(entry.score).gt(maxScore))
        throw new BadRequestException(
          "Nota nuk mund të jetë më e madhe se pikët maksimale.",
        );
    const date = calendarDate(dto.date);
    return this.db.$transaction(async (tx) => {
      await tx.grade.createMany({
        data: dto.entries.map((entry) => ({
          studentId: entry.studentId,
          groupId: group.id,
          courseId: group.courseId,
          userId: req.user.id,
          title: dto.title.trim(),
          date,
          score: new Prisma.Decimal(entry.score),
          maxScore,
          notes: entry.notes?.trim() ?? "",
        })),
      });
      await audit(tx, req.user.id, "GRADE_CREATE", group.id, {
        title: dto.title.trim(),
        count: dto.entries.length,
      });
      return { created: dto.entries.length };
    });
  }
  async remove(id, req) {
    const grade = await this.db.grade.findUnique({
      where: { id },
      include: { group: true },
    });
    if (!grade) throw new NotFoundException("Nota nuk u gjet.");
    if (req.user.role !== "ADMIN" && grade.group.instructorId !== req.user.id)
      throw new ForbiddenException("Nuk keni leje për këtë veprim.");
    await this.db.$transaction(async (tx) => {
      await tx.grade.delete({ where: { id } });
      await audit(tx, req.user.id, "GRADE_DELETE", id, {
        studentId: grade.studentId,
        title: grade.title,
        score: grade.score.toFixed(2),
      });
    });
    return { deleted: true };
  }
  // Orari javor: grupet aktive, me ditët (1 = e hënë) dhe orën e fillimit.
  schedule(req) {
    return this.db.group.findMany({
      where: {
        status: "ACTIVE",
        ...(req.user.role === "INSTRUCTOR"
          ? { instructorId: req.user.id }
          : {}),
      },
      orderBy: [{ startTime: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        days: true,
        startTime: true,
        durationMinutes: true,
        capacity: true,
        course: { select: { id: true, name: true } },
        instructor: { select: { id: true, name: true } },
        _count: {
          select: { enrollments: { where: activeEnrollment() } },
        },
      },
    });
  }
}
__decorate(
  [
    Get(),
    __param(0, Query()),
    __param(1, Req()),
    __metadata("design:paramtypes", [GradeQuery, Object]),
  ],
  GradesController.prototype,
  "list",
  null,
);
__decorate(
  [
    Get("roster"),
    __param(0, Query()),
    __param(1, Req()),
    __metadata("design:paramtypes", [GroupQuery, Object]),
  ],
  GradesController.prototype,
  "roster",
  null,
);
__decorate(
  [
    Post(),
    Roles("ADMIN", "INSTRUCTOR"),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:paramtypes", [GradeBatchDto, Object]),
  ],
  GradesController.prototype,
  "create",
  null,
);
__decorate(
  [
    Delete(":id"),
    Roles("ADMIN", "INSTRUCTOR"),
    __param(0, Param("id", ParseUUIDPipe)),
    __param(1, Req()),
    __metadata("design:paramtypes", [String, Object]),
  ],
  GradesController.prototype,
  "remove",
  null,
);
__decorate(
  [
    Get("schedule"),
    __param(0, Req()),
    __metadata("design:paramtypes", [Object]),
  ],
  GradesController.prototype,
  "schedule",
  null,
);
__decorate(
  [Controller("grades"), __metadata("design:paramtypes", [PrismaService])],
  GradesController,
);
module.exports = { GradesController };

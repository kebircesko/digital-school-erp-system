"use strict";
var _a, _b, _c;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController =
  exports.AuthGuard =
  exports.LoginDto =
  exports.Roles =
    void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const class_validator_1 = require("class-validator");
const node_crypto_1 = require("node:crypto");
const prisma_service_1 = require("../common/prisma.service");
const password_1 = require("./password");
const totp_1 = require("./totp");
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const Roles = (...roles) => (0, common_1.SetMetadata)("roles", roles);
exports.Roles = Roles;
class LoginDto {
  email;
  password;
  code;
}
exports.LoginDto = LoginDto;
tslib_1.__decorate(
  [
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    tslib_1.__metadata("design:type", String),
  ],
  LoginDto.prototype,
  "email",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(128),
    tslib_1.__metadata("design:type", String),
  ],
  LoginDto.prototype,
  "password",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\d{6}$/),
    tslib_1.__metadata("design:type", String),
  ],
  LoginDto.prototype,
  "code",
  void 0,
);
class PasswordDto {
  currentPassword;
  newPassword;
}
exports.PasswordDto = PasswordDto;
tslib_1.__decorate(
  [
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(128),
    tslib_1.__metadata("design:type", String),
  ],
  PasswordDto.prototype,
  "currentPassword",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(12),
    (0, class_validator_1.MaxLength)(128),
    tslib_1.__metadata("design:type", String),
  ],
  PasswordDto.prototype,
  "newPassword",
  void 0,
);
class TotpDto {
  code;
  password;
}
exports.TotpDto = TotpDto;
tslib_1.__decorate(
  [
    (0, class_validator_1.Matches)(/^\d{6}$/),
    tslib_1.__metadata("design:type", String),
  ],
  TotpDto.prototype,
  "code",
  void 0,
);
tslib_1.__decorate(
  [
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(128),
    tslib_1.__metadata("design:type", String),
  ],
  TotpDto.prototype,
  "password",
  void 0,
);
// Kontrollon kodin 2FA; refuzon ripërdorimin e të njëjtit kod (replay).
function totpStep(user, code) {
  let secret;
  try {
    secret = (0, totp_1.openSecret)(user.totpSecret);
  } catch {
    return null;
  }
  const step = (0, totp_1.matchTotp)(secret, code);
  if (step === null) return null;
  if (user.totpLastStep != null && step <= user.totpLastStep) return null;
  return step;
}
const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  twoFactorEnabled: user.totpEnabled,
});
const dummyHash = (0, password_1.hashPassword)(
  (0, node_crypto_1.randomBytes)(32).toString("hex"),
);
let AuthGuard = class AuthGuard {
  db;
  reflector;
  constructor(db, reflector) {
    this.db = db;
    this.reflector = reflector;
  }
  async canActivate(ctx) {
    if (this.reflector.get("public", ctx.getHandler())) return true;
    const req = ctx.switchToHttp().getRequest();
    const token = req.headers.authorization?.match(
      /^Bearer ([a-f0-9]{64})$/,
    )?.[1];
    if (!token) throw new common_1.UnauthorizedException("Ju lutemi kyçuni.");
    const session = await this.db.session.findUnique({
      where: { tokenHash: (0, password_1.hashToken)(token) },
      include: { user: true },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active)
      throw new common_1.UnauthorizedException("Sesioni ka skaduar.");
    req.user = session.user;
    req.session = session;
    const roles = this.reflector.getAllAndOverride("roles", [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (roles && !roles.includes(req.user.role))
      throw new common_1.ForbiddenException("Nuk keni leje për këtë veprim.");
    return true;
  }
};
exports.AuthGuard = AuthGuard;
exports.AuthGuard = AuthGuard = tslib_1.__decorate(
  [
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [
      typeof (_a =
        typeof prisma_service_1.PrismaService !== "undefined" &&
        prisma_service_1.PrismaService) === "function"
        ? _a
        : Object,
      typeof (_b =
        typeof core_1.Reflector !== "undefined" && core_1.Reflector) ===
      "function"
        ? _b
        : Object,
    ]),
  ],
  AuthGuard,
);
let AuthController = class AuthController {
  db;
  constructor(db) {
    this.db = db;
  }
  async login(dto) {
    const user = await this.db.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    const now = new Date();
    if (user?.lockedUntil && user.lockedUntil > now) {
      const minutes = Math.ceil((user.lockedUntil - now) / 60000);
      throw new common_1.UnauthorizedException(
        `Llogaria është bllokuar përkohësisht pas shumë tentimeve. Provoni pas ${minutes} min.`,
      );
    }
    const valid = (0, password_1.verifyPassword)(
      dto.password,
      user?.passwordHash ?? dummyHash,
    );
    if (!user || !user.active || !valid) {
      if (user) await this.failed(user);
      throw new common_1.UnauthorizedException(
        "Emaili ose fjalëkalimi është i pasaktë.",
      );
    }
    if (user.totpEnabled) {
      if (!dto.code) return { twoFactorRequired: true };
      user.usedStep = totpStep(user, dto.code);
      if (user.usedStep === null) {
        await this.failed(user);
        throw new common_1.UnauthorizedException(
          "Kodi i verifikimit (2FA) është i pasaktë.",
        );
      }
    }
    const token = (0, node_crypto_1.randomBytes)(32).toString("hex");
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
    await this.db.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      await tx.session.create({
        data: {
          tokenHash: (0, password_1.hashToken)(token),
          userId: user.id,
          expiresAt,
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLogins: 0,
          lockedUntil: null,
          ...(user.usedStep != null ? { totpLastStep: user.usedStep } : {}),
        },
      });
      await tx.auditLog.create({ data: { userId: user.id, action: "LOGIN" } });
    });
    return { token, expiresAt, user: publicUser(user) };
  }
  async failed(user) {
    const failedLogins = user.failedLogins + 1;
    const lock = failedLogins >= MAX_FAILED_LOGINS;
    await this.db.$transaction([
      this.db.user.update({
        where: { id: user.id },
        data: {
          failedLogins: lock ? 0 : failedLogins,
          lockedUntil: lock
            ? new Date(Date.now() + LOCK_MINUTES * 60000)
            : undefined,
        },
      }),
      this.db.auditLog.create({
        data: {
          userId: user.id,
          action: lock ? "LOGIN_LOCKED" : "LOGIN_FAILED",
        },
      }),
    ]);
  }
  me(req) {
    return publicUser(req.user);
  }
  async changePassword(dto, req) {
    if (
      !(0, password_1.verifyPassword)(
        dto.currentPassword,
        req.user.passwordHash,
      )
    )
      throw new common_1.BadRequestException(
        "Fjalëkalimi aktual është i pasaktë.",
      );
    if (dto.currentPassword === dto.newPassword)
      throw new common_1.BadRequestException(
        "Fjalëkalimi i ri duhet të jetë i ndryshëm nga i vjetri.",
      );
    await this.db.$transaction([
      this.db.user.update({
        where: { id: req.user.id },
        data: {
          passwordHash: (0, password_1.hashPassword)(dto.newPassword),
          passwordChangedAt: new Date(),
        },
      }),
      // Çkyç sesionet e tjera (p.sh. në kompjuterë të tjerë).
      this.db.session.deleteMany({
        where: { userId: req.user.id, id: { not: req.session.id } },
      }),
      this.db.auditLog.create({
        data: {
          userId: req.user.id,
          action: "PASSWORD_CHANGE",
          entityId: req.user.id,
        },
      }),
    ]);
    return { message: "Fjalëkalimi u ndryshua." };
  }
  async setupTotp(req) {
    if (req.user.totpEnabled)
      throw new common_1.BadRequestException("2FA është tashmë aktiv.");
    const secret = (0, totp_1.generateSecret)();
    await this.db.user.update({
      where: { id: req.user.id },
      data: { totpSecret: (0, totp_1.sealSecret)(secret), totpLastStep: null },
    });
    return { secret, uri: (0, totp_1.otpauthUri)(secret, req.user.email) };
  }
  async enableTotp(dto, req) {
    const user = await this.db.user.findUnique({ where: { id: req.user.id } });
    const step = user.totpSecret ? totpStep(user, dto.code) : null;
    if (step === null)
      throw new common_1.BadRequestException(
        "Kodi i verifikimit është i pasaktë.",
      );
    await this.db.$transaction([
      this.db.user.update({
        where: { id: user.id },
        data: { totpEnabled: true, totpLastStep: step },
      }),
      this.db.auditLog.create({
        data: { userId: user.id, action: "2FA_ENABLE", entityId: user.id },
      }),
    ]);
    return { twoFactorEnabled: true };
  }
  async disableTotp(dto, req) {
    const user = await this.db.user.findUnique({ where: { id: req.user.id } });
    if (
      !user.totpEnabled ||
      !(0, password_1.verifyPassword)(dto.password ?? "", user.passwordHash) ||
      totpStep(user, dto.code) === null
    )
      throw new common_1.BadRequestException(
        "Fjalëkalimi ose kodi i verifikimit është i pasaktë.",
      );
    await this.db.$transaction([
      this.db.user.update({
        where: { id: user.id },
        data: { totpEnabled: false, totpSecret: null, totpLastStep: null },
      }),
      this.db.auditLog.create({
        data: { userId: user.id, action: "2FA_DISABLE", entityId: user.id },
      }),
    ]);
    return { twoFactorEnabled: false };
  }
  async logout(req) {
    await this.db.$transaction([
      this.db.session.deleteMany({ where: { id: req.session.id } }),
      this.db.auditLog.create({
        data: { userId: req.user.id, action: "LOGOUT" },
      }),
    ]);
    return { message: "U çkyçët me sukses." };
  }
};
exports.AuthController = AuthController;
tslib_1.__decorate(
  [
    (0, common_1.Post)("login"),
    (0, common_1.SetMetadata)("public", true),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [LoginDto]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "login",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Get)("me"),
    tslib_1.__param(0, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0),
  ],
  AuthController.prototype,
  "me",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)("logout"),
    tslib_1.__param(0, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "logout",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)("password"),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:paramtypes", [PasswordDto, Object]),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "changePassword",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)("2fa/setup"),
    tslib_1.__param(0, (0, common_1.Req)()),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "setupTotp",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)("2fa/enable"),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:paramtypes", [TotpDto, Object]),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "enableTotp",
  null,
);
tslib_1.__decorate(
  [
    (0, common_1.Post)("2fa/disable"),
    tslib_1.__param(0, (0, common_1.Body)()),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__metadata("design:paramtypes", [TotpDto, Object]),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:returntype", Promise),
  ],
  AuthController.prototype,
  "disableTotp",
  null,
);
exports.AuthController = AuthController = tslib_1.__decorate(
  [
    (0, common_1.Controller)("auth"),
    tslib_1.__metadata("design:paramtypes", [
      typeof (_c =
        typeof prisma_service_1.PrismaService !== "undefined" &&
        prisma_service_1.PrismaService) === "function"
        ? _c
        : Object,
    ]),
  ],
  AuthController,
);

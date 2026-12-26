"use strict";
// Të dhënat e shkollës dhe vula që dalin në faturë. Ruhen në databazë, jo në kod.
const {
  Controller,
  Get,
  Put,
  Body,
  Req,
  BadRequestException,
} = require("@nestjs/common");
const { IsString, MaxLength } = require("class-validator");
const { Transform } = require("class-transformer");
const { __decorate, __metadata, __param } = require("tslib");
const PDFDocument = require("pdfkit");
const { PrismaService } = require("../common/prisma.service");
const { Roles } = require("../auth/auth");
const { audit } = require("../common/finance");

const KEY = "invoice-details";
const FIELDS = [
  "fiscalNumber",
  "businessNumber",
  "vatNumber",
  "email",
  "phone",
  "address",
  "bankAccount",
  "issuer",
];
const STAMP_LIMIT = 1_000_000;

async function invoiceDetails(db) {
  const saved = (await db.appSetting.findUnique({ where: { key: KEY } }))
    ?.value;
  return Object.fromEntries(
    [...FIELDS, "stamp"].map((field) => [field, saved?.[field] ?? ""]),
  );
}
// Vula duhet të vizatohet pa gabim, që fatura të mos prishet më vonë.
function checkStamp(stamp) {
  if (!stamp) return;
  try {
    const data = Buffer.from(stamp, "base64");
    if (data.readUInt32BE(0) !== 0x89504e47) throw new Error();
    // Bajti 28: PNG "interlaced" nuk pranohet.
    if (data[28] !== 0) throw new Error();
    new PDFDocument().openImage(data);
  } catch {
    throw new BadRequestException("Vula duhet të jetë foto PNG e vlefshme.");
  }
}

class InvoiceDetailsDto {}
for (const [field, limit] of [
  ...FIELDS.map((name) => [name, 200]),
  ["stamp", STAMP_LIMIT],
])
  __decorate(
    [
      Transform(({ value }) =>
        typeof value === "string" ? value.trim() : value,
      ),
      IsString(),
      MaxLength(limit),
      __metadata("design:type", String),
    ],
    InvoiceDetailsDto.prototype,
    field,
  );

let InvoiceDetailsController = class InvoiceDetailsController {
  constructor(db) {
    this.db = db;
  }
  get() {
    return invoiceDetails(this.db);
  }
  async save(dto, req) {
    checkStamp(dto.stamp);
    const value = Object.fromEntries(
      [...FIELDS, "stamp"].map((field) => [field, dto[field]]),
    );
    await this.db.$transaction(async (tx) => {
      const old = await invoiceDetails(tx);
      const data = { value, updatedById: req.user.id };
      await tx.appSetting.upsert({
        where: { key: KEY },
        create: { key: KEY, ...data },
        update: data,
      });
      await audit(tx, req.user.id, "INVOICE_DETAILS_UPDATE", KEY, {
        fields: Object.keys(value).filter((key) => old[key] !== value[key]),
      });
    });
    return value;
  }
};
__decorate(
  [
    Get(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
  ],
  InvoiceDetailsController.prototype,
  "get",
  null,
);
__decorate(
  [
    Put(),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [InvoiceDetailsDto, Object]),
  ],
  InvoiceDetailsController.prototype,
  "save",
  null,
);
InvoiceDetailsController = __decorate(
  [
    Controller("invoice-details"),
    Roles("ADMIN"),
    __metadata("design:paramtypes", [PrismaService]),
  ],
  InvoiceDetailsController,
);
module.exports = { InvoiceDetailsController, invoiceDetails, checkStamp };

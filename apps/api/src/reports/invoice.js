"use strict";

const { t } = require("../common/i18n");
const PDFDocument = require("pdfkit");
const { resolve } = require("node:path");
const formatDate = (value) =>
  value
    ? new Date(value).toISOString().slice(0, 10).split("-").reverse().join(".")
    : "-";

// A separate invoice layout keeps reports and receipts independent of the invoice design.
async function invoicePdf(invoice, school = {}) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 36,
    bufferPages: true,
  });
  const chunks = [];
  const finished = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont(
    "Regular",
    resolve(__dirname, "../../assets/DejaVuSans.ttf"),
  );
  doc.registerFont(
    "Bold",
    resolve(__dirname, "../../assets/DejaVuSans-Bold.ttf"),
  );
  const left = 36,
    right = 559,
    width = 523;
  function text(
    value,
    x,
    y,
    w,
    size = 9,
    bold = false,
    align = "left",
    color = "#111111",
  ) {
    doc
      .font(bold ? "Bold" : "Regular")
      .fontSize(size)
      .fillColor(color)
      .text(String(value), x, y, {
        width: w,
        align,
        lineGap: 2,
      });
  }
  function line(x, y, end, color = "#222222", weight = 0.5) {
    doc
      .lineWidth(weight)
      .strokeColor(color)
      .moveTo(x, y)
      .lineTo(end, y)
      .stroke();
  }
  // Mburoja e shkollës; emri shkruhet si tekst pranë saj.
  doc.image(resolve(__dirname, "../../assets/logo.png"), left, 44, {
    fit: [62, 70],
  });
  text(
    process.env.SCHOOL_NAME || t("SHKOLLA DIGJITALE PRIZREN"),
    110,
    44,
    320,
    14,
    true,
  );
  text(t("FATURË"), 436, 44, 123, 24, true, "right", "#666666");
  text(
    t("Nr. Fiskal: {0}", [
      school.fiscalNumber || process.env.SCHOOL_FISCAL_NUMBER || "-",
    ]),
    110,
    70,
    300,
    9,
  );
  text(
    t("Nr. i Biznesit: {0}", [
      school.businessNumber || process.env.SCHOOL_BUSINESS_NUMBER || "-",
    ]),
    110,
    87,
    300,
    9,
  );
  text(
    t("Nr. i TVSH-së: {0}", [
      school.vatNumber || process.env.SCHOOL_VAT_NUMBER || "-",
    ]),
    110,
    104,
    300,
    9,
  );
  line(left, 132, right, "#888888", 1.6);
  line(left, 136, right, "#888888", 0.6);
  text(t("Blerësi"), left + 10, 152, 270, 9);
  text(invoice.studentName, left + 10, 170, 280, 11, true);
  doc.font("Bold").fontSize(11);
  const buyerY =
    170 +
    Math.max(
      14,
      doc.heightOfString(invoice.studentName, {
        width: 280,
        lineGap: 2,
      }),
    ) +
    8;
  text(t("Nr. i TVSH-së: -"), left + 10, buyerY, 270, 8);
  text(t("Nr. Fiskal: -"), left + 10, buyerY + 16, 270, 8);
  text(t("Nr. i Biznesit: -"), left + 10, buyerY + 32, 270, 8);
  const address =
    invoice.student?.address || process.env.SCHOOL_CITY || t("Prizren, Kosovë");
  text(t("Adresa: {0}", [address]), left + 10, buyerY + 48, 280, 8);
  const buyerBottom = doc.y;
  const allocations = (invoice.allocations || [])
    .filter((a) => !a.payment.reversedAt)
    .sort((a, b) => new Date(a.payment.paidAt) - new Date(b.payment.paidAt));
  const latest = allocations.at(-1)?.payment.paidAt;
  const metadata = [
    [t("NR. I FATURËS:"), invoice.number],
    [t("DATA E FATURËS:"), formatDate(invoice.issuedAt)],
    [
      latest ? t("DATA E PAGESËS:") : t("AFATI I PAGESËS:"),
      formatDate(latest || invoice.dueDate),
    ],
    [t("VALUTA:"), "EUR"],
  ];
  metadata.forEach(([label, value], index) => {
    text(label, 363, 157 + index * 21, 103, 8);
    text(value, 467, 157 + index * 21, 92, 9, true);
  });
  const tableY = Math.max(283, buyerBottom + 20, doc.y + 16),
    colWidths = [18, 190, 36, 38, 46, 45, 40, 48, 62];
  const headers = [
    t("Nr"),
    t("Përshkrimi"),
    t("Grupi i\nTVSH-së"),
    t("Sasia"),
    t("Njësia"),
    t("Çmimi"),
    t("Zbritje"),
    t("Çmimi me\nzbritje"),
    t("Total"),
  ];
  let x = left;
  for (let c = 0; c < headers.length; c++) {
    doc.fillColor("#E8E8E8").rect(x, tableY, colWidths[c], 37).fill();
    doc
      .lineWidth(0.5)
      .strokeColor("#222222")
      .rect(x, tableY, colWidths[c], 37)
      .stroke();
    text(
      headers[c],
      x + 3,
      tableY + 7,
      colWidths[c] - 6,
      7,
      c === 0 || c === 1,
      c === 1 ? "left" : "center",
    );
    x += colWidths[c];
  }
  const desc = `${invoice.courseName}\n${invoice.period}`;
  doc.font("Regular").fontSize(8);
  const rowHeight = Math.max(
    30,
    doc.heightOfString(desc, {
      width: 184,
      lineGap: 2,
    }) + 12,
  );
  const discounted = invoice.discount.gt(0);
  const values = [
    "1",
    desc,
    "0%",
    "1.00",
    t("Shërbim"),
    invoice.subtotal.toFixed(2),
    discounted ? invoice.discount.toFixed(2) : "",
    discounted ? invoice.amount.toFixed(2) : "",
    invoice.amount.toFixed(2),
  ];
  x = left;
  for (let c = 0; c < values.length; c++) {
    doc
      .lineWidth(0.5)
      .strokeColor("#222222")
      .rect(x, tableY + 37, colWidths[c], rowHeight)
      .stroke();
    text(
      values[c],
      x + 3,
      tableY + 43,
      colWidths[c] - 6,
      8,
      false,
      c === 1 ? "left" : c >= 5 ? "right" : "center",
    );
    x += colWidths[c];
  }
  const totalY = tableY + 37 + rowHeight;
  [
    [t("Vlera Neto"), invoice.amount.toFixed(2)],
    [t("TVSH"), "0.00"],
    [t("Total për pagesë"), invoice.amount.toFixed(2)],
  ].forEach(([label, value], index) => {
    text(label, 359, totalY + index * 19 + 4, 132, 9, index === 2, "right");
    doc
      .lineWidth(0.5)
      .strokeColor("#222222")
      .rect(497, totalY + index * 19, 62, 19)
      .stroke();
    text(value, 501, totalY + index * 19 + 4, 54, 9, true, "right");
  });
  if (invoice.status === "PARTIAL") {
    text(
      t("Paguar: {0} EUR", [invoice.paidAmount.toFixed(2)]),
      365,
      totalY + 65,
      194,
      8,
      false,
      "right",
    );
    text(
      t("Mbetja: {0} EUR", [
        invoice.amount.minus(invoice.paidAmount).toFixed(2),
      ]),
      365,
      totalY + 81,
      194,
      9,
      true,
      "right",
    );
  }
  let paymentY = totalY + 108;
  // Shënimi opsional zë vendin e lirë majtas totaleve.
  if (invoice.note) {
    text(t("Shënim"), left + 8, totalY + 12, 300, 9, true);
    doc.font("Regular").fontSize(9);
    const options = { width: 300, lineGap: 2, height: 122, ellipsis: true };
    const height = Math.min(122, doc.heightOfString(invoice.note, options));
    doc.fillColor("#111111").text(invoice.note, left + 8, totalY + 28, options);
    paymentY = Math.max(paymentY, totalY + 28 + height + 10);
  }
  function paymentHeader() {
    text(t("Pagesa"), left + 8, paymentY, 340, 9, true);
    paymentY += 17;
    let px = left + 8;
    const widths = [75, 102, 111, 76];
    [
      t("Data"),
      t("Lloji i pagesës"),
      t("Paguar në"),
      t("Shuma e paguar"),
    ].forEach((label, index) => {
      doc.fillColor("#A6A6A6").rect(px, paymentY, widths[index], 21).fill();
      text(
        label,
        px + 4,
        paymentY + 5,
        widths[index] - 8,
        8,
        false,
        "left",
        "#FFFFFF",
      );
      px += widths[index];
    });
    paymentY += 21;
  }
  paymentHeader();
  const rows = allocations.length ? allocations : [null];
  for (const allocation of rows) {
    if (paymentY + 38 > 775) {
      doc.addPage();
      paymentY = 42;
      paymentHeader();
    }
    const payment = allocation?.payment;
    const values = payment
      ? [
          formatDate(payment.paidAt),
          payment.method === "CASH"
            ? t("Të gatshme (Cash)")
            : t("Transfer bankar"),
          payment.method === "CASH" ? t("Arka zyre") : t("Bankë"),
          allocation.amount.toFixed(2),
        ]
      : ["-", t("Pa pagesë"), "-", "0.00"];
    let px = left + 8;
    [75, 102, 111, 76].forEach((w, index) => {
      doc
        .lineWidth(0.4)
        .strokeColor("#888888")
        .rect(px, paymentY, w, 24)
        .stroke();
      text(
        values[index],
        px + 4,
        paymentY + 6,
        w - 8,
        8,
        false,
        index === 3 ? "right" : "left",
      );
      px += w;
    });
    paymentY += 24;
  }
  if (invoice.status === "VOID")
    text(
      t("FATURË E ANULUAR"),
      left,
      paymentY + 22,
      width,
      14,
      true,
      "left",
      "#B42318",
    );
  // Fundi i faturës: nënshkrimet, vula, të dhënat e shkollës dhe vërejtja.
  const FOOTER = 684;
  if (paymentY + (invoice.status === "VOID" ? 50 : 0) > FOOTER - 78)
    doc.addPage();
  // Pa margjinë poshtë, përndryshe teksti i fundit hap faqe të re.
  doc.page.margins.bottom = 0;
  const signature = 210;
  text(t("Faturoi:"), left, FOOTER, signature, 9, false, "center");
  text(t("Pranoi:"), right - signature, FOOTER, signature, 9, false, "center");
  if (school.issuedBy)
    text(school.issuedBy, left, FOOTER + 17, signature, 9, false, "center");
  line(left, FOOTER + 36, left + signature, "#888888");
  line(right - signature, FOOTER + 36, right, "#888888");
  let footerY = FOOTER + 41;
  text(
    `${process.env.SCHOOL_NAME || t("SHKOLLA DIGJITALE PRIZREN")} SHPK`,
    left,
    footerY,
    width,
    9,
    true,
  );
  footerY += 14;
  for (const [label, value] of [
    [t("Email:"), school.email],
    [t("Telefoni:"), school.phone],
    [t("Adresa:"), school.address],
  ]) {
    if (!value) continue;
    text(label, left, footerY, 55, 8);
    text(value, left + 46, footerY, 340, 8);
    footerY += 11.5;
  }
  if (school.bankAccount) {
    footerY += 1;
    text(
      t(
        "Pagesa e faturës të bëhet në: {0} (Numri i faturës të specifikohet në pagesë)",
        [school.bankAccount],
      ),
      left,
      footerY,
      width,
      8,
    );
    footerY += 13;
  }
  // Vërejtja në një rresht, e ngushtuar sa për gjerësinë e faqes.
  const warning = t(
    "Vërejtje: Fatura duhet të paguhet brenda afatit të paraparë në faturë. Pas skadimit të këtij afati llogaritet kamata sipas stopave bankare 0.5% në ditë.",
  );
  doc.font("Bold").fontSize(7).fillColor("#111111");
  const fit = Math.min(1, width / doc.widthOfString(warning));
  doc.save().translate(left, footerY).scale(fit, 1);
  doc.text(warning, 0, 0, { lineBreak: false });
  doc.restore();
  text(
    t("Faleminderit për bashkëpunim"),
    left,
    footerY + 12,
    width,
    8,
    false,
    "center",
  );
  // Fatura e anuluar nuk vuloset.
  if (school.stamp && invoice.status !== "VOID")
    doc.image(
      Buffer.from(school.stamp, "base64"),
      // Mbi "Faturoi"; shkrimi i vulës bie sipër tij, që emri të lexohet.
      left + signature / 2 - 61,
      FOOTER - 75,
      { fit: [122, 122] },
    );
  const range = doc.bufferedPageRange();
  if (range.count > 1)
    for (let n = 0; n < range.count; n++) {
      doc.switchToPage(n);
      doc.page.margins.bottom = 0;
      text(
        `${n + 1} / ${range.count}`,
        500,
        820,
        59,
        8,
        false,
        "right",
        "#888888",
      );
    }
  doc.end();
  return finished;
}
module.exports = {
  invoicePdf,
};

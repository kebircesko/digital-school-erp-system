const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { mkdtemp, writeFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const { BadRequestException } = require("@nestjs/common");
const { periodDates, today } = require("../common/finance");
const run = promisify(execFile);
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const decode = (value) =>
  value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    if (entity[0] === "#")
      return String.fromCodePoint(
        entity[1].toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16)
          : Number(entity.slice(1)),
      );
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity];
  });
const fail = (message) => {
  throw new BadRequestException(message);
};

function lines(words) {
  const result = [];
  for (const word of [...words].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let line = result.find((row) => Math.abs(row.y - word.y) < 2.5);
    if (!line) {
      line = { y: word.y, words: [] };
      result.push(line);
    }
    line.words.push(word);
  }
  return result.map((line) => ({
    ...line,
    words: line.words.sort((a, b) => a.x - b.x),
  }));
}

// DSOS e rreshton orën dy herë kur hapet sërish për prezencë: një "Not taken" dhe
// një me mësimdhënësin, me datë e orë të njëjtë. Numërohet një herë.
function repeatedLessons(pages, listed) {
  const times = pages.flatMap((words) =>
    lines(words)
      .map((line) => line.words.map((w) => w.text).join(" "))
      .filter((line) => !/Generated:/i.test(line))
      .flatMap(
        (line) =>
          line.match(/\b[A-Z][a-z]{2} \d{1,2}, \d{4} \d{1,2}:\d{2} [AP]M\b/g) ??
          [],
      ),
  );
  return times.length === listed ? listed - new Set(times).size : 0;
}

// Poppler emits escaped XML. Read coordinates rather than treating a wrapped
// name or a repeated page heading as another student's attendance row.
function parseClassReportXml(xml) {
  const pages = [...xml.matchAll(/<page\b[^>]*>([\s\S]*?)<\/page>/g)].map(
    (page) =>
      [...page[1].matchAll(/<word\s+([^>]+)>([\s\S]*?)<\/word>/g)].map(
        (match) => {
          const attrs = Object.fromEntries(
            [...match[1].matchAll(/(\w+)="([^"]+)"/g)].map((a) => [
              a[1],
              Number(a[2]),
            ]),
          );
          return {
            text: decode(match[2]),
            x: attrs.xMin,
            right: attrs.xMax,
            y: attrs.yMin,
            bottom: attrs.yMax,
          };
        },
      ),
  );
  if (!pages.length || pages.length > 40)
    fail("PDF-ja duhet të ketë tekst të lexueshëm dhe deri në 40 faqe.");
  const firstLines = lines(pages[0])
    .map((line) => line.words.map((w) => w.text).join(" "))
    .join("\n");
  const title = decode(xml.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
  const className = title.replace(/^Class Report\s*-\s*/i, "").trim();
  const periodMatch = firstLines.match(/Period:\s*(\w+)\s+(\d{4})/i);
  const month = months.findIndex(
    (value) => value.toLowerCase() === periodMatch?.[1].toLowerCase(),
  );
  if (!/^Class Report\s*-/i.test(title) || !periodMatch || month < 0)
    fail("Nuk u gjetën klasa dhe periudha në raportin DSOS.");
  const period = `${periodMatch[2]}-${String(month + 1).padStart(2, "0")}`;
  periodDates(period);
  if (period > today().slice(0, 7))
    fail("Nuk importohet vijueshmëri për muaj të ardhshëm.");
  const listed = Number(firstLines.match(/LESSONS\s+(\d+)\s+total/i)?.[1]);
  const lessonCount = listed - repeatedLessons(pages, listed);
  if (!Number.isInteger(lessonCount) || lessonCount < 1 || lessonCount > 1000)
    fail("Nuk u lexua numri i orëve te LESSONS.");
  const daysInMonth = new Date(
    Date.UTC(Number(periodMatch[2]), month + 1, 0),
  ).getUTCDate();
  const rows = [];
  const markedDays = new Set();
  for (const words of pages) {
    const header = words.find((w) => w.text === "STUDENT");
    if (!header) continue;
    const columns = words
      .filter((w) => Math.abs(w.y - header.y) < 3 && /^\d{2}$/.test(w.text))
      .sort((a, b) => a.x - b.x);
    if (
      columns.length !== daysInMonth ||
      columns.some((w, i) => Number(w.text) !== i + 1)
    )
      fail("Kolonat e ditëve në PDF janë të paplota.");
    const centers = columns.map((w) => (w.x + w.right) / 2);
    const step = centers[1] - centers[0];
    const left = centers[0] - step / 2;
    const legend = words.find((w) => w.text === "Present" && w.y > header.y);
    const bottom = legend?.y ?? Infinity;
    const tableWords = words.filter(
      (w) => w.y > header.bottom && w.y < bottom - 2,
    );
    const statusRows = lines(tableWords.filter((w) => w.x >= left)).filter(
      (line) => line.words.length >= daysInMonth * 0.7,
    );
    const nameLines = lines(tableWords.filter((w) => w.right < left));
    const names = [];
    for (const line of nameLines) {
      const height = Math.max(...line.words.map((w) => w.bottom - w.y));
      const previous = names.at(-1);
      if (!previous || line.y - previous.lastY > height * 2)
        names.push({
          y: line.y,
          bottom: Math.max(...line.words.map((w) => w.bottom)),
          lastY: line.y,
          parts: line.words.map((w) => w.text),
        });
      else {
        previous.parts.push(...line.words.map((w) => w.text));
        previous.lastY = line.y;
        previous.bottom = Math.max(...line.words.map((w) => w.bottom));
      }
    }
    if (names.length !== statusRows.length)
      fail(
        "Emrat dhe rreshtat e vijueshmërisë nuk përputhen. Eksportoni sërish PDF-në.",
      );
    for (let i = 0; i < statusRows.length; i++) {
      const line = statusRows[i];
      if (
        line.words.length !== daysInMonth ||
        line.y < names[i].y - 10 ||
        line.y > names[i].bottom + 10
      )
        fail("Rresht i paplotë ose emër i paqartë në PDF.");
      const counts = {
        present: 0,
        absent: 0,
        tardy: 0,
        undefined: 0,
        noAttendance: 0,
      };
      line.words.forEach((word, day) => {
        if (
          Math.abs((word.x + word.right) / 2 - centers[day]) > step / 3 ||
          !/^[PAUT-]$/.test(word.text)
        )
          fail("Shënim i panjohur ose kolonë e paqartë në PDF.");
        const key = {
          P: "present",
          A: "absent",
          T: "tardy",
          U: "undefined",
          "-": "noAttendance",
        }[word.text];
        counts[key]++;
        if (word.text !== "-") markedDays.add(day + 1);
      });
      const recorded =
        counts.present + counts.absent + counts.tardy + counts.undefined;
      if (recorded > lessonCount)
        fail("Shënimet e vijueshmërisë tejkalojnë numrin e orëve në raport.");
      rows.push({
        row: rows.length + 1,
        reportName: names[i].parts.join(""),
        totalLessons: lessonCount,
        absences: counts.absent,
        excusedAbsences: 0,
        sourceCounts: {
          ...counts,
          noAttendance: lessonCount - recorded,
          className,
          period,
        },
        period,
      });
    }
  }
  if (!rows.length || rows.length > 2000)
    fail("Raporti duhet të ketë 1 deri në 2000 nxënës me vijueshmëri.");
  if (markedDays.size !== lessonCount)
    fail(
      "Raporti ditor nuk dallon të gjitha orët e listuara. Nevojitet eksport me një shënim për secilën orë.",
    );
  return {
    rows,
    errors: [],
    report: {
      className,
      period,
      totalLessons: lessonCount,
      students: rows.length,
    },
  };
}

const escapeXml = (value) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Pa Poppler (Windows, macOS) fjalët dhe koordinatat lexohen me pdf.js.
async function readWithPdfjs(buffer) {
  const { getDocument, VerbosityLevel } =
    await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: false,
    verbosity: VerbosityLevel.ERRORS,
  });
  try {
    const document = await task.promise;
    if (document.numPages > 40)
      fail("PDF-ja duhet të ketë tekst të lexueshëm dhe deri në 40 faqe.");
    const { info } = await document.getMetadata();
    let xml = `<doc><title>${escapeXml(info.Title ?? "")}</title>`;
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const { height } = page.getViewport({ scale: 1 });
      const { items, styles } = await page.getTextContent();
      xml += "<page>";
      for (const item of items) {
        if (!item.str.trim()) continue;
        const size = Math.hypot(item.transform[2], item.transform[3]);
        const { ascent, descent } = styles[item.fontName] ?? {};
        const baseline = height - item.transform[5];
        const top = baseline - (ascent || 0.9) * size;
        const bottom = baseline - (descent || -0.2) * size;
        // pdf.js e kthen rreshtin bashkë; gjerësia e fjalëve ndahet sipas shkronjave.
        const letter = item.width / item.str.length;
        for (const word of item.str.matchAll(/\S+/g)) {
          const left = item.transform[4] + word.index * letter;
          xml += `<word xMin="${left}" yMin="${top}" xMax="${left + word[0].length * letter}" yMax="${bottom}">${escapeXml(word[0])}</word>`;
        }
      }
      xml += "</page>";
    }
    return `${xml}</doc>`;
  } finally {
    await task.destroy();
  }
}

async function parseClassReport(content) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(content) || content.length > 2800000)
    fail("Ngarkoni një PDF deri në 2 MB.");
  const buffer = Buffer.from(content, "base64");
  if (
    buffer.length > 2 * 1024 * 1024 ||
    !buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))
  )
    fail("Skedari PDF është i pavlefshëm ose tejkalon 2 MB.");
  const directory = await mkdtemp(join(tmpdir(), "erp-attendance-"));
  try {
    const path = join(directory, "report.pdf");
    await writeFile(path, buffer);
    const { stdout } = await run("pdftotext", ["-bbox-layout", path, "-"], {
      timeout: 15000,
      maxBuffer: 20 * 1024 * 1024,
    }).catch(async (error) => {
      if (error.code !== "ENOENT") throw error;
      return { stdout: await readWithPdfjs(buffer) };
    });
    return parseClassReportXml(stdout);
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    fail("PDF-ja nuk u lexua. Eksportoni raportin origjinal nga DSOS.");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const nameKey = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s'-]/g, "");

async function previewClassReport(db, parsed, dto) {
  // Nxënësi gjendet me emër te krejt regjistrimet e atij muaji; regjistrimi më i ri i pari.
  const { first, last } = periodDates(parsed.report.period);
  const enrollments = await db.enrollment.findMany({
    where: {
      startDate: { lte: last },
      OR: [{ endDate: null }, { endDate: { gte: first } }],
      student: { status: "ACTIVE" },
    },
    include: { student: true },
    orderBy: [{ startDate: "desc" }, { id: "asc" }],
  });
  const enrollmentOf = new Map();
  for (const e of enrollments)
    if (!enrollmentOf.has(e.student.id)) enrollmentOf.set(e.student.id, e);
  const students = [...enrollmentOf.values()].map((e) => e.student);
  const existing = await db.monthlyAttendance.findMany({
    where: {
      period: parsed.report.period,
      studentId: { in: students.map((s) => s.id) },
    },
  });
  const errors = [];
  const mapping = new Map();
  for (const entry of dto.matches ?? []) {
    if (mapping.has(entry.row) || !parsed.rows.some((r) => r.row === entry.row))
      fail("Lidhje e pavlefshme e rreshtave të PDF-së.");
    mapping.set(entry.row, entry.studentId);
  }
  const seen = new Set();
  const items = parsed.rows.map((row) => {
    const candidates = students.filter(
      (s) =>
        nameKey(`${s.firstName} ${s.lastName}`) === nameKey(row.reportName),
    );
    const student = mapping.has(row.row)
      ? students.find((s) => s.id === mapping.get(row.row))
      : candidates.length === 1
        ? candidates[0]
        : null;
    if (!student)
      errors.push({
        row: row.row,
        message:
          "Emri nuk u gjet. Zgjidheni nxënësin në listë ose regjistrojeni së pari.",
      });
    if (student && seen.has(student.id))
      errors.push({
        row: row.row,
        message:
          "I njëjti nxënës është lidhur me dy rreshta. Kontrolloni emrat.",
      });
    if (student) seen.add(student.id);
    const courseId = student ? enrollmentOf.get(student.id).courseId : null;
    const before = existing.find(
      (a) => a.studentId === student?.id && a.courseId === courseId,
    );
    if (
      before?.sourceCounts?.className &&
      before.sourceCounts.className !== parsed.report.className
    )
      errors.push({
        row: row.row,
        message:
          "Ka vijueshmëri nga një klasë tjetër për këtë nxënës në këtë muaj. Kërkohet kontroll para bashkimit.",
      });
    return {
      ...row,
      studentId: student?.id ?? null,
      studentName: student
        ? `${student.firstName} ${student.lastName}`
        : row.reportName,
      courseId,
      replacesExisting: !!before,
      revision: before?.updatedAt.toISOString() ?? null,
    };
  });
  const previewToken = createHash("sha256")
    .update(dto.content)
    .update(
      JSON.stringify({
        items,
        members: items.map(
          (row) => students.find((s) => s.id === row.studentId)?.version,
        ),
      }),
    )
    .digest("hex");
  return {
    items,
    errors,
    previewToken,
    valid: errors.length === 0,
    count: items.length,
    report: parsed.report,
    // Datëlindja i dallon dy nxënës me emër të njëjtë.
    students: students
      .map((s) => ({
        id: s.id,
        name: [
          `${s.firstName} ${s.lastName}`,
          s.birthDate?.toISOString().slice(0, 10),
        ]
          .filter(Boolean)
          .join(" · "),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "sq")),
  };
}

module.exports = { parseClassReport, parseClassReportXml, previewClassReport };

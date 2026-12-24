-- Shkolla ka vetëm dy nivele. Secili është një kurs me një grup të vetëm, pa instruktor;
-- kurset dhe grupet e vjetra çaktivizohen dhe mbeten për historikun.
ALTER TABLE "Group" ALTER COLUMN "instructorId" DROP NOT NULL;

INSERT INTO "Course" ("id", "name", "description", "monthlyPrice", "durationMonths") VALUES
  ('a0000000-0000-4000-8000-000000000007', 'Programim 7–14 vjeç', '', 40, 12),
  ('a0000000-0000-4000-8000-000000000015', 'Programim 15–18 vjeç', '', 40, 12);
INSERT INTO "Group" ("id", "name", "courseId", "days", "startTime", "durationMinutes", "capacity") VALUES
  ('b0000000-0000-4000-8000-000000000007', 'Programim 7–14 vjeç', 'a0000000-0000-4000-8000-000000000007', '{}', '00:00', 60, 100000),
  ('b0000000-0000-4000-8000-000000000015', 'Programim 15–18 vjeç', 'a0000000-0000-4000-8000-000000000015', '{}', '00:00', 60, 100000);

-- Një kurs aktiv për nxënës (më i riu) kalon në nivel sipas moshës. Kalojnë bashkë
-- regjistrimet, faturat dhe mungesat e atij kursi, që asnjë muaj të mos faturohet dy herë.
-- Shumat, pagesat dhe emrat e shkruar në fatura nuk ndryshojnë.
CREATE TEMP TABLE "_level_move" AS
SELECT DISTINCT ON (e."studentId")
  e."studentId",
  e."courseId",
  c."name" || ' / ' || g."name" AS "oldName",
  CASE WHEN age(current_date, s."birthDate") < interval '15 years'
    THEN 'a0000000-0000-4000-8000-000000000007'::uuid
    ELSE 'a0000000-0000-4000-8000-000000000015'::uuid END AS "newCourse",
  CASE WHEN age(current_date, s."birthDate") < interval '15 years'
    THEN 'b0000000-0000-4000-8000-000000000007'::uuid
    ELSE 'b0000000-0000-4000-8000-000000000015'::uuid END AS "newGroup"
FROM "Enrollment" e
JOIN "Student" s ON s."id" = e."studentId"
JOIN "Course" c ON c."id" = e."courseId"
JOIN "Group" g ON g."id" = e."groupId"
WHERE e."status" = 'ACTIVE' AND (e."endDate" IS NULL OR e."endDate" >= current_date)
ORDER BY e."studentId", e."startDate" DESC, e."createdAt" DESC, e."id";

UPDATE "Enrollment" t SET "courseId" = m."newCourse", "groupId" = m."newGroup", "version" = t."version" + 1
FROM "_level_move" m WHERE t."studentId" = m."studentId" AND t."courseId" = m."courseId";
UPDATE "Invoice" t SET "courseId" = m."newCourse", "groupId" = m."newGroup"
FROM "_level_move" m WHERE t."studentId" = m."studentId" AND t."courseId" = m."courseId";
UPDATE "MonthlyAttendance" t SET "courseId" = m."newCourse"
FROM "_level_move" m WHERE t."studentId" = m."studentId" AND t."courseId" = m."courseId";
UPDATE "Grade" t SET "courseId" = m."newCourse", "groupId" = m."newGroup"
FROM "_level_move" m WHERE t."studentId" = m."studentId" AND t."courseId" = m."courseId";

-- Grupi i vjetër mbetet si shënim te nxënësi.
UPDATE "Student" s SET
  "notes" = left(concat_ws(E'\n', nullif(s."notes", ''), 'Grupi i vjetër: ' || m."oldName"), 2000),
  "version" = s."version" + 1
FROM "_level_move" m WHERE s."id" = m."studentId";
DROP TABLE "_level_move";

UPDATE "Group" SET "status" = 'INACTIVE', "version" = "version" + 1
WHERE "id" NOT IN ('b0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000015') AND "status" = 'ACTIVE';
UPDATE "Course" SET "status" = 'INACTIVE', "version" = "version" + 1
WHERE "id" NOT IN ('a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000015') AND "status" = 'ACTIVE';

-- Instruktorët nuk hyjnë më në sistem; llogaritë nuk fshihen.
DELETE FROM "Session" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "role" = 'INSTRUCTOR');
UPDATE "User" SET "active" = false WHERE "role" = 'INSTRUCTOR';

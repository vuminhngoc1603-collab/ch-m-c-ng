-- Web sập cuối tháng 11/2026 (database Prisma Postgres bị khoá vì vượt hạn mức) nên không ai cho ăn / đóng cửa được.
-- Xoá các lượt bỏ bữa trong thời gian sập cho mọi người, hồi sinh con giáp chết vì bỏ bữa từ lúc sập, xoá phạt tương ứng,
-- rồi tính lại bộ đếm bỏ bữa. Chạy 1 lần khi deploy.
--
-- Thời gian sập: từ lần cho ăn thành công cuối cùng trước 30/11 9h14 (giờ VN, lúc ghi nhận lỗi),
-- nhưng không sớm hơn 28/11 0h (giờ VN), tới hết ngày 1/12 (giờ VN). (Cột thời gian lưu giờ UTC.)

CREATE TEMP TABLE outage AS
SELECT
  GREATEST(
    COALESCE((SELECT max("feedAt") FROM "Attendance" WHERE "feedAt" < TIMESTAMP '2026-11-30 02:14:00'), TIMESTAMP '2026-11-27 17:00:00'),
    TIMESTAMP '2026-11-27 17:00:00'
  ) AS s,
  -- Tính luôn cả ngày 1/12 (web vừa chạy lại, nhiều người chưa biết).
  GREATEST(
    COALESCE((SELECT min("feedAt") FROM "Attendance" WHERE "feedAt" > TIMESTAMP '2026-11-30 02:14:00'), TIMESTAMP '2026-12-01 17:00:00'),
    TIMESTAMP '2026-12-01 17:00:00'
  ) AS e;

-- 1. Lượt bỏ bữa (hoặc chưa quét) có khung cho ăn kết thúc trong lúc sập -> được miễn.
CREATE TEMP TABLE excused AS
SELECT a."id", a."userId"
FROM "Attendance" a JOIN "Shift" sh ON sh."id" = a."shiftId", outage o
WHERE a."feedStatus" IN ('MISSED', 'PENDING')
  AND (a."day"::date + sh."feedEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') > o.s
  AND (a."day"::date + sh."feedEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') < o.e;

UPDATE "Attendance" SET "feedStatus" = 'EXCUSED' WHERE "id" IN (SELECT "id" FROM excused);

-- Quên đóng cửa trong lúc sập (không ai trộm được) -> không tính.
UPDATE "Attendance" a SET "closeStatus" = 'SKIPPED'
FROM "Shift" sh, outage o
WHERE sh."id" = a."shiftId" AND a."closeStatus" = 'FORGOT' AND sh."closeEnd" IS NOT NULL
  AND (a."day"::date + sh."closeEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') > o.s
  AND (a."day"::date + sh."closeEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') < o.e
  AND NOT EXISTS (SELECT 1 FROM "Theft" t WHERE t."attendanceId" = a."id");

-- 2. Con giáp chết vì bỏ bữa từ lúc sập -> sống lại, xoá phạt. Mão đỡ đòn trong thời gian này -> trả lại lượt và xoá phạt.
CREATE TEMP TABLE revived AS
SELECT p."id", p."userId" FROM "Pet" p, outage o
WHERE p."status" = 'DEAD' AND p."diedAt" >= o.s AND p."deathReason" LIKE 'bỏ bữa%';

UPDATE "Pet" SET "status" = 'ALIVE', "diedAt" = NULL, "deathReason" = NULL WHERE "id" IN (SELECT "id" FROM revived);
DELETE FROM "Penalty" WHERE "petId" IN (SELECT "id" FROM revived) AND "reason" LIKE '%chết: bỏ bữa%';

CREATE TEMP TABLE mao_saved AS
SELECT DISTINCT pe."userId" FROM "Penalty" pe, outage o
WHERE pe."createdAt" >= o.s AND pe."reason" LIKE 'Mão đỡ đòn%bỏ bữa%';
DELETE FROM "Penalty" pe USING outage o WHERE pe."createdAt" >= o.s AND pe."reason" LIKE 'Mão đỡ đòn%bỏ bữa%';
DELETE FROM "SkillUse" su USING outage o WHERE su."zodiac" = 'MAO' AND su."createdAt" >= o.s AND su."note" LIKE 'Đỡ chết (bỏ bữa%';

-- Có con sống lại thì không cần cấp con mới nữa.
UPDATE "User" SET "regrantOn" = NULL WHERE "id" IN (SELECT "userId" FROM revived);

-- 3. Tính lại bộ đếm cho những người bị ảnh hưởng:
--    liên tiếp = số bữa bỏ sau lần cho ăn gần nhất (và sau lần chết gần nhất còn lại),
--    trong tháng = số bữa bỏ trong tháng hiện tại sau lần chết gần nhất còn lại trong tháng.
CREATE TEMP TABLE affected AS
SELECT "userId" FROM excused UNION SELECT "userId" FROM revived UNION SELECT "userId" FROM mao_saved;

CREATE TEMP TABLE slot_times AS
SELECT a."userId", a."feedStatus", a."day",
       (a."day"::date + sh."feedEnd" * INTERVAL '1 minute' - INTERVAL '7 hours') AS t
FROM "Attendance" a JOIN "Shift" sh ON sh."id" = a."shiftId"
WHERE a."userId" IN (SELECT "userId" FROM affected) AND a."feedStatus" IN ('FED', 'MISSED');

CREATE TEMP TABLE anchors AS
SELECT u."userId",
  GREATEST(
    COALESCE((SELECT max(t) FROM slot_times st WHERE st."userId" = u."userId" AND st."feedStatus" = 'FED'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(p."diedAt") FROM "Pet" p WHERE p."userId" = u."userId" AND p."status" = 'DEAD'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(pe."createdAt") FROM "Penalty" pe WHERE pe."userId" = u."userId"), TIMESTAMP '1970-01-01')
  ) AS streak_from,
  GREATEST(
    COALESCE((SELECT max(p."diedAt") FROM "Pet" p WHERE p."userId" = u."userId" AND p."status" = 'DEAD'), TIMESTAMP '1970-01-01'),
    COALESCE((SELECT max(pe."createdAt") FROM "Penalty" pe WHERE pe."userId" = u."userId"), TIMESTAMP '1970-01-01')
  ) AS month_from
FROM affected u;

WITH cur AS (SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS period)
UPDATE "User" usr
SET "missStreak" = (
      SELECT count(*)::int FROM slot_times st
      WHERE st."userId" = usr."id" AND st."feedStatus" = 'MISSED' AND st.t > an.streak_from
    ),
    "monthMissPeriod" = cur.period,
    "monthMisses" = (
      SELECT count(*)::int FROM slot_times st
      WHERE st."userId" = usr."id" AND st."feedStatus" = 'MISSED' AND st."day" LIKE cur.period || '-%' AND st.t > an.month_from
    )
FROM anchors an, cur
WHERE an."userId" = usr."id";

INSERT INTO "ActivityLog" ("id", "userId", "action", "createdAt")
SELECT 'outage-fix-' || "userId", "userId", 'admin.outageFix', now() FROM affected;

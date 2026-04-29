import { COURSE_ENROLLMENT, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import request from "supertest";

import { buildJsonbField } from "src/common/helpers/sqlHelpers";
import { FileService } from "src/file/file.service";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { lessons, studentCourses } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCategoryFactory } from "../../../test/factory/category.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

describe("LessonController (e2e) - lesson comments", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let categoryFactory: ReturnType<typeof createCategoryFactory>;
  let userFactory: ReturnType<typeof createUserFactory>;
  let courseFactory: ReturnType<typeof createCourseFactory>;
  let chapterFactory: ReturnType<typeof createChapterFactory>;
  let settingsFactory: ReturnType<typeof createSettingsFactory>;
  const password = "password123";

  beforeAll(async () => {
    const mockFileService = {
      getFileUrl: jest.fn().mockResolvedValue("http://example.com/file"),
    };

    const mockCacheManager = {
      get: jest.fn().mockResolvedValue(""),
      set: jest.fn().mockResolvedValue(""),
    };

    const { app: testApp } = await createE2ETest([
      {
        provide: FileService,
        useValue: mockFileService,
      },
      {
        provide: "CACHE_MANAGER",
        useValue: mockCacheManager,
      },
    ]);

    app = testApp;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    userFactory = createUserFactory(db);
    settingsFactory = createSettingsFactory(db);
    categoryFactory = createCategoryFactory(db);
    courseFactory = createCourseFactory(db);
    chapterFactory = createChapterFactory(db);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    await truncateTables(baseDb, [
      "lesson_comments",
      "student_lesson_progress",
      "student_chapter_progress",
      "student_courses",
      "lessons",
      "chapters",
      "courses",
      "users",
      "categories",
      "settings",
    ]);
  });

  beforeEach(async () => {
    await settingsFactory.create({ userId: null });
  });

  const enrollStudentToCourse = async (studentId: UUIDType, courseId: UUIDType) => {
    await db.insert(studentCourses).values({
      id: crypto.randomUUID(),
      studentId,
      courseId,
      status: COURSE_ENROLLMENT.ENROLLED,
      enrolledAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const createContentLesson = async (chapterId: UUIDType) => {
    const [lesson] = await db
      .insert(lessons)
      .values({
        id: crypto.randomUUID(),
        chapterId,
        type: LESSON_TYPES.CONTENT,
        title: buildJsonbField("en", "Test Lesson"),
        description: buildJsonbField("en", "Test description"),
        thresholdScore: null,
        attemptsLimit: null,
        quizCooldownInHours: null,
        displayOrder: 1,
        fileS3Key: null,
        fileType: null,
        isExternal: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .returning();

    return lesson;
  };

  it("should allow enrolled student to create a comment and list it (with author name + avatar)", async () => {
    const category = await categoryFactory.create();
    const contentCreator = await userFactory.create({ role: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR });
    const student = await userFactory
      .withCredentials({ password })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT, avatarReference: "avatar-key" });
    const cookies = await cookieFor(student, app);

    const course = await courseFactory.create({
      authorId: contentCreator.id,
      categoryId: category.id,
      status: "published",
      settings: { lessonSequenceEnabled: false, lessonCommentsEnabled: true, quizFeedbackEnabled: true },
    });
    const chapter = await chapterFactory.create({ courseId: course.id });
    await enrollStudentToCourse(student.id, course.id);
    const lesson = await createContentLesson(chapter.id);

    const emptyList = await request(app.getHttpServer())
      .get(`/api/lesson/${lesson.id}/comments`)
      .set("Cookie", cookies)
      .expect(200);

    expect(emptyList.body.data).toEqual([]);

    const created = await request(app.getHttpServer())
      .post(`/api/lesson/${lesson.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Hello world" })
      .expect(201);

    expect(created.body.data.content).toBe("Hello world");
    expect(created.body.data.author.name).toContain(student.firstName);
    expect(created.body.data.author.avatarUrl).toBe("http://example.com/file");
    expect(created.body.data.parentCommentId).toBeNull();

    const list = await request(app.getHttpServer())
      .get(`/api/lesson/${lesson.id}/comments`)
      .set("Cookie", cookies)
      .expect(200);

    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].content).toBe("Hello world");
    expect(list.body.data[0].replies).toEqual([]);
  });

  it("should allow one-level replies and reject cross-lesson replies", async () => {
    const category = await categoryFactory.create();
    const contentCreator = await userFactory.create({ role: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR });
    const student = await userFactory
      .withCredentials({ password })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });
    const cookies = await cookieFor(student, app);

    const course = await courseFactory.create({
      authorId: contentCreator.id,
      categoryId: category.id,
      status: "published",
      settings: { lessonSequenceEnabled: false, lessonCommentsEnabled: true, quizFeedbackEnabled: true },
    });
    const chapter = await chapterFactory.create({ courseId: course.id });
    await enrollStudentToCourse(student.id, course.id);

    const lesson1 = await createContentLesson(chapter.id);
    const lesson2 = await createContentLesson(chapter.id);

    const parent = await request(app.getHttpServer())
      .post(`/api/lesson/${lesson1.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Parent" })
      .expect(201);

    const parentId = parent.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/lesson/${lesson1.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Reply", parentCommentId: parentId })
      .expect(201);

    const list = await request(app.getHttpServer())
      .get(`/api/lesson/${lesson1.id}/comments`)
      .set("Cookie", cookies)
      .expect(200);

    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].replies).toHaveLength(1);
    expect(list.body.data[0].replies[0].parentCommentId).toBe(parentId);

    const other = await request(app.getHttpServer())
      .post(`/api/lesson/${lesson2.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Other parent" })
      .expect(201);

    const otherParentId = other.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/lesson/${lesson1.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Bad reply", parentCommentId: otherParentId })
      .expect(403);
  });

  it("should deny non-enrolled users from listing/creating comments", async () => {
    const category = await categoryFactory.create();
    const contentCreator = await userFactory.create({ role: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR });
    const student = await userFactory
      .withCredentials({ password })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });
    const cookies = await cookieFor(student, app);

    const course = await courseFactory.create({
      authorId: contentCreator.id,
      categoryId: category.id,
      status: "published",
      settings: { lessonSequenceEnabled: false, lessonCommentsEnabled: true, quizFeedbackEnabled: true },
    });
    const chapter = await chapterFactory.create({ courseId: course.id });
    const lesson = await createContentLesson(chapter.id);

    await request(app.getHttpServer())
      .get(`/api/lesson/${lesson.id}/comments`)
      .set("Cookie", cookies)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/lesson/${lesson.id}/comments`)
      .set("Cookie", cookies)
      .send({ content: "Nope" })
      .expect(403);
  });
});

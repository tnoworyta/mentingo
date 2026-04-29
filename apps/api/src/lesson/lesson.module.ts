import { forwardRef, Module } from "@nestjs/common";

import { AiModule } from "src/ai/ai.module";
import { CourseModule } from "src/courses/course.module";
import { FileModule } from "src/file/files.module";
import { IngestionModule } from "src/ingestion/ingestion.module";
import { LocalizationModule } from "src/localization/localization.module";
import { LocalizationService } from "src/localization/localization.service";
import { PermissionsModule } from "src/permissions/permissions.module";
import { QuestionsModule } from "src/questions/question.module";
import { StudentLessonProgressModule } from "src/studentLessonProgress/studentLessonProgress.module";

import { LessonController } from "./lesson.controller";
import { AdminLessonRepository } from "./repositories/adminLesson.repository";
import { LessonRepository } from "./repositories/lesson.repository";
import { LessonCommentsRepository } from "./repositories/lessonComments.repository";
import { AdminLessonService } from "./services/adminLesson.service";
import { LessonService } from "./services/lesson.service";
import { LessonCommentsService } from "./services/lessonComments.service";

@Module({
  imports: [
    FileModule,
    QuestionsModule,
    StudentLessonProgressModule,
    AiModule,
    IngestionModule,
    LocalizationModule,
    PermissionsModule,
    forwardRef(() => CourseModule),
  ],
  controllers: [LessonController],
  providers: [
    LessonRepository,
    LessonCommentsRepository,
    AdminLessonService,
    AdminLessonRepository,
    LessonService,
    LessonCommentsService,
    LocalizationService,
  ],
  exports: [
    AdminLessonService,
    AdminLessonRepository,
    LessonRepository,
    LessonService,
    LessonCommentsService,
  ],
})
export class LessonModule {}

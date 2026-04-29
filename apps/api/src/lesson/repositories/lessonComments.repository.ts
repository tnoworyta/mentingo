import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { lessonComments, users } from "src/storage/schema";

export type LessonCommentRow = {
  id: UUIDType;
  lessonId: UUIDType;
  authorId: UUIDType;
  parentCommentId: UUIDType | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  tenantId: UUIDType;
  authorFirstName: string;
  authorLastName: string;
  authorAvatarReference: string | null;
};

@Injectable()
export class LessonCommentsRepository {
  constructor(@Inject("DB") private readonly db: DatabasePg) {}

  async listForLesson(lessonId: UUIDType, tenantId: UUIDType): Promise<LessonCommentRow[]> {
    return this.db
      .select({
        id: lessonComments.id,
        lessonId: lessonComments.lessonId,
        authorId: lessonComments.authorId,
        parentCommentId: lessonComments.parentCommentId,
        content: lessonComments.content,
        createdAt: lessonComments.createdAt,
        updatedAt: lessonComments.updatedAt,
        tenantId: lessonComments.tenantId,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        authorAvatarReference: users.avatarReference,
      })
      .from(lessonComments)
      .innerJoin(users, eq(users.id, lessonComments.authorId))
      .where(and(eq(lessonComments.lessonId, lessonId), eq(lessonComments.tenantId, tenantId)))
      .orderBy(desc(lessonComments.createdAt));
  }

  async createComment(input: {
    lessonId: UUIDType;
    authorId: UUIDType;
    tenantId: UUIDType;
    content: string;
    parentCommentId?: UUIDType | null;
  }): Promise<{ id: UUIDType }> {
    const [row] = await this.db
      .insert(lessonComments)
      .values({
        lessonId: input.lessonId,
        authorId: input.authorId,
        tenantId: input.tenantId,
        content: input.content,
        parentCommentId: input.parentCommentId ?? null,
      })
      .returning({ id: lessonComments.id });

    return row;
  }

  async getTopLevelCommentIds(lessonId: UUIDType, tenantId: UUIDType): Promise<UUIDType[]> {
    const rows = await this.db
      .select({ id: lessonComments.id })
      .from(lessonComments)
      .where(
        and(
          eq(lessonComments.lessonId, lessonId),
          eq(lessonComments.tenantId, tenantId),
          isNull(lessonComments.parentCommentId),
        ),
      );

    return rows.map((r) => r.id);
  }

  async getCommentById(
    commentId: UUIDType,
    tenantId: UUIDType,
  ): Promise<{ id: UUIDType; lessonId: UUIDType; parentCommentId: UUIDType | null } | null> {
    const [row] = await this.db
      .select({
        id: lessonComments.id,
        lessonId: lessonComments.lessonId,
        parentCommentId: lessonComments.parentCommentId,
      })
      .from(lessonComments)
      .where(and(eq(lessonComments.id, commentId), eq(lessonComments.tenantId, tenantId)))
      .limit(1);

    return row ?? null;
  }

  async getCommentsByIds(commentIds: UUIDType[], tenantId: UUIDType): Promise<LessonCommentRow[]> {
    if (commentIds.length === 0) return [];

    return this.db
      .select({
        id: lessonComments.id,
        lessonId: lessonComments.lessonId,
        authorId: lessonComments.authorId,
        parentCommentId: lessonComments.parentCommentId,
        content: lessonComments.content,
        createdAt: lessonComments.createdAt,
        updatedAt: lessonComments.updatedAt,
        tenantId: lessonComments.tenantId,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        authorAvatarReference: users.avatarReference,
      })
      .from(lessonComments)
      .innerJoin(users, eq(users.id, lessonComments.authorId))
      .where(and(inArray(lessonComments.id, commentIds), eq(lessonComments.tenantId, tenantId)));
  }
}


import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";

import { FileService } from "src/file/file.service";

import { LessonRepository } from "../repositories/lesson.repository";
import { LessonCommentsRepository } from "../repositories/lessonComments.repository";

import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

export type LessonCommentAuthor = {
  id: UUIDType;
  name: string;
  avatarUrl: string | null;
};

export type LessonComment = {
  id: UUIDType;
  content: string;
  createdAt: string;
  updatedAt: string;
  parentCommentId: UUIDType | null;
  author: LessonCommentAuthor;
};

export type LessonCommentThread = LessonComment & { replies: LessonComment[] };

@Injectable()
export class LessonCommentsService {
  constructor(
    private readonly lessonRepository: LessonRepository,
    private readonly lessonCommentsRepository: LessonCommentsRepository,
    private readonly fileService: FileService,
  ) {}

  private async assertEnrolled(lessonId: UUIDType, currentUser: CurrentUserType) {
    const lesson = await this.lessonRepository.getLessonDetails(lessonId, currentUser.userId);
    if (!lesson) throw new NotFoundException("Lesson not found");
    if (!lesson.isEnrolled) throw new ForbiddenException("You don't have access to this lesson");
    if (!lesson.lessonCommentsEnabled)
      throw new ForbiddenException("Lesson comments are disabled for this course");
  }

  private async buildAvatarUrl(avatarReference: string | null): Promise<string | null> {
    if (!avatarReference) return null;

    try {
      return await this.fileService.getFileUrl(avatarReference);
    } catch {
      return null;
    }
  }

  async listComments(lessonId: UUIDType, currentUser: CurrentUserType): Promise<LessonCommentThread[]> {
    await this.assertEnrolled(lessonId, currentUser);

    const rows = await this.lessonCommentsRepository.listForLesson(lessonId, currentUser.tenantId);

    const comments: LessonComment[] = await Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        content: row.content,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        parentCommentId: row.parentCommentId,
        author: {
          id: row.authorId,
          name: `${row.authorFirstName} ${row.authorLastName}`.trim(),
          avatarUrl: await this.buildAvatarUrl(row.authorAvatarReference),
        },
      })),
    );

    const byId = new Map<UUIDType, LessonComment>();
    for (const c of comments) byId.set(c.id, c);

    const threads: LessonCommentThread[] = [];
    for (const comment of comments) {
      if (comment.parentCommentId) continue;
      threads.push({ ...comment, replies: [] });
    }

    const threadById = new Map<UUIDType, LessonCommentThread>();
    for (const thread of threads) threadById.set(thread.id, thread);

    for (const comment of comments) {
      if (!comment.parentCommentId) continue;
      const parentThread = threadById.get(comment.parentCommentId);
      if (parentThread) parentThread.replies.push(comment);
    }

    // Ensure replies are newest-first (same as main list)
    for (const thread of threads) {
      thread.replies.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
    }

    // Ensure threads newest-first
    threads.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

    return threads;
  }

  async createComment(
    lessonId: UUIDType,
    currentUser: CurrentUserType,
    input: { content: string; parentCommentId?: UUIDType | null },
  ): Promise<LessonComment> {
    await this.assertEnrolled(lessonId, currentUser);

    const trimmed = input.content.trim();
    if (!trimmed) throw new BadRequestException("Comment content cannot be empty");

    if (input.parentCommentId) {
      const parent = await this.lessonCommentsRepository.getCommentById(
        input.parentCommentId,
        currentUser.tenantId,
      );
      if (!parent) throw new NotFoundException("Parent comment not found");
      if (parent.lessonId !== lessonId)
        throw new ForbiddenException("Parent comment does not belong to this lesson");
      if (parent.parentCommentId)
        throw new ForbiddenException("Replies can only be one level deep");
    }

    const { id } = await this.lessonCommentsRepository.createComment({
      lessonId,
      authorId: currentUser.userId,
      tenantId: currentUser.tenantId,
      content: trimmed,
      parentCommentId: input.parentCommentId ?? null,
    });

    const [row] = await this.lessonCommentsRepository.getCommentsByIds([id], currentUser.tenantId);
    if (!row) throw new NotFoundException("Comment not found");

    return {
      id: row.id,
      content: row.content,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      parentCommentId: row.parentCommentId,
      author: {
        id: row.authorId,
        name: `${row.authorFirstName} ${row.authorLastName}`.trim(),
        avatarUrl: await this.buildAvatarUrl(row.authorAvatarReference),
      },
    };
  }
}

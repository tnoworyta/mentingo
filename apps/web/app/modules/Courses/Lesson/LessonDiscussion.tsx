import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateLessonComment } from "~/api/mutations/useCreateLessonComment";
import { useCurrentUser } from "~/api/queries";
import { useLessonComments } from "~/api/queries/useLessonComments";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";

type LessonDiscussionProps = {
  lessonId: string;
};

export function LessonDiscussion({ lessonId }: LessonDiscussionProps) {
  const { t } = useTranslation();
  const { data: currentUser } = useCurrentUser();
  const { data: threads, isLoading } = useLessonComments(lessonId);
  const { mutateAsync: createComment, isPending } = useCreateLessonComment();

  const [newComment, setNewComment] = useState("");
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const userName = useMemo(() => {
    const firstName = currentUser?.firstName ?? "";
    const lastName = currentUser?.lastName ?? "";
    return `${firstName} ${lastName}`.trim() || currentUser?.email || "";
  }, [currentUser]);

  const handleSubmitNew = async () => {
    const content = newComment.trim();
    if (!content) return;
    await createComment({ lessonId, data: { content } });
    setNewComment("");
  };

  const handleSubmitReply = async (parentCommentId: string) => {
    const content = replyText.trim();
    if (!content) return;
    await createComment({ lessonId, data: { content, parentCommentId } });
    setReplyText("");
    setReplyToId(null);
  };

  return (
    <div className="mt-10 flex w-full flex-col gap-4 rounded-lg bg-white p-6 sm:px-10 3xl:px-8">
      <p className="h6 text-neutral-950">{t("common.comments", { defaultValue: "Comments" })}</p>

      <div className="flex gap-3">
        <UserAvatar
          userName={userName || "User"}
          profilePictureUrl={currentUser?.profilePictureUrl}
          className="h-9 w-9"
        />
        <div className="flex flex-1 flex-col gap-2">
          <Textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder={t("common.commentsPlaceholder", {
              defaultValue: "Write a comment…",
            })}
            className="min-h-[96px]"
          />
          <div className="flex justify-end">
            <Button onClick={handleSubmitNew} disabled={isPending || !newComment.trim()}>
              {t("common.submit", { defaultValue: "Submit" })}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {isLoading ? (
          <p className="body-sm-md text-neutral-600">
            {t("common.loading", { defaultValue: "Loading…" })}
          </p>
        ) : null}

        {(threads ?? []).map((thread) => {
          return (
            <div key={thread.id} className="flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex gap-3">
                <UserAvatar
                  userName={thread.author.name}
                  profilePictureUrl={thread.author.avatarUrl}
                  className="h-9 w-9"
                />
                <div className="min-w-0 flex-1">
                  <p className="body-sm-md text-neutral-950">{thread.author.name}</p>
                  <p className="body-base text-neutral-800 break-words">{thread.content}</p>
                  <div className="mt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReplyToId((prev) => (prev === thread.id ? null : thread.id));
                        setReplyText("");
                      }}
                      className="px-2"
                    >
                      {t("common.reply", { defaultValue: "Reply" })}
                    </Button>
                  </div>
                </div>
              </div>

              {thread.replies?.length ? (
                <div className="flex flex-col gap-3 pl-6">
                  {thread.replies.map((reply) => (
                    <div key={reply.id} className="flex gap-3">
                      <UserAvatar
                        userName={reply.author.name}
                        profilePictureUrl={reply.author.avatarUrl}
                        className="h-8 w-8"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="body-sm-md text-neutral-950">{reply.author.name}</p>
                        <p className="body-base text-neutral-800 break-words">{reply.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {replyToId === thread.id ? (
                <div className={cn("flex flex-col gap-2 pl-12")}>
                  <Textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={t("common.replyPlaceholder", {
                      defaultValue: "Write a reply…",
                    })}
                    className="min-h-[80px]"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReplyToId(null);
                        setReplyText("");
                      }}
                    >
                      {t("common.cancel", { defaultValue: "Cancel" })}
                    </Button>
                    <Button
                      onClick={() => handleSubmitReply(thread.id)}
                      disabled={isPending || !replyText.trim()}
                    >
                      {t("common.submit", { defaultValue: "Submit" })}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}

        {!isLoading && (threads?.length ?? 0) === 0 ? (
          <p className="body-sm-md text-neutral-600">
            {t("common.noCommentsYet", { defaultValue: "No comments yet." })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

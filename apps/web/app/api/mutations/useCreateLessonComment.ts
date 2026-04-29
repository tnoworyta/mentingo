import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { useToast } from "~/components/ui/use-toast";

import { ApiClient } from "../api-client";
import { lessonCommentsQueryOptions } from "../queries/useLessonComments";
import { queryClient } from "../queryClient";

import type { CreateLessonCommentBody } from "../generated-api";

type CreateLessonCommentOptions = {
  lessonId: string;
  data: CreateLessonCommentBody;
};

export function useCreateLessonComment() {
  const { toast } = useToast();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: async (options: CreateLessonCommentOptions) => {
      const response = await ApiClient.api.lessonControllerCreateLessonComment(
        options.lessonId,
        options.data,
      );
      return response.data;
    },
    onSuccess: (_, { lessonId }) => {
      queryClient.invalidateQueries(lessonCommentsQueryOptions(lessonId));
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        return toast({
          description: error.response?.data.message ?? t("common.toast.error"),
          variant: "destructive",
        });
      }

      toast({
        description: error.message,
        variant: "destructive",
      });
    },
  });
}


import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import type { GetLessonCommentsResponse } from "../generated-api";

export const lessonCommentsQueryOptions = (lessonId: string) =>
  queryOptions({
    enabled: !!lessonId,
    queryKey: ["lessonComments", lessonId],
    queryFn: async () => {
      const response = await ApiClient.api.lessonControllerGetLessonComments(lessonId);
      return response.data;
    },
    select: (data: GetLessonCommentsResponse) => data.data,
  });

export function useLessonComments(lessonId: string) {
  return useQuery(lessonCommentsQueryOptions(lessonId));
}


import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { clearLegacyKeys, readLegacyExams, type OwnExam } from "@/lib/own";
import { deleteOwnExam, deleteOwnExamsForTerm, fetchOwnExams, OwnApiError, saveOwnExam } from "@/lib/ownApi";

const NONE: OwnExam[] = [];

type Edit = (list: OwnExam[]) => OwnExam[];

function isUnauthorized(error: unknown) {
  return error instanceof OwnApiError && error.kind === "unauthorized";
}

function shown(error: Error | null) {
  return error !== null && !isUnauthorized(error);
}

function replaceOrAdd(list: OwnExam[], exam: OwnExam) {
  return list.some((item) => item.id === exam.id) ? list.map((item) => (item.id === exam.id ? exam : item)) : [...list, exam];
}

function putBack(list: OwnExam[], removed: OwnExam[]) {
  return [...list, ...removed.filter((exam) => !list.some((item) => item.id === exam.id))];
}

export function useOwnExams(owner: string, token: string, onUnauthorized?: () => void) {
  const client = useQueryClient();
  const key = ["own", token];
  const endSession = useRef(onUnauthorized);
  useEffect(() => {
    endSession.current = onUnauthorized;
  }, [onUnauthorized]);

  function failed(error: unknown) {
    if (isUnauthorized(error)) endSession.current?.();
  }

  function current() {
    return client.getQueryData<OwnExam[]>(key) ?? NONE;
  }

  function edit(change: Edit) {
    client.setQueryData<OwnExam[]>(key, (list) => (list ? change(list) : list));
  }

  const query = useQuery({ queryKey: key, queryFn: () => fetchOwnExams(token), enabled: Boolean(token), retry: false });

  useEffect(() => failed(query.error), [query.error]);

  const save = useMutation({
    mutationFn: (exam: OwnExam) => saveOwnExam(token, exam),
    onMutate: async (exam) => {
      await client.cancelQueries({ queryKey: key });
      const previous = current().find((item) => item.id === exam.id);
      edit((list) => replaceOrAdd(list, exam));
      return { previous };
    },
    onSuccess: (saved) => edit((list) => replaceOrAdd(list, saved)),
    onError: (error, exam, context) => {
      edit((list) => (context?.previous ? replaceOrAdd(list, context.previous) : list.filter((item) => item.id !== exam.id)));
      failed(error);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteOwnExam(token, id),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: key });
      const removed = current().filter((item) => item.id === id);
      edit((list) => list.filter((item) => item.id !== id));
      return { removed };
    },
    onError: (error, _id, context) => {
      edit((list) => putBack(list, context?.removed ?? []));
      failed(error);
    },
  });

  const removeAll = useMutation({
    mutationFn: (term: string) => deleteOwnExamsForTerm(token, term),
    onMutate: async (term) => {
      await client.cancelQueries({ queryKey: key });
      const removed = current().filter((item) => item.term === term);
      edit((list) => list.filter((item) => item.term !== term));
      return { removed };
    },
    onError: (error, _term, context) => {
      edit((list) => putBack(list, context?.removed ?? []));
      failed(error);
    },
  });

  const migrated = useRef<string | null>(null);
  useEffect(() => {
    if (!query.isSuccess || migrated.current === token) return;
    migrated.current = token;
    const legacy = readLegacyExams(owner);
    if (legacy.keys.length === 0) return;
    const onServer = new Set(query.data.map((exam) => exam.id));
    const pending = legacy.exams.filter((exam) => !onServer.has(exam.id));
    async function upload() {
      try {
        for (const exam of pending) {
          const saved = await saveOwnExam(token, exam);
          client.setQueryData<OwnExam[]>(["own", token], (list) => (list ? replaceOrAdd(list, saved) : list));
        }
        clearLegacyKeys(legacy.keys);
      } catch (error) {
        failed(error);
      }
    }
    void upload();
  }, [client, query.isSuccess, query.data, token, owner]);

  return {
    own: query.data ?? NONE,
    isLoading: query.isPending,
    error: shown(remove.error) || shown(removeAll.error) ? ("delete" as const) : shown(query.error) && !query.data ? ("load" as const) : null,
    save: async (exam: OwnExam) => {
      await save.mutateAsync(exam);
    },
    remove: (id: string) => remove.mutate(id),
    removeAll: (term: string) => removeAll.mutate(term),
  };
}

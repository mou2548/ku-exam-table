import { useState } from "react";
import { loadOwnExams, saveOwnExams, type OwnExam } from "@/lib/own";

export function useOwnExams(owner: string) {
  const [own, setOwn] = useState<OwnExam[]>(() => loadOwnExams(owner));

  function commit(next: OwnExam[]) {
    setOwn(next);
    saveOwnExams(owner, next);
  }

  return {
    own,
    add: (exam: OwnExam) => commit([...own, exam]),
    update: (exam: OwnExam) => commit(own.map((item) => (item.id === exam.id ? exam : item))),
    remove: (id: string) => commit(own.filter((item) => item.id !== id)),
    removeAll: (term: string) => commit(own.filter((item) => item.term !== term)),
  };
}

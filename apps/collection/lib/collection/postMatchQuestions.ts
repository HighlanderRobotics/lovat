import AsyncStorage from "@react-native-async-storage/async-storage";
import { get, useUrlPrefix } from "../lovatAPI/lovatAPI";
import { useTeamStore } from "../storage/userStores";
import { loadPrivateQuestionsFrom } from "./privateQuestionCache";

export { complete } from "./privateQuestionCache";
export type { Definition, Question } from "./privateQuestionCache";

export function loadPrivateQuestions(owner: number, signal: AbortSignal) {
  return loadPrivateQuestionsFrom(
    {
      team: () => useTeamStore.getState(),
      origin: () => useUrlPrefix.getState().getUrlPrefix(),
      fetchQuestions: (signal) =>
        get("/collection/post-match-questions", { signal }),
      storage: AsyncStorage,
    },
    owner,
    signal,
  );
}

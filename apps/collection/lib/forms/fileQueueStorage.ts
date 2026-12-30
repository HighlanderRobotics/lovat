import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { v5 } from "uuid";
import { createJournalStorage } from "./journalStorage";

const dir = () => new Directory(Paths.document, "custom-form-queue");
function filename(key: string, generation: "a" | "b") {
  return new File(dir(), v5(key, v5.URL) + "." + generation + ".json");
}
// Write the inactive generation before committing its small AsyncStorage
// pointer. Photos and reports can exceed SQLite's per-row size safely.
export const fileQueueStorage = createJournalStorage(AsyncStorage, {
  async read(key, generation) {
    return filename(key, generation).text();
  },
  async write(key, generation, raw) {
    dir().create({ idempotent: true, intermediates: true });
    const file = filename(key, generation);
    file.create({ overwrite: true });
    file.write(raw);
  },
  async remove(key, generation) {
    const file = filename(key, generation);
    if (file.exists) file.delete();
  },
});
export function clearFormQueueFiles() {
  const folder = dir();
  if (folder.exists) folder.delete();
}

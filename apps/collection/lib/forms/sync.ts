import type { Pending } from "./model";
type Upload = (body: {
  responseId: string;
  revision: string;
  questionId: string;
  index: number;
  data: string;
}) => Promise<Response>;
type Submit = (body: Pending["submission"]) => Promise<Response>;

// Keep the original immutable local record until the final response is acknowledged.
// Each photo is content-addressed on the server; retries after lost acknowledgements
// safely re-upload that same object. Never send local image data in the final body.
export async function syncForm(
  item: Pending,
  assertScope: () => void,
  upload: Upload,
  submit: Submit,
  checkpoint: (
    uploaded: Record<string, string>,
  ) => Promise<void> = async () => {},
) {
  if (item.legacy) {
    assertScope();
    return submit(item.submission);
  }
  const answers = { ...item.submission.answers };
  const uploaded = { ...item.uploaded };
  for (const [questionId, value] of Object.entries(answers)) {
    if (!Array.isArray(value)) continue;
    const updated = value.slice();
    for (let index = 0; index < value.length; index++) {
      const data = value[index];
      if (!data.startsWith("data:image/")) continue;
      assertScope();
      const key = JSON.stringify([questionId, index]);
      if (uploaded[key]) {
        updated[index] = uploaded[key];
        continue;
      }
      const result = await upload({
        responseId: item.submission.id,
        revision: item.submission.revision,
        questionId,
        index,
        data,
      });
      assertScope();
      if (!result.ok) return result;
      const receipt = await result.json().catch(() => null);
      assertScope();
      if (
        typeof receipt?.ref !== "string" ||
        !/^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/.test(
          receipt.ref,
        )
      )
        throw new Error("Photo upload acknowledgement was invalid.");
      uploaded[key] = receipt.ref;
      await checkpoint({ ...uploaded });
      updated[index] = receipt.ref;
    }
    answers[questionId] = updated;
  }
  assertScope();
  return submit({ ...item.submission, answers });
}

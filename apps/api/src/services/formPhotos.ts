import { createHash } from "node:crypto";
import { HttpError } from "../errors.js";

export interface FormPhotoBucket {
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  read(key: string): Promise<{ bytes: Uint8Array; type: string }>;
}

export function configuredFormPhotoBucket(
  env: NodeJS.ProcessEnv,
): FormPhotoBucket | undefined {
  const {
    FORM_PHOTOS_BUCKET: bucket,
    FORM_PHOTOS_ENDPOINT: endpoint,
    FORM_PHOTOS_ACCESS_KEY_ID: accessKeyId,
    FORM_PHOTOS_SECRET_ACCESS_KEY: secretAccessKey,
  } = env;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey)
    return undefined;
  const client = new Bun.S3Client({
    bucket,
    endpoint,
    accessKeyId,
    secretAccessKey,
    region: env.FORM_PHOTOS_REGION ?? "auto",
  });
  return {
    async put(key, bytes, type) {
      await client.file(key).write(bytes, { type });
    },
    exists: (key) => client.file(key).exists(),
    async read(key) {
      const file = client.file(key);
      const stat = await file.stat();
      if (stat.size > 675000) throw new Error("Oversized object");
      return {
        bytes: new Uint8Array(await file.arrayBuffer()),
        type: stat.type,
      };
    },
  };
}
export function requireBucket(bucket: FormPhotoBucket | undefined) {
  if (!bucket)
    throw new HttpError(
      503,
      "PHOTO_STORAGE_UNAVAILABLE",
      "Photo storage is temporarily unavailable",
    );
  return bucket;
}
const sha = (value: string | Uint8Array) =>
  createHash("sha256").update(value).digest("hex");
const token = "lovat-photo:";
export type PhotoScope = {
  owner: number;
  form: string;
  scout: string;
  response: string;
  question: string;
  index: number;
};
function prefix(scope: PhotoScope) {
  return (
    [
      "forms",
      scope.owner,
      sha(scope.form),
      sha(scope.scout),
      sha(scope.response),
      sha(scope.question),
      scope.index,
    ].join("/") + "/"
  );
}
export function photoKey(ref: string) {
  if (
    !/^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/.test(
      ref,
    )
  )
    return null;
  return ref.slice(token.length);
}
export function photoOwner(ref: string) {
  return photoKey(ref)?.split("/")[1];
}
export function decodePhoto(data: string) {
  const match = /^data:image\/(jpeg|png|webp);base64,([a-z\d+/]+={0,2})$/i.exec(
    data,
  );
  if (!match || data.length > 900000)
    throw new HttpError(400, "INVALID_PHOTO", "Invalid or oversized photo");
  const bytes = Buffer.from(match[2], "base64");
  const type = match[1].toLowerCase();
  const valid =
    type === "jpeg"
      ? bytes.length > 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
      : type === "png"
        ? bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid || bytes.toString("base64") !== match[2])
    throw new HttpError(400, "INVALID_PHOTO", "Invalid image data");
  return { bytes, type: "image/" + type };
}
export async function storePhoto(
  bucket: FormPhotoBucket | undefined,
  scope: PhotoScope,
  data: string,
) {
  const { bytes, type } = decodePhoto(data);
  const key = prefix(scope) + sha(bytes);
  try {
    await requireBucket(bucket).put(key, bytes, type);
  } catch {
    throw new HttpError(
      503,
      "PHOTO_STORAGE_UNAVAILABLE",
      "Photo storage is temporarily unavailable",
    );
  }
  return token + key;
}
export async function verifyPhoto(
  bucket: FormPhotoBucket | undefined,
  scope: PhotoScope,
  ref: string,
) {
  const key = photoKey(ref);
  if (!key || !key.startsWith(prefix(scope)))
    throw new HttpError(
      400,
      "INVALID_PHOTO_REFERENCE",
      "Photo does not belong to this response",
    );
  let exists: boolean;
  try {
    exists = await requireBucket(bucket).exists(key);
  } catch {
    throw new HttpError(
      503,
      "PHOTO_STORAGE_UNAVAILABLE",
      "Photo storage is temporarily unavailable",
    );
  }
  if (!exists)
    throw new HttpError(
      409,
      "PHOTO_MISSING",
      "An attachment needs to be uploaded again",
    );
  return ref;
}

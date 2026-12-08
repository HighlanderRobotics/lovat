import { db } from "./db";
import {
  enqueueImport,
  jobKinds,
  retryPausedImport,
  type JobKind,
} from "./scheduler";

const [kind, target, option, ...extra] = process.argv.slice(2);

try {
  if (!kind || !target || !jobKinds.includes(kind as JobKind)) {
    throw new Error(`Usage: bun run enqueue <${jobKinds.join("|")}> <target>`);
  }

  if (
    option === "--retry-paused" &&
    kind === "tournament-details" &&
    !extra.length
  ) {
    if (!(await retryPausedImport(db, target))) {
      throw new Error("No paused tournament-details job found");
    }
    console.log(`tournament-details ${target}: queued again`);
  } else {
    if (option)
      throw new Error("Only tournament-details accepts --retry-paused");
    const job = await enqueueImport(db, kind as JobKind, target);
    console.log(
      `${job.kind} ${job.targetKey}: scheduled for ${job.runAt.toISOString()}`,
    );
  }
} finally {
  await db.$disconnect();
}

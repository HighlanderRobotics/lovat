import "dotenv/config";
import { createDb } from "./factory.js";
export { createDb } from "./factory.js";

// Each service process owns its own client and connection pool.
export const db = createDb();

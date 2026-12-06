import { createTransport } from "./transport.js";
import type { ClientOptions } from "./transport.js";
import { generateMethods } from "./generated.js";

export { ApiClientError } from "./errors.js";
export type {
  ApiResponse,
  ClientOptions,
  RequestOptions,
} from "./transport.js";

export function createApiClient(options: ClientOptions) {
  const request = createTransport(options);
  return { request, ...generateMethods(request) };
}

import type { PrismaClient } from "@lovat/db";
import type { createApi } from "./app.js";
import { createTrainingSockets, type TrainingSocketData } from "./sockets.js";

/** Shared by production and HTTP integration tests: no Node HTTP adapter. */
export function startApi(
  api: ReturnType<typeof createApi>,
  options: {
    port: number;
    hostname?: string;
    db?: PrismaClient;
    origins?: readonly string[];
    pilot?: (request: Request, peer?: string) => Promise<Response>;
    v2?: {
      fetch(request: Request, peer?: string): Response | Promise<Response>;
      stopAccepting(): void;
    };
  },
) {
  const sockets = options.db
    ? createTrainingSockets(options.db, options.origins ?? [])
    : undefined;
  const server = Bun.serve<TrainingSocketData>({
    port: options.port,
    hostname: options.hostname ?? "0.0.0.0",
    maxRequestBodySize: 1024 * 1024,
    idleTimeout: 10,
    websocket: sockets?.websocket ?? { message() {} },
    fetch(request, server) {
      if (
        sockets &&
        request.headers.get("upgrade")?.toLowerCase() === "websocket"
      ) {
        const result = sockets.upgrade(request, server);
        if (result !== false) return result;
      }
      const peer = server.requestIP(request)?.address;
      if (
        options.pilot &&
        new URL(request.url).pathname.startsWith("/api/auth/")
      ) {
        return options.pilot(request, peer);
      }
      if (options.v2 && new URL(request.url).pathname.startsWith("/v2/app/")) {
        return options.v2.fetch(request, peer);
      }
      return api.fetch(request, peer);
    },
  });
  return {
    server,
    url: server.url.href.replace(/\/$/, ""),
    async stop(force = false) {
      api.drain();
      options.v2?.stopAccepting();
      sockets?.close();
      await server.stop(force);
    },
  };
}

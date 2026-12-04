// Generated from @lovat/contracts. Run npm run generate.
import { createTransport, type RequestOptions } from "./transport.js";
export * from "./transport.js";
export function createClient(config: Parameters<typeof createTransport>[0]) {
  const request = createTransport(config);
  return {
    authCreateChallenge: (options: RequestOptions<"auth.createChallenge">) => request("auth.createChallenge", options),
    authRegisterSession: (options: RequestOptions<"auth.registerSession">) => request("auth.registerSession", options),
    authGetBootstrap: (options: RequestOptions<"auth.getBootstrap">) => request("auth.getBootstrap", options),
    authListSessions: (options: RequestOptions<"auth.listSessions">) => request("auth.listSessions", options),
    authRevokeSession: (options: RequestOptions<"auth.revokeSession">) => request("auth.revokeSession", options),
    authRevokeOtherSessions: (options: RequestOptions<"auth.revokeOtherSessions">) => request("auth.revokeOtherSessions", options),
    authLogout: (options: RequestOptions<"auth.logout">) => request("auth.logout", options),
    preferencesGet: (options: RequestOptions<"preferences.get">) => request("preferences.get", options),
    preferencesUpdate: (options: RequestOptions<"preferences.update">) => request("preferences.update", options),
  };
}

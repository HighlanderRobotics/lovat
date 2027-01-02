export type DashboardLogin =
  | { provider: "google" | "apple" }
  | { provider: "email"; email: string; password: string };
export type LoginSession = {
  accessToken: string;
  expiresAt: number;
  profileId: string;
};
type PlatformLogin = {
  api: string;
  platform: string;
  random: () => string;
  hash: (value: string) => Promise<string>;
  open?: (url: string, state: string) => Promise<URL>;
  send?: typeof fetch;
};
export const nativeLoginReturn = "com.frc8033.lovatdashboard://login";
export const stagingLoginOrigin = "https://lovat-server-staging.up.railway.app";
const pendingKey = "lovat.login.pending";

export function dashboardLogin(options: PlatformLogin) {
  const { api, platform, hash, random, open } = options;
  let current: LoginSession | null = null;
  let completing: Promise<LoginSession | null> | undefined;
  let generation = 0;
  function check() {
    if (api !== stagingLoginOrigin)
      throw Error("Dashboard login requires the staging API.");
  }
  async function request(operation: string, body: object) {
    check();
    const response = await (options.send ?? fetch)(
      api + "/api/auth/dashboard/" + operation,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
      },
    );
    if (response.status === 429)
      throw Error("Too many attempts. Wait a minute and try again.");
    if (!response.ok)
      throw Error(
        operation === "email"
          ? "Check your email and password and try again."
          : "Could not verify your account. Try signing in again.",
      );
    return response;
  }
  async function grant(op: string, body: object) {
    const started = generation;
    const value = (await (await request(op, body)).json()) as LoginSession;
    if (
      started !== generation ||
      !/^pilot\.[A-Za-z0-9_-]{43}$/.test(value.accessToken) ||
      !Number.isFinite(value.expiresAt) ||
      value.expiresAt <= Date.now() ||
      !value.profileId
    )
      throw Error("The sign-in request expired.");
    current = value;
    return value;
  }
  async function finish(
    params: URLSearchParams,
    state: string,
    verifier: string,
  ) {
    const code = params.get("lovatCode");
    if (!state || params.get("state") !== state || !code || !verifier)
      throw Error("Sign-in was cancelled or could not be verified.");
    return grant("exchange", { code, verifier });
  }
  async function login(input: DashboardLogin) {
    check();
    if (input.provider === "email")
      return grant("email", {
        email: input.email.trim(),
        password: input.password,
        platform,
      });
    const state = random(),
      verifier = random();
    const params = new URLSearchParams({
      provider: input.provider,
      challenge: await hash(verifier),
      platform,
      state,
    });
    const launch = api + "/api/auth/dashboard/start?";
    if (open) {
      const callback = await open(launch + params, state);
      if (callback.href.split("?")[0] !== nativeLoginReturn)
        throw Error("Unexpected sign-in destination.");
      return finish(callback.searchParams, state, verifier);
    }
    params.set("origin", location.origin);
    sessionStorage.setItem(pendingKey, JSON.stringify({ state, verifier }));
    location.assign(launch + params);
    return null;
  }
  async function session() {
    if (current && current.expiresAt <= Date.now()) current = null;
    if (completing) return completing;
    if (
      !open &&
      typeof location !== "undefined" &&
      /lovat(Code|Error)=/.test(location.hash)
    ) {
      const params = new URLSearchParams(location.hash.slice(1));
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      const pending = sessionStorage.getItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      if (!pending) return null;
      const { state, verifier } = JSON.parse(pending);
      completing = finish(params, state, verifier).finally(() => {
        completing = undefined;
      });
      return completing;
    }
    return current;
  }
  function clear() {
    generation++;
    const previous = current;
    current = null;
    if (previous)
      void request("logout", { token: previous.accessToken }).catch(() => {});
  }
  return { login, session, clear };
}

export function browserLogin(api: string) {
  return dashboardLogin({
    api,
    platform: "web",
    random: () =>
      crypto.randomUUID().replaceAll("-", "") +
      crypto.randomUUID().replaceAll("-", ""),
    hash: async (input) =>
      Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(input),
          ),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join(""),
  });
}

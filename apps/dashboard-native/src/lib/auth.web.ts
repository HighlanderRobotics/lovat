// The browser fixture never invokes a provider or carries a token.
// Browser authentication may be wired separately after the redirect and session contract is verified.
export function observeSessionExpiry(_callback: () => void) { return () => {}; }
export async function signIn(_signup = false): Promise<null> { throw new Error('Browser sign-in is not available in this preview.'); }
export async function readAppSession(_profileId: string): Promise<null> { return null; }
export async function verifyAppSession(_profileId: string): Promise<false> { return false; }
export async function accessToken(): Promise<null> { return null; }
export async function expireRejectedToken(_rejected: string | null) {}
export async function signOut() {}

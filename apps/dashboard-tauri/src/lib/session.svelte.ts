import { getCachedUserProfile, getUserProfile } from '#lib/api/endpoints.ts';
import {
	can,
	roleFromLegacy,
	type Capability,
	type Role,
} from '#lib/contracts/roles.ts';
import type { LovatUserProfile } from '#lib/models/types.ts';

/** The signed-in user's profile, shown from cache and refreshed on demand. */
class Session {
	profile = $state<LovatUserProfile | null>(null);
	error = $state<string | null>(null);
	private inflight: Promise<LovatUserProfile | null> | null = null;

	/** Product role; an unknown legacy value fails closed to no role. */
	get role(): Role | null {
		return roleFromLegacy(this.profile?.role);
	}

	get isAdmin() {
		return this.role === 'admin';
	}

	/** Presentation hint only; the server remains authoritative. */
	can(capability: Capability) {
		return can(this.role, capability);
	}

	loadCached() {
		this.profile ??= getCachedUserProfile();
	}

	refresh(): Promise<LovatUserProfile | null> {
		this.inflight ??= getUserProfile()
			.then((p) => {
				this.profile = p;
				this.error = null;
				return p;
			})
			.catch((e: unknown) => {
				this.error = e instanceof Error ? e.message : String(e);
				return null;
			})
			.finally(() => {
				this.inflight = null;
			});
		return this.inflight;
	}
}

export const session = new Session();

import { lovatAPI } from '#lib/api/client.ts';
import { queryCache } from '#lib/api/query.svelte.ts';
import { auth } from '#lib/auth/index.ts';
import { favoriteStoragePrefix } from '#lib/features/team-lookup/favorites.svelte.ts';

/**
 * Clear session data on logout. Account-scoped favorite teams are device preferences.
 */
export async function signOut() {
	queryCache.clearAll();
	lovatAPI.cache.clear();
	try {
		await auth.logout();
	} finally {
		for (let index = localStorage.length - 1; index >= 0; index--) {
			const key = localStorage.key(index);
			if (key && !key.startsWith(favoriteStoragePrefix))
				localStorage.removeItem(key);
		}
		location.replace('/');
	}
}

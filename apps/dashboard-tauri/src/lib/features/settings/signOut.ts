import { lovatAPI } from '#lib/api/client.ts';
import { queryCache } from '#lib/api/query.svelte.ts';
import { auth } from '#lib/auth/index.ts';

/**
 * Signs out and clears Lovat's data on this device, the same sequence the
 * existing app's Reset uses. Server data is untouched.
 */
export async function signOut() {
	queryCache.clearAll();
	lovatAPI.cache.clear();
	try {
		await auth.logout();
	} finally {
		localStorage.clear();
		location.replace('/');
	}
}

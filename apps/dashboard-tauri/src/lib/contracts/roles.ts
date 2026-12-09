/**
 * Product roles and the fixed admin/member capability policy.
 *
 * Spec: docs/rewrite/architecture/auth-and-permissions.md (roles and capability
 * policy) and legacy-compatibility.md (role transition). The server remains
 * authoritative; this module drives presentation and blocks local shared writes.
 */

export const ROLES = ['admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

/** Legacy stored/wire values still emitted by `/v1` and the Flutter client. */
export type LegacyRole = 'SCOUTING_LEAD' | 'ANALYST';

export const ROLE_LABELS: Record<Role, string> = {
	admin: 'Admin',
	member: 'Member',
};

/**
 * Total mapper for the compatibility boundary. Unknown values fail closed
 * (`null`); a display label or unrecognized enum never maps to a privileged role.
 */
export function roleFromLegacy(value: unknown): Role | null {
	if (value === 'SCOUTING_LEAD') return 'admin';
	if (value === 'ANALYST') return 'member';
	return null;
}

/** Reverse mapping exists only for an explicitly supported legacy write adapter. */
export function legacyRoleFor(role: Role): LegacyRole {
	return role === 'admin' ? 'SCOUTING_LEAD' : 'ANALYST';
}

/** `/v2/app` accepts and emits only `admin|member`; legacy aliases are invalid here. */
export function parseRole(value: unknown): Role | null {
	return value === 'admin' || value === 'member' ? value : null;
}

export const CAPABILITIES = [
	'teams:read',
	'events:read',
	'matches:read',
	'reports:read',
	'reports:flag',
	'reports:manage',
	'forms:read',
	'forms:manage',
	'responses:manage',
	'picklists:read',
	'picklists:create',
	'picklists:manage',
	'picklists:share',
	'strategy:read',
	'strategy:write',
	'exports:create',
	'workspace:manage',
	'members:manage',
	'api_keys:manage',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/** Capabilities every member holds. `exports:create` is read-derived only for members. */
const MEMBER_CAPABILITIES: readonly Capability[] = [
	'teams:read',
	'events:read',
	'matches:read',
	'reports:read',
	'reports:flag',
	'forms:read',
	'picklists:read',
	'strategy:read',
	'exports:create',
];

/** Shared-resource mutations. A member never holds these, and no flag grants them. */
export const SHARED_WRITE_CAPABILITIES: readonly Capability[] = [
	'reports:manage',
	'forms:manage',
	'responses:manage',
	'picklists:create',
	'picklists:manage',
	'picklists:share',
	'strategy:write',
	'workspace:manage',
	'members:manage',
	'api_keys:manage',
];

export function capabilitiesFor(role: Role | null): ReadonlySet<Capability> {
	if (role === 'admin') return new Set(CAPABILITIES);
	if (role === 'member') return new Set(MEMBER_CAPABILITIES);
	return new Set();
}

export function can(role: Role | null, capability: Capability): boolean {
	return capabilitiesFor(role).has(capability);
}

export function isSharedWrite(capability: Capability): boolean {
	return SHARED_WRITE_CAPABILITIES.includes(capability);
}

/** Destinations that members cannot open at all (not even as readers). */
export type AdminDestination =
	'workspace' | 'members' | 'apiKeys' | 'workspaceExport';

export function canOpen(
	role: Role | null,
	destination: AdminDestination,
): boolean {
	if (role !== 'admin') return false;
	switch (destination) {
		case 'workspace':
		case 'workspaceExport':
			return true;
		case 'members':
			return can(role, 'members:manage');
		case 'apiKeys':
			return can(role, 'api_keys:manage');
	}
}

/** Which presentation a shared resource gets: editor, read-only reader, or no access. */
export type ResourceAccess = 'edit' | 'read' | 'none';

export type SharedResource = 'forms' | 'picklists' | 'strategy' | 'quickBoard';

export function resourceAccess(
	role: Role | null,
	resource: SharedResource,
	visibility: 'workspace' | 'private' = 'workspace',
): ResourceAccess {
	if (role === 'admin') return 'edit';
	if (role !== 'member') return 'none';
	// Members never see private quick boards or creator-private resources.
	if (resource === 'quickBoard' || visibility === 'private') return 'none';
	return 'read';
}

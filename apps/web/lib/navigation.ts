/** Slug the user just switched to, before the router finishes navigating. */
export let pendingOrg: string | null = null;

export function markPendingOrg(slug: string | null): void {
  pendingOrg = slug;
}

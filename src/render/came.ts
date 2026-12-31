/**
 * What came of these files, by name, when a few may be missing: a piece whose model did not come is not drawn, and the rest of the
 * game is as ever. If none came, or `all` are needed, the failure is thrown.
 */
export async function whatCame<T>(
  names: string[],
  get: (name: string) => Promise<T>,
  all = false,
): Promise<Map<string, T>> {
  const here = new Map<string, T>(),
    came = await Promise.allSettled(names.map(async name => here.set(name, await get(name)))),
    failed = came.filter(r => r.status === 'rejected')
  if (failed.length && (all || !here.size)) throw failed[0].reason
  if (failed.length) console.warn('These did not load:', names.filter(n => !here.has(n)).join(', '), failed[0].reason)
  return here
}

// Waiting for the thing itself, and not for a time that it usually takes.

// As they are before a test puts a clock of its own in their place.
const { setTimeout, clearTimeout } = globalThis
/**
 * Waits until it is over, however slow the computer is. What never ends would hold up every other test without a word, so that is
 * given up after a minute, with the name of what did not come: nothing here takes even a hundredth of it.
 */
export async function comes<T>(it: Promise<T>, what: string): Promise<T> {
  let late: ReturnType<typeof setTimeout> | undefined
  const never = new Promise<never>((_, no) => {
    late = setTimeout(() => no(new Error(`It never came: ${what}`)), 60_000)
  })
  try {
    return await Promise.race([it, never])
  } finally {
    clearTimeout(late)
  }
}

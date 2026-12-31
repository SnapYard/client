/** Only whoever gave the command sees the answer. */
export const PRIVATE = 1 << 6

export interface Interaction {
  id: string
  application_id: string
  token: string
  type: number
  guild_id?: string
  /** `permissions` is what they may do in the channel where they gave the command, as Discord worked it out. */
  member?: { user?: { id: string }; permissions?: string }
  user?: { id: string }
  data?: {
    name?: string
    options?: { name: string; value: unknown }[]
    /** Whom a command in somebody's menu was used on, and what Discord says about them. */
    target_id?: string
    resolved?: { users?: Record<string, { bot?: boolean }> }
  }
}
export interface Message {
  content: string
  flags?: number
  components?: unknown[]
  allowed_mentions: { parse: []; users?: string[] }
}
export const button = (label: string, url: string) => ({ type: 2, style: 5, label, url })
export const say = (content: string, more: Partial<Message> = {}): Message => ({
  content,
  allowed_mentions: { parse: [] },
  ...more,
})
export const row = (...buttons: unknown[]) => ({ components: [{ type: 1, components: buttons }] })

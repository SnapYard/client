import { button, type Interaction, PRIVATE, type Message, row, say } from '../message.ts'
import { Limit } from './limits.ts'
import type { Links } from './store.ts'

/** The command in the menu that opens on a person. */
export const ADD = 'Add Snapyard friend'
const MINUTE = 60_000
const SHOWN = 'People on Discord will be able to see your Snapyard name and send you friend requests.'
/** Discord would read the _ in a name as slanted writing. */
const bold = (name: string) => `**${name.replaceAll('_', '\\_')}**`

/** Answers the commands about friends. Only whoever asked sees any of it, and nobody else is ever told. */
export class LinkAnswers {
  /** Null until the connected accounts are read, and for good if they cannot be. */
  links: Links | null = null
  private readonly site: string
  private readonly limit: Limit
  readonly count = { found: 0, unknown: 0 }
  constructor(site: string, now: () => number) {
    this.site = site
    this.limit = new Limit(15, 5 * MINUTE, now)
  }
  /** By the names of the commands. */
  readonly commands: Record<string, (i: Interaction) => Promise<Message>> = {
    link: i => this.answer(i, me => this.link(me)),
    unlink: i => this.answer(i, me => this.unlink(me)),
    [ADD]: i => this.answer(i, me => this.add(me, i)),
  }
  private async answer(i: Interaction, what: (me: string) => Promise<Message> | Message) {
    const me = i.member?.user?.id ?? i.user?.id ?? '',
      wait = this.limit.take(me),
      minutes = Math.ceil(wait / MINUTE)
    const m = wait
      ? say(`That is a lot at once. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`)
      : this.links
        ? await what(me)
        : say('Connecting to Snapyard isn’t working right now. Try again later.')
    return { ...m, flags: PRIVATE }
  }
  private connect(text: string) {
    return say(`${text}\n${SHOWN}`, row(button('Connect Snapyard', `${this.site}/?connect=discord`)))
  }
  private link(me: string) {
    const mine = this.links!.ofDiscord(me)
    if (mine) return say(`You are connected as ${bold(mine.name)} on Snapyard. To undo that, use \`/unlink\`.`)
    return this.connect('Connect your Discord to your Snapyard account.')
  }
  private async unlink(me: string) {
    const mine = this.links!.ofDiscord(me)
    if (!mine) return say('You aren’t connected to Snapyard, so there is nothing to undo.')
    await this.links!.drop(mine)
    return say('Done. Your Discord and Snapyard are no longer connected. Your Snapyard friends are still your friends.')
  }
  private add(me: string, { data }: Interaction) {
    const them = data?.target_id ?? ''
    if (them === me) return say('That is you. Pick somebody else to add them.')
    if (data?.resolved?.users?.[them]?.bot) return say('That is a bot. Bots don’t play Snapyard.')
    // First, so that names are only shown to those who show theirs.
    if (!this.links!.ofDiscord(me)) return this.connect('Connect your own Snapyard account first. Then try this again.')
    const theirs = this.links!.ofDiscord(them)
    if (!theirs) {
      this.count.unknown++
      return say(
        `<@${them}> hasn’t connected Snapyard, so I can’t tell who they are there. They haven’t been told that you asked.\nIf you like, tell them yourself: they can use \`/link\`.`,
      )
    }
    this.count.found++
    return say(
      `<@${them}> is ${bold(theirs.name)} on Snapyard. The game asks you before it sends a friend request.`,
      // With whose name it is, so that the game can tell when the name has gone to somebody else since we last heard.
      row(
        button(
          `Add ${theirs.name}`,
          `${this.site}/?befriend=${encodeURIComponent(theirs.name)}&of=${encodeURIComponent(theirs.account)}`,
        ),
      ),
    )
  }
}

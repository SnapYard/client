/** The outfits there are to earn on destinations, and what a browser remembers each by. */
import { FACE } from './look/outfits.ts'
import { DESTINATIONS, findKey, questKeys, type Destination } from './destination.ts'
import { lookOf, type SLOTS, type Look } from './look.ts'

export interface Prize {
  key: string
  /** The destination it is from. */
  place: string
  name: string
  look: Look
}
export const workshopPrizes: Prize[] = [
  {
    key: 'works/master',
    place: 'Rivet Works',
    name: 'Master Engineer',
    look: lookOf({
      ...FACE,
      skin: 'plain chestnut',
      hair: 'curls jet',
      head: 'hardhat gold teal',
      shirt: 'dungarees teal midnight',
      eyes: 'goggles copper gold',
      trousers: 'plain midnight',
      gloves: 'gloves brown',
      boots: 'plain brown',
      held: 'goldtool gold teal',
    }),
  },
  {
    key: 'works/clock',
    place: 'Rivet Works',
    name: 'Clockwork Ace',
    look: lookOf({
      ...FACE,
      skin: 'plain honey',
      hair: 'braids ginger gold',
      head: 'clocksmith gold teal',
      shirt: 'racer midnight teal',
      emblem: 'star gold',
      trousers: 'plain midnight',
      gloves: 'gloves teal',
      boots: 'plain gold',
      held: 'goldtool gold teal',
      back: 'key gold copper',
    }),
  },
]
/** The thanks of the people who live there first, then what lies about. */
export const prizes = (places?: Destination[]): Prize[] =>
  (places ?? DESTINATIONS)
    .flatMap(d => [
      ...(d.people ?? []).flatMap(p =>
        p.quest
          ? [
              {
                key: questKeys(d, p).reward,
                place: d.name,
                name: p.quest.reward.name,
                look: lookOf(p.quest.reward.look),
              },
            ]
          : [],
      ),
      ...(d.finds ?? []).flatMap(f =>
        f.outfit ? [{ key: findKey(d, f), place: d.name, name: f.outfit.name, look: lookOf(f.outfit.look) }] : [],
      ),
    ])
    .concat(places ? [] : workshopPrizes)
/** Whether any of these outfits has this item on. */
export const worn = (earned: Prize[], slot: (typeof SLOTS)[number]['id'], item: string) =>
  earned.some(p => p.look[slot][0] === item)

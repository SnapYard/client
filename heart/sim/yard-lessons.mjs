// Advice describes a remembered moment. The only learned value is a
// preference at the observations Pip actually had, never a steering order.
export const yardScenes = {
  walks: {
    place: 'Walking together',
    trait: 2,
    ask: 'How much room should I have?',
    choices: ['Give @ room to run ahead', 'Show @ how to walk by your side'],
    effect: ['I’ll leave a bigger gap and roam farther.', 'I’ll keep an eye on you and walk closer.'],
  },
  greeting: {
    place: 'When you call',
    trait: 3,
    ask: 'How should I say hello?',
    choices: ['Let @ watch quietly before coming over', 'Encourage @ to run up and say hello'],
    effect: ['I’ll peek first when you call me.', 'I’ll hurry over to greet you.'],
  },
  neighbors: {
    place: 'Meeting a friend',
    trait: 3,
    ask: 'Someone’s here. Can I say hi?',
    choices: ['Let @ peek out from behind you', 'Help @ go over and greet your friend'],
    effect: ['I’ll stay behind you when a friend comes near.', 'I’ll go over and say hello.'],
  },
  wheels: {
    place: 'Playing fetch',
    trait: 0,
    ask: 'Should I race after the wheel?',
    choices: ['Show @ how to approach the wheel slowly', 'Cheer @ on in a race for the wheel'],
    effect: ['I’ll slow down on the way to the wheel.', 'I’ll chase the wheel faster.'],
  },
  building: {
    place: 'A new build',
    trait: 1,
    ask: 'Can I come and see what you made?',
    choices: ['Keep @ focused on you while you build', 'Invite @ to inspect your new bricks'],
    effect: ['I’ll keep my eyes on you.', 'I’ll have a look when you finish building.'],
  },
  outings: {
    place: 'Exploring the island',
    trait: 1,
    ask: 'What if I spot something new?',
    choices: ['Encourage @ to stay on the trail', 'Let @ wander off to explore'],
    effect: ['I’ll take shorter trips and check back sooner.', 'I’ll take longer trips and stop to look around.'],
  },
  obstacle: {
    place: 'Tricky ground',
    trait: 0,
    ask: 'How brave should I be out here?',
    choices: ['Remind @ to slow down near trouble', 'Encourage @ to keep moving past obstacles'],
    effect: ['I’ll take it slowly around obstacles.', 'I’ll keep moving when I see a safe path.'],
  },
}

export class Moments {
  constructor() {
    this.recent = []
    this.mask = 0
  }
  record(site, mask, time) {
    const old = this.recent.find(o => o.site === site)
    if (old && time - old.when < 3) return
    this.recent = [{ site, mask, when: time }, ...this.recent.filter(o => o.site !== site)].slice(0, 7)
  }
  sense(life, mask, moving, seen) {
    this.mask = mask
    const now = life.elapsed
    const watch = site => this.record(site, mask, now)
    if (life.h.wait || life.napping) return
    if (life.fetch.active) {
      if (!life.fetch.held) watch('wheels')
      return
    }
    if (life.company.investigation) watch('building')
    else if (seen) watch('neighbors')
    else if (mask & 140) watch('obstacle')
    else if (life.roam.active || life.activity === 'explore') watch('outings')
    else if (moving) watch('walks')
    else if (life.h.called > 0) watch('greeting')
  }
}

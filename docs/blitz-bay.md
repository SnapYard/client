# Blitz Bay

![The Tides halfback breaking past the Sparks at midfield](../public/assets/ui/world-blitz-bay.jpg)

Pick **[Blitz Bay](http://localhost:5188/?island=blitz-bay)** in Popular Islands or search for **football**. Press **Start**. To look around before kickoff, open **Stadium tour**. The arrows switch views and **Teams** brings you back.

## Play alone or bring friends

The blue **Tides** and red **Sparks** each put 11 players on the field. Up to two people can join each side. Bots fill the other positions.

1. Choose the match length. **M** cycles between four three-minute quarters, **Quick Play** and four five-minute quarters. The host decides. Tap a bot to take its place. To swap two occupied places, select each other. The host can change the difficulty and **Copy invite link**.
2. Open **Positions** to pick a shirt for each unit. Playing solo on your team puts you at quarterback on offense. You can pick any defender. With a teammate you can play any free position or tap your teammate's position to offer a swap.
3. Press **Kick off**. Chance decides which side receives the opening kick. The other team receives to start the second half. Quick Play starts with the host's side. A new arrival takes over a bot and can switch teams in the next huddle if there's space. A bot covers for anyone who leaves.

To try multiplayer locally, the [development server](../README.md#play-it-from-source) connects tabs in the same browser. For two devices on one network, run `npm run relay` and `npm run dev:online` in separate terminals. Start at the Network address printed by Vite and share an invite.

## Your first series

**Receive the kick.** Pick a lane and press **Return**. Ten kickers line up on your 40, five yards from your blockers, and nobody in either line moves until the ball lands or your returner has it. Your two returners wait in the gold landing zone, between your goal line and your 20. The one on the ball's side catches it automatically. Follow your blockers down the screen. There is no fair catch on a kickoff. If you catch it in the end zone, press **X** to take a knee and start at the 35, or run it out. See [Kickoffs](#kickoffs) for every spot.

**Find space.** Pick **Pass → Quick → Quick slants**. Tap **Ready**. Let the quarterback drop back. Watch the two outside receivers cut in. Throw to the one with room before the pass rush gets to you. The blue line marks the line of scrimmage. Once all of you is past it you have committed to the run. Get the front of the ball to the yellow line in four downs to get four more.

**Run behind your blockers.** Pick **Run → Inside run → Power**. Let the quarterback hand off, then cut behind the pulling guard. On **Wide run → Sweep**, follow the blockers around the end. If a safety comes down to help the outside linebacker, look for a lane inside instead. On any called run, use **Keep** before the handoff to run with the quarterback.

**Play defense.** Pick **Zone → Cover 2**. Try playing a safety and staying above the deep routes. When the ball leaves the quarterback's hand, press **Tab** or tap **Switch** to take a defender near the landing spot. Jump to intercept a pass you can beat the receiver to, or swat it away.

## The huddle

- The human quarterback calls the offensive play. If both teammates choose other positions, a bot handles the ball and the first human calls the play. The first human calls the defense.
- Choose from 16 passes, eight runs and 20 defenses. **Flip** mirrors the play. Your teammate can adjust their own route, blocking job or coverage. A halfback taking a handoff must meet the quarterback first.
- Both teammates can see each other's choices. When you press **Ready**, you stay ready even if someone else changes or flips the play. Press **Change play** to reopen your choices. Opponents see your formation at the line. In a timed game the offense has 30 seconds to get ready. A delay costs up to five yards, then you get a short second chance. Once the offense locks in, the game clock stops while the defense finishes choosing. Solo Quick Play gives you unlimited time in the huddle.

## Controls

On a phone, open **How to play** with the info button for the touch controls. Tap the scoreboard between plays for stats. Use **Switch** to change defenders and the numbered targets to throw. The table below lists the keyboard controls.

The action buttons change with your position. Release the stick or movement keys to follow the play again.

| Action | Keyboard |
| --- | --- |
| Choose a place or a play card | 1–4 |
| Change match length in the lobby | M |
| Kicks and clock, including the fourth down menu | K, then the number on a card |
| Aim a kick, set power, set accuracy | ← / →, Space, Space |
| Return left, middle or right, or try to block a punt | 1, 2, 3 or 4 |
| Fair catch a punt, block a kick or secure an onside kick | Space |
| Timeout, hurry up | Y, H |
| Change difficulty or turn playbook pages | Q / E |
| Switch between Pass and Run | X |
| Positions, personal adjustment, flip | R, B, F |
| Invite, make public | C, P |
| Kick off, ready, advance solo, skip replay or rematch | Enter |
| Move | W A S D or arrows |
| Throw to X, slot, tight end, Z or halfback | 1, 2, 3, 4, 5 |
| Throw to the gold route, keep a handoff or call for a pass | Space |
| Jump, juke, block, tackle, intercept, push or finish | Space |
| Toggle Lob, dive, truck, stiff-arm, swim or swat | F |
| Throw the ball away as the passer | X |
| Slide as a running quarterback, go down with another runner, or stay down after a dive | X |
| Take a knee in your own end zone with a kickoff or a ball you took away there | X |
| Get up after a dive | Move, or Space |
| Burst | Shift |
| Switch defender | Tab |
| Stadium tour before kickoff, replay after a down | V |
| Stats in the huddle or at the final score | G |
| Postgame highlights, pick a clip, switch plays, leave | J, 1–5, ← / →, Esc |
| Menu | Esc |

## Win the matchup

**Read the mint arrow on defense.** Once both teams line up, **Cover** points to your receiver by jersey number. **Spy QB** means follow the quarterback. **Rush QB** means attack the pocket. A ring on the field marks your zone or gap. **Watch** flags the receiver threatening your zone. Stay responsible for the area as players cross it. The arrow changes with your defender and gives way to the ball on a throw or handoff.

- **At receiver**, press **Space** to call for the ball. Run your own route or let the play guide you. Once the pass is in the air, release movement to track it. You automatically catch an open pass within reach, including a short lob. You can keep running after the catch. A green **Jump** cue means you can use **Space** to reach a high ball or gain an edge in traffic. Use **F** to dive for a low pass just beyond reach. On touch, tap **Jump** or **Dive**. A diving catch counts once you land with it in bounds, also for a touchdown. It is not the end of the play. You are down only if a defender hit you in the dive or touches you on the ground. Move, or press any other button, to scramble up and run. It takes half a second, and a touch still downs you. Press **X** or tap **Stay down** to stay where you are. After a second and a half on the ground the play is over. A human teammate keeps their controls, but cannot block downfield near the pass until somebody has touched the ball. The quarterback takes over for a bot target or back.
- **In traffic**, a well-timed jump gives you more reach. Two defenders can still knock a catch loose, and three make a completion rare. On **Medium** and **Hard**, the defense can recognize two favorite throws. If the safety stays deep, check the short route. If both are covered, look for a third receiver or try a draw.
- **On Scissors**, watch the outside cornerback as your receivers cross. If he follows the post inside, throw the deep corner toward the sideline. If he stays wide, check the post or take the short throw underneath.
- **On a deflection**, keep playing. Anybody can take a tipped ball that comes to them, a lineman or the passer too. Near the sideline, break toward midfield before you run out of space to plant both feet.
- **With the ball**, cut away from contact or stiff-arm one defender. When wrapped up, press **Push** once to fight for yards. The primary tackler can press **Finish**. The whistle gives you forward progress even if a second or third defender drives you back.
- **Giving yourself up**: press **X** or tap **Slide** as quarterback to go down feet first, or **Go down** with any other runner. Nobody may hit you there and you cannot fumble. The next play starts where the ball was when you first touched the ground, so slide past the yellow line, not at it. In bounds the clock keeps running. It is too late once a tackler is on you.
- **On defense**, run to a runner who lies on the ground untouched. A touch ends the play. On his feet, tap **Hard tackle** or press **F** when closing on a runner. A clean hit has a 3% chance to knock the ball loose. Hit the quarterback before his arm comes forward for a 10% chance. Press **Tab** or tap **Switch** to take control of a teammate near the loose ball. Chase the orange ring to scoop it up. Either side can run it back. On fourth down, in the last two minutes of a half and on a two-point try, only the player who lost it can carry it on for their own team. If a teammate falls on it, the play ends, and the ball never moves ahead of where it came out. Watch the hit again in slow motion after the whistle.
- **Up front**, drive or seal a block. A free lineman can help on a double team. A defender can shed it or swim past. If the pocket collapses, look for a short throw to your back. Linebackers can fill gaps, corners can jam a release and safeties can break on a route.
- **Nobody open?** Press **X** or tap **Throw away** to send the ball over the nearer sideline. It counts as an incomplete pass. With a rusher on you it has to go out near a receiver, unless you have left the pocket: run past where a tackle lined up and you can throw it away from anywhere behind the line. Otherwise it is intentional grounding. You lose the down and ten yards, or the ball goes back to where you threw it if that is worse. From your own end zone it is a safety. In the last two minutes of a half, a side that is tied or behind also loses ten seconds, unless it spends a timeout.
- **Rushing a bot quarterback?** Take away the first read to buy your rush time. Send an extra linebacker for a quicker sack, but watch the short pass into the space he leaves.
- **Before the snap**, press Tab in the huddle or at the line to cycle free defenders. Tap **Switch** by your jersey number to do the same. During a play, Tab favors the ball. Press again quickly to cycle. The last defender you choose starts your next defensive snap. An automatic interception return leaves your choice alone.

## Fourth down and kicks

On fourth down, **K** opens the decisions available from your field position. Stay in the **Playbook** to go for it, punt to pin them deep or attempt a field goal for three points. A failed fourth down gives the opponent the ball at the stop. A missed field goal gives it up at the kick spot or the 20, whichever is better for the receiving side.

- A field goal or a punt is kicked from where the ball is. Your kicker lines up on the middle of the posts, from a hash mark too.
- Aim left or right against the wind. Follow the dots. The gold mark is the recommended power. Press **Space** near it, then again when the second meter is centered. Any kick can be blocked, but the protection usually holds. When you defend, watch for your rusher to break through his gap and press **Space** as the kicker swings. A low, driven kick is the easiest to reach.
- A blocked kick is a live ball. Either side can pick it up and run. The kicking team has to get it behind the line, and if it does the series goes on from where it was stopped, so on fourth down it must still reach the marker. Past the line it can only fall on the ball, and the other side takes over there. In the kicking team's end zone it is a safety, or a touchdown if the defense recovers it. A blocked extra point can be run back for two.
- A touchdown scores six as soon as any part of the ball in your possession reaches the white goal line. Your feet can still be short. Kick for one or run a play from the two for two points. The defense can return a pick on the try for two. A safety scores two and the team that conceded it kicks off from its own 20. It is no safety if a defender takes the ball away near their own goal line and only their momentum carries them in: their team has the ball where they got it. Press **X** or tap **Go down** there to take that at once, or run it out. Taken away in the end zone, the ball can be run out. Press **X** or tap **Take a knee** there and it is a touchback at the 20.
- The ball is snapped from where the last play ended. After a play that ends near a sideline or out of bounds, it comes in to the nearer row of hash marks, which leaves a short side and a wide side. An incomplete pass goes back to where it was snapped.
- Choose **Onside kick** at any time instead of a kickoff, also after a safety, for a chance to keep possession. You have to declare it, and the other side sends out its hands team. Aim away from the hands team and hit gold. The yellow stripe marks ten yards. A shorter kick goes to the receiving team. Expect to recover roughly one kick in ten. On the receiving side, pick a lane and time **Secure** for the last bounce.

### Kickoffs

Aim for the **landing zone**, between the goal line and the 20. A ball that comes down there must be returned. On the power meter the pale band is the landing zone and the bright gold mark is the recommended power, just short of the goal line.

| Where the kick goes | Receiving team starts |
| --- | --- |
| Lands or is caught in the landing zone | Where the return ends |
| Reaches the end zone in the air and is left alone or downed | Own 35 |
| Lands in the landing zone, then goes into the end zone and is downed or runs out the back | Own 20 |
| Comes down short of the landing zone | Own 40 |
| Goes out of bounds before the goal line | Own 40 |

- The kicker cannot cross midfield, and the two lines cannot leave, until the ball touches the ground or a returner.
- Leave the end zone with the ball and the knee is gone. Get tackled back in there and it is a safety.
- After a safety the kick comes from a tee on the 20 with the same lines and the same landing zone. Swing harder: the gold mark has moved up. A kick that is short or out of bounds now puts the ball at midfield.
- A punt still allows a fair catch, but you have to signal for it while the ball is in the air. Without a signal the ball is live and you can be hit as you catch it. With one you start where you catch it, even at the five.
- If you catch a kick just short of your goal line and are carried back and down behind it at once, it is no safety. You start where you caught it. Retreat on your own and it is. A punt into the end zone comes out to the 20.

## Manage the clock

A tackle in bounds keeps the clock running. An incomplete pass or a spike stops it until the next snap. Going out of bounds stops it only until the ball is back in, which is when the huddle opens. In the last two minutes of the first half, the last five of the second or after a change of possession, it waits for the snap. With three- or five-minute quarters that means all of the fourth. A play already in progress continues through zero. Each team has three timeouts per half. Call one any time the ball is dead, once between plays. Watch the small bars under the scores. The game pauses the clock at the two-minute warning in each half.

- **Need a score?** Press **H** at the whistle to repeat your last call with a short count. **Y** takes a timeout. If you have none left, use **K → Spike** while the clock runs. It costs a down. Don't let the play clock run out: after the two-minute warning a delay with the clock running costs ten seconds as well as the yards, unless you take a timeout instead or already lead.
- **Protecting a lead?** Use **K → Kneel**. You give up a yard and a down. In the fourth quarter the play clock runs down quickly at the line, giving the defense a chance to call time.
- **Tied after four quarters?** Chance decides who receives a new kickoff. Overtime is one short period: two minutes, or 3:20 with five-minute quarters. Each team has two timeouts. Both teams get a possession, even after a touchdown, and then the next score wins. The team that kicked off wins at once with a safety or a turnover it returns for a touchdown. A lead when time runs out wins too. If the period ends level, change ends and play on in another.

## Replays and stats

Big plays replay in slow motion. **V** or **Replay** shows the last down. **Enter** skips it. The game clock stays still during the automatic replay. In a shared room a manual replay never delays the next snap. Reduced motion leaves replays available on request.

Tap the scoreboard in a huddle or press **G** for the box score. Pick a team to see individual performances. **Scoring** lists the most recent scores first, with the time, jersey and score after each play.

At the final score, tap **Highlights** or press **J** to see up to five big moments in order. Tap a segment at the bottom to replay that clip. **Stats → Scoring** also has a yellow play button beside any score in the reel. Long scores can show both the catch and the finish. A rematch clears the stats and film. In Quick Play it also switches the team that starts.

## Quick Play

Each side has two drives starting at its 25. Touchdowns include the extra point. A pick six counts as the returning team’s possession, so the team that threw the interception gets the ball if play continues. Tied after the last drive? Each side gets a play from the 12. Points decide first, then yards. If both are equal, try again.

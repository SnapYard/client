# Sailing to Volcano Island

Green Isle and Volcano Island share one sea, one save and one multiplayer session.
From Green Isle, look southeast past the lighthouse for the smoking summit.
You can fly there, ride the giant eagle or follow the red and green buoys by boat.
A humpback surfaces beside the buoy line every 72 seconds. Turn toward the sound of its breath to spot the plume before it jumps.
After it leaps and dives, look back to see the markings under its tail. Everyone on the crossing sees the same dive.

- On foot, open **Map** (**M**) and choose **Go to pier** (**V** with the map open).
  It takes you to the local pier.
  A swimmer stranded in the crossing can use it to return to the departure side.
- Press **F** for **Sail now** at an empty pier or to board a boat already there.
  A seat within reach on the pier, or a build on its jack that you aim at, comes first: **F** is for that, as it is anywhere else.
  Use **W** for power, **S** for reverse, **A/D** to steer, **Space** to brake and **R** to turn an overturned boat upright.
  To turn in place, release the throttle and brake, then hold **A** or **D**.
  This needs a submerged motor and rudder.
  On a touchscreen use the steering arrows and pedals.
  Hold **Brake** to stay stopped.
  Lift and press again for reverse.
- Follow the compass and slow down as you pass the last buoys.
  Press **F** when **Step ashore** appears.
  You can also swim alongside and climb up.
  Use the map again on Volcano Island to return to Cinder Pier.
- If you go overboard, you tread water automatically.
  Use your movement keys or the stick to swim.
  Hold **Shift**, **Space** or **Faster** on a phone for a faster crawl.
  Swim into a low bank to walk ashore.
  Hold **Space** or **Faster** to kick up a steeper step.
  Stop close to a boat and use **F** to board, or swim up to the jetty for **Climb onto pier**.
- Captain Finn walks the beach at the inland end of Cinder Pier.
  Use **F** or tap **Talk to Finn** for **Light the way**.
  Swim or sail through all three gold rings in any order.
  Your compass points to the nearest dark beacon and each one shines green when lit.
  Return to Finn and claim **Harbor Pilot** in **Wardrobe**.
  You can also wear just the cap or life jacket.
  Your progress stays in this browser, including on visits to a friend's island.
- For a custom boat use **Build a boat** (**H**).
  Each pier has two berths.
  The workbench starts with a seat, deck, two long pontoons, rudders and a motor.
  Open **Pieces** (**Tab**) and select **Boats**.
  Change the floats and fittings or add a bow, spray screen, arch, rails and any ordinary bricks.
  Keep the weight low between the floats.
  Mount the outboard and rudders over the rear edge so their blades reach the water.
  Fittings initially face the same way as the seat.
  Turn a motor yourself and it pushes in the direction you mount it.
  Put away the piece you are holding with **Esc**.
  Press **P** to save a design, then **F** or **Launch boat** to release the jack and take the wheel.
  In **My builds**, choose **Put at pier** to preview another copy facing out to sea.
- On Volcano Island, follow the marked trail from the north end of the runway to the crystal cave.
  Find the shipwreck beyond the south end.
  Press **F** at the discoveries to keep the Cinder Captain outfit and Firecrest plans in this browser.
  The outfit appears in **Wardrobe**, and **G** launches the twin-motor Firecrest at any pier, unless you are building and aiming at a piece, where **G** is still the jack.
  The garage beside the runway works like the home workshop.
  You can take the loose building supplies at the wreck.
- Kestrel Rock lies in the same sea, to the northeast, with a pier of its own: [Kestrel Rock](../places/kestrel-rock.md) says what is there.

Volcano Island is a data file, `islands/destinations/volcano-island.json`: its land, pier, landmarks, the pieces that stand there, the two discoveries, and Captain Finn with his quest.
[Add a destination](../adding-a-destination.md) describes every field, and a new place needs no code.
`src/core/destination-list.ts` lists the destinations, `destination-file.ts` says what a file may hold and `destination.ts` checks each one.
`src/core/terrain/offshore.ts` makes each one's land from the shapes in `terrain/landforms.ts`, on its own grid, without moving the island's ground, and `terrain/sites.ts` places the piers, buoys and landmarks.
The same height maps drive collision, building, the map, surf and distant views.
`src/core/boatyard.ts` builds normal saveable vehicles.
Launch requests go to the host.
Pontoons sample the waves along their length in `water.ts`, while `vehicle/marine.ts` applies thrust, steering and drag at each fitting.
`src/render/world/` draws the swells, wakes, wildlife and eruption.
`src/game/voyage.ts` connects the chart, compass, discoveries and dock actions.
The people who live there, their walks and quests are in `src/core/people.ts`, and `src/game/harbor.ts` lets a player talk to them.
`src/core/character.ts` tracks the surface of the moving water.
`src/render/swim.ts` times the kick, hand splashes and stroke sounds to the same swimming motion.

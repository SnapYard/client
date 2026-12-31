# Saved builds

Point at anything on a jack and press P to name it and save it whole.
Saved builds are on the My builds shelf of the pieces window, turn up in its search, and can sit in slots 1 to 9 like a piece.
They go down on their own jack with a click: Q and E turn them a quarter, arrows nudge, one Z takes the whole thing back.
Rename and delete are on each one's picture.
Saving under a name already used replaces that one.
`src/core/kit.ts` holds the format and finds the height it stands at; `build.pack()` and `build.stamp()` save and place.
They are kept in the browser under `snapyard-builds`, apart from the islands, so every island shares them and clearing one leaves them alone.
Forts from a siege are [kept in a place of their own](kept-forts.md).
`flaw` in `src/core/kit.ts` says why one cannot be put down, as with a wheel that is on no axle: it is asked of a player's own builds too, which may be old or changed by hand, and a refused one stays saved.

## The 3D garage

Open **My builds** from the main menu or **3D garage** on the My builds shelf.
With an empty shelf you’ll see four starter builds.
Browsing and taking photos leave your island and saves alone.
**Save a copy** adds a starter to the shelf.
Choosing a starter for placement also saves a copy.
You can rename, duplicate or delete your own saved builds here.

- Choose a thumbnail, swipe the strip or use the left and right arrows.
  The Workshop, Service bay, Aircraft hangar and Construction yard suit progressively larger builds.
  The outdoor yard expands to fit.
  Neither the original pieces nor their proportions change.
- Drag the picture to turn the build.
  Pinch, scroll or use + and − to zoom.
  **Full build**, **Body** and **Detail** reset the view.
  The keyboard shortcuts are 1, 2 and 3.
- **Photo mode** (P) centers the build.
  Tap the picture or press H to hide or show the controls.
  **Save photo** downloads the camera view as a PNG without the interface, up to 2560 pixels on the long edge.
  Escape steps back.
- Placement is available on building islands while on foot.
  The ordinary preview, placement and undo rules still apply.
  On a phone the workbench frames the chosen spot.
  Tap to confirm or drag to move the build first.
  If there’s no room, move to open ground and try again.
  The game pauses in a solo showroom.
  Shared worlds keep running.

`src/core/showroom.ts` measures builds and looks for space.
`src/render/showroom.ts` uses the island’s existing renderer and a separate scene, rebuilding the display only when the selection changes.
`src/ui/showroom.ts` runs the controls.
A photo stays on the device.

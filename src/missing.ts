/** What builds a file of public/assets, as `blender/build.mjs` wants to be asked for it. Nothing for what it does not make. */
function maker(path: string) {
  const [, folder, name] = path.match(/^(parts|wardrobe)\/(.+)\.glb$/) ?? []
  if (folder) return `${folder}:${name}`
  // What a pack looks like from afar is written with it.
  const file = path.match(/^([^/]+?)(-far)?\.(glb|hdr|json)$/)?.[1]
  if (file) return file
  return /^[^/]+\.light$/.test(path) ? 'light:<its pack>' : ''
}

/** For whoever works on the game: which file of public/assets is not there, and the command that builds it. */
export function missing(path: string) {
  const name = maker(path)
  return `public/assets/${path} was not found.${name && ` This builds it: node blender/build.mjs ${name}`}`
}

/** The address of this version's source code, from `repository` in package.json. */
declare const __SOURCE__: string
/** The invitation to the project's Discord server, from `discord` in package.json. */
declare const __DISCORD__: string
/** The recordings that were here when the game was built: files of public/assets/sounds by name, and the open ones as `openFile` names them. */
declare const __RECORDED__: string[]
/** Which build this is, like `64 (f9af7c8)`, or `dev`. */
declare const __BUILD__: string
/** What is in each file of public/assets/wardrobe, as `slot/item`, by its kind. See `src/render/closet.ts`. */
declare const __WARDROBE__: Record<string, string[]> | undefined
/** The mark of each file of public/assets that is published under a name of its own, by its path. See `src/kept.ts`. */
declare const __KEPT__: Record<string, string> | undefined

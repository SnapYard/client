/** Every file in islands/, for the browser: Vite puts them in the game as it builds it. disk.ts does the same for Node. */
import { inOrder } from './order.ts'

export const islands = inOrder(import.meta.glob('../../islands/*.json', { eager: true, import: 'default' }))
export const destinations = inOrder(
  import.meta.glob('../../islands/destinations/*.json', { eager: true, import: 'default' }),
)
export const models = inOrder(import.meta.glob('../../islands/models/*.json', { eager: true, import: 'default' }))

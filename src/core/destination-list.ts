/** Every destination there is: each file in islands/destinations/. To add one, add its file. */
import { destinations } from '#places'
import type { Destination } from './destination.ts'

/** In the order of their `order`, then by name. */
export const DESTINATIONS = destinations as Destination[]
export const destinationsOf = (island: { id: string }) => DESTINATIONS.filter(d => d.world === island.id)

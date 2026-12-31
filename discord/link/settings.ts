import { existsSync, readFileSync } from 'node:fs'
import type { Project } from './google.ts'

export interface LinkSettings extends Project {
  /** The file that the connected accounts are kept in. */
  file: string
  port: number
}
/** Null when this copy of the bot is not told of any accounts. */
export function linkSettings(env: Record<string, string | undefined> = process.env): LinkSettings | null {
  const { SNAPYARD_FIREBASE_FILE: about, SNAPYARD_LINKS: file, SNAPYARD_LINK_PORT: port = '5197' } = env
  if (!about || !existsSync(about)) return null
  if (!file) throw new Error('Set SNAPYARD_LINKS to the file that connected accounts are kept in')
  if (!/^\d{1,5}$/.test(port)) throw new Error('SNAPYARD_LINK_PORT is not the number of a port')
  let p: Partial<Project>
  try {
    p = JSON.parse(readFileSync(about, 'utf8')) as Partial<Project>
  } catch (e) {
    throw new Error(
      `SNAPYARD_FIREBASE_FILE could not be read: ${(e as NodeJS.ErrnoException).code ?? 'it is not JSON'}`,
    )
  }
  if (!/^[a-z0-9-]{4,40}$/.test(String(p?.projectId)) || !/^https:\/\/[a-z0-9.-]+\/?$/.test(String(p?.databaseURL)))
    throw new Error('SNAPYARD_FIREBASE_FILE must have projectId and databaseURL')
  return { projectId: p.projectId!, databaseURL: p.databaseURL!, file, port: Number(port) }
}

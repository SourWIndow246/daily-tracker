import { v7 } from 'uuid'
import type { ID } from './types'

/** New uuid v7 (time-ordered, so rows sort roughly by creation). */
export function newId(): ID {
  return v7()
}

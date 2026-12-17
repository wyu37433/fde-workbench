import { route } from '@/lib/http'
import { update, remove } from '@/lib/sop'
export const PATCH = route(update)
export const DELETE = route(remove)

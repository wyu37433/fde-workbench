import { route } from '@/lib/http'
import { list, create } from '@/lib/sop'
export const GET = route(list)
export const POST = route(create)

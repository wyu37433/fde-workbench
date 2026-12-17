import { route } from '@/lib/http'
import { readKB, addKB } from '@/lib/sop'
export const GET = route(readKB)
export const POST = route(addKB)

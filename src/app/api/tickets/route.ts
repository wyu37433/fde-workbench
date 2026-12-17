import { route } from '@/lib/http'
import { readTickets, saveTicket } from '@/lib/sop'
export const GET = route(readTickets)
export const POST = route(saveTicket)

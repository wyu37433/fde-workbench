import { route } from '@/lib/http'
import { analyze } from '@/lib/recon/api'
export const POST = route(analyze)

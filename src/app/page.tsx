import { Shell } from '@/components/layout/Shell'
import { redirect } from 'next/navigation'
import { site } from '@/lib/settings'
import Portal from '@/components/layout/Portal'
export const dynamic = 'force-dynamic'
export const metadata = { title: '企业 AI 落地工作台' }
export default function Page() {
  if (site().white) redirect('/apps/sop-agent')
  return (
    <Shell>
      <Portal
        contact={[process.env.CONTACT_WECHAT, process.env.CONTACT_EMAIL, process.env.CONTACT_GITHUB]}
      />
    </Shell>
  )
}

import { publicConfig } from '@/lib/public-config'
export const dynamic = 'force-dynamic'
export function GET() {
  return Response.json({
    ...publicConfig(),
    ai: Boolean(process.env.GEMINI_API_KEY),
  })
}

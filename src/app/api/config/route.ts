export const dynamic = 'force-dynamic'
export function GET() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || ''
  return Response.json({
    url: process.env.SUPABASE_URL || '',
    key: key.startsWith('sb_publishable_') ? key : '',
    ai: Boolean(process.env.GEMINI_API_KEY),
  })
}

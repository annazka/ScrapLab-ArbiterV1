import type { Metadata } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/caveat'
import './globals.css'
export const metadata: Metadata = {
  title: 'ScrapLab — Upcycling Workshop',
  description: 'Turn household waste into useful creations with step-by-step interactive 3D guides.',
  other: { 'page-type': 'software', 'site-kind': 'software' },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-type="software">
      <body>{children}</body>
    </html>
  )
}

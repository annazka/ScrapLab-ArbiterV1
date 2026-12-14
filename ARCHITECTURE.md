# ScrapLab architecture

Next.js App Router serves a public landing page and a responsive workshop. TypeScript definitions and Zod schemas describe materials, plans and allowed transforms. The browser loads Three.js, React Three Fiber and Recharts on demand. Tailwind utilities complement shared CSS tokens.

## Identity and data
Supabase Auth provides email accounts. The public project URL and publishable key bootstrap the client. The database authorizes each request with RLS. Private material and completion photos live in user-specific Storage paths. Only listing photos are public. Guest projects live in one browser via IndexedDB and never enter platform totals.

Profiles own materials, recommendations and projects. Project templates have ordered tutorial steps. Project materials connect a finished project to inventory. One transaction locks inventory, deducts quantities, writes a project, its verification and a unique impact record. Marketplace listings have saved listings and private buyer inquiries. Custom requests collect offers. The migration is the source of truth for foreign keys, permissions and indexes.

## AI and workshop
Authenticated requests go to a server route. Validate inputs and Gemini JSON with Zod, reject unsafe or unsupported plans and retain the hand-authored tutorial as a fallback. Never execute model code. Keep the Gemini credential server-side.

A recipe maps each operation to a known component and bounded animation parameters. A GSAP playhead controls progress through a reversible sequence of procedural meshes. Controls orbit, pan, zoom, inspect and reset. On devices without WebGL the same steps, tools and safety guidance remain usable. Completion requires an explicit weight confirmation independent of the model.

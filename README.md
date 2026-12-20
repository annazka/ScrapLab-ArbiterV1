# ScrapLab

**Build a Better Environment, Starting from Your Home.**

ScrapLab is an English-language upcycling workshop for Arbiter Hacks V1. Turn a drink bottle into a hanging planter, a cardboard sheet into a desk organizer, or a smooth tin can into a pencil holder. Step through each assembly in 3D and record the weight you actually reused.

## Try it locally

Use Node.js 22.14 or later and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the address printed by Next.js. Select **Start creating**. Guest mode works without API keys. It saves data in IndexedDB for the current browser and origin. Guest work stays separate when you sign in. Local listings, offers of goods and project weights never enter the shared market or platform totals.

1. Add the name, category, quantity, condition and weight per item. A photo is optional in manual mode. Use measurements such as `24 × 10 cm` for height and width, or width and depth for cardboard. The viewer approximates proportions within a safe range.
2. Select items in **Materials** and choose **Find ideas for selection**. The local ranking considers clean inventory, tools, budget, time, skill, category and intended use. The workshop uses one primary item per build. Cord, paint and other supplies are listed separately.
3. Open a guide. **Workshop** includes a six-step bottle planter and the original three-tier hanging planter. **Overview** remembers the last step on this browser. Drag to orbit, pinch or scroll to zoom, and use the reset control to return to the default angle. Use the playback slider to review a movement. Follow the written steps on devices without WebGL.
4. Confirm the weight of the portion you reused. Optionally add a finished photo and estimated savings. Select **Keep**, **Sell**, **Donate** or **Share**. Selling or donating opens a listing draft. Only **Confirm handoff** in **My Projects** records an actual transfer and any received revenue.
5. Review **Impact**. Weights are self-reported. Community totals exclude guest data. The application does not claim measured carbon savings.

The sample photo in **Scan results** can prefill names and counts. You supply the weights before saving. Example listings display suggested prices in Indonesian rupiah and cannot receive inquiries. User listings, handoffs and financial totals continue to use USD. Guide and example hearts are stored locally by workspace. Real listing saves use the current guest or Supabase account.

## Accounts and camera

Open `/#signup` to create an account or `/#signin` to sign in with email and password. Google appears only when enabled in Supabase. Both pages also offer guest access.

Open `/#scanner` over HTTPS or localhost. Select **Open camera**, allow camera access, then select **Capture and scan**. The camera closes after capture, when the dialog closes or when the tab is hidden. **Upload photo** accepts an existing image without camera permission. Both options use the same scanner. With Gemini enabled, sign in for automatic sorting and clear **Save clean items automatically** to review every result first.

## Connect Supabase

Use a fresh Supabase project or review the schema for conflicts before applying it to an existing one.

1. In **Supabase Dashboard → SQL Editor**, run [the initial migration](supabase/migrations/202612140001_scraplab.sql) once as the project administrator. It creates the tables, RLS policies, transaction functions and photo buckets. A Data API key alone cannot run this migration.
2. Enable email/password in **Authentication → Providers**. Set **Site URL** to the production origin when available. Add your exact local and deployed origins to **Redirect URLs** for confirmation and password reset emails. To offer Google sign-in, enable the Google provider and add the Supabase callback URL to the OAuth client in Google Cloud.
3. For local development, copy `.env.example` to `.env.local`. Fill in the project URL and its matching Supabase publishable key. Restart Next.js after editing the environment.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Public Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Browser-safe key beginning with `sb_publishable_` |
| `GEMINI_API_KEY` | Private server key for authenticated AI features |
| `GEMINI_MODEL` | Optional override for a Gemini model supporting images and structured JSON |

The app needs no Supabase secret or service-role key. Never put credentials in tracked files. The configuration endpoint exposes only the public URL, publishable key and an AI availability flag.

### Connected workflow

Without Gemini, the scanner finds each item in a photo on the visitor's own device and turns every item into its own 3D model. The photo is not uploaded. A hand that holds an item is left out, and the covered part is filled in from the opposite side when the item is round. The model takes its proportions and surface from the photo. One photo cannot show real scale, so the size in centimetres is an estimate until you measure one side and type it in. Sides the camera did not see repeat the visible ones. The scanner asks when it cannot name the item, and shows a typical size when the item does not stand out from its background. Items that hide each other or stand packed together can still be read as one.

The first scan downloads about 23 MB of models from `public/ai`, then the browser may reuse its cache. Recognition uses the image half of [TinyCLIP](https://huggingface.co/onnx-community/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M-ONNX) (MIT). Outlines come from [SlimSAM-77](https://huggingface.co/Xenova/slimsam-77-uniform) (Apache-2.0). Both run in a web worker with ONNX Runtime Web (MIT).

Create and confirm an account, sign in and save your display name. With Gemini configured, **Scan with Gemini** sends a compressed photo to the server for identification. Review every detection, supply dimensions and confirm the weight. **Personalize with Gemini** ranks supported recipes. **Adapt guide with Gemini** adapts instruction wording and timing while keeping vetted operations and safety guidance. A completed photo can be assessed separately. AI assessments cannot certify safety or prove impact. There is a limit of 30 AI requests per account per hour.

Private photos use signed links. Publishing a listing copies its photo to a public bucket. Marking it unavailable hides the listing from other users but does not revoke an existing public photo URL. Use only photos you can make public. Inquiries and offers include an email shared with the other party. Buyers and sellers arrange collection and payment themselves.

To verify the connected experience, use two accounts in separate browser profiles. Publish a listing with one account, then find it, save it and send an inquiry from the other. Refresh the seller's market and open the listing to see the inquiry. Confirm the transfer and check visibility and impact. Repeat with a custom request and an offer.

## 3D project thumbnails

The 3D Workshop gallery shows a render of each finished recipe from `public/recipes/<id>.webp`. After adding or changing a recipe, start `npm run dev` and run `node scripts/render-thumbnails.mjs` (optionally followed by recipe ids) to render them again.

## Vercel

Import the GitHub repository, select `main`, use the repository root and Next.js framework preset, and keep the build command as `npm run build`. Add the variables above in Vercel's project settings for each intended environment. Cloud development credentials do not transfer automatically. Deploy when ready, update the Supabase redirect settings and repeat the connected workflow.

## Validation

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The database test runs the migration in PGlite with simulated Supabase roles, Auth identities and a minimal storage catalog. It does not touch the live project. Playwright starts the production build on port 3001 in guest mode. It uses system Chromium when available at `/usr/bin/chromium`. Otherwise run `npx playwright install chromium` once. Set `TEST_URL` to target a running local test server instead.

See [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md), [TASKS.md](TASKS.md) and [the local design skills](.agents/README.md). The project photos in `public/` are AI-generated examples of the guides. They do not represent community submissions.

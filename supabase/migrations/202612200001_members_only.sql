-- Keep the landing page's aggregate impact visible without exposing individual listings.
revoke select on public.marketplace_listings, public.project_templates, public.tutorial_steps from anon;

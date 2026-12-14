# ScrapLab development

Read PRD.md for scope and DESIGN.md for the visual system. Keep application copy in English. Use the existing checkout. Each cloud task has its own workspace, so only create a worktree when explicitly requested.

For website tasks load the local skills from .agents/skills before editing UI.

1. Read design-taste-frontend/SKILL.md for page composition, type, responsive images and movement.
2. Use impeccable/SKILL.md for hierarchy, interaction states and accessibility. Review rendered mobile and desktop pages.
3. Apply antislop/SKILL.md during implementation. Use antislop-ui, antislop-human, antislop-layoutmobile and antislop-copywriting as relevant. Reserve antislop-pixel for a supplied reference and antislop-code for comment reviews.

Use these as design guidance. Respect the explicit product brief and user instructions over skill defaults. Keep third-party skill files outside the runtime app. Do not enable external hooks or publish content as a side effect of a design review.

Validate changes with npm run typecheck, npm test and npm run build. Run npm run test:e2e for UI work. Never commit API keys. Do not fabricate AI analysis, listings, sales or impact.

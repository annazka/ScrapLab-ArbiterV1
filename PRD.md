# SCRAPLAB

## 1. Project Identity

Build a fully functional web application called ScrapLab for Arbiter Hacks V1, Theme Track: Rethinking Waste.

Project name: ScrapLab

Tagline: Build a Better Environment, Starting from Your Home.

ScrapLab is an upcycling platform that helps people transform household waste into useful and economically valuable products through personalized recommendations and interactive 3D tutorials.

The platform should encourage users to reduce waste while creating products they can use, sell, or donate.

## 2. Problem Statement

Many people dispose of household waste because they:

- Do not understand its potential value.
- Do not know what products they can create.
- Find conventional crafting tutorials difficult to follow.
- Lack motivation to process waste.
- Have limited access to buyers and recycling communities.

ScrapLab addresses these problems by combining artificial intelligence, interactive 3D visualization, and a circular economy marketplace.

## 3. Target Users

- Household waste owners.
- Upcycling creators.
- Students and communities.
- Small businesses.
- Buyers interested in sustainable products.

Users should be able to perform multiple roles using the same account.

## 4. Technology Stack

Use the following technologies:

- Next.js and TypeScript for the web application.
- Tailwind CSS for styling.
- Supabase for authentication, database, and storage.
- Gemini API for image recognition, recommendations, and instruction generation.
- Three.js and React Three Fiber for interactive 3D visualization.
- GSAP for procedural animations.
- Recharts for analytics.
- Vercel for deployment.

Keep the architecture modular, scalable, and maintainable. Store private API keys exclusively on the server.

## 5. Design Direction

Create a distinctive visual identity inspired by a modern creative workshop.

The application must not look like a generic AI-generated website.

Visual identity:

- Primary color: Forest green, #234D38.
- Background color: Warm cream, #F5F2E9.
- Accent color: Burnt orange, #D87936.
- Text color: Charcoal, #20241F.
- Typography: Space Grotesk and DM Sans.

Design requirements:

- Modern industrial and editorial design.
- Subtle recycled-paper textures.
- Original visual elements.
- Smooth page transitions.
- Meaningful microinteractions.
- Responsive desktop and mobile layouts.
- Minimal unnecessary borders.
- Avoid excessive gradients and glassmorphism.
- Avoid repetitive card layouts.
- Use realistic recycled materials and product visualizations.
- Maintain consistent typography and spacing.

Use English throughout the application.

## 6. Landing Page

Create an interactive and visually compelling landing page.

### Navigation

- ScrapLab logo.
- Explore.
- How It Works.
- Marketplace.
- Our Impact.
- Sign In.
- Start Creating.

### Hero Section

Headline:

Build a Better Environment, Starting from Your Home.

Description:

Turn everyday waste into useful creations with interactive 3D guides. Create something valuable, reduce waste, and make a difference from home.

Primary CTA: Start Creating.

Secondary CTA: Explore Creations.

Create an interactive 3D hero visualization showing discarded materials transforming into useful products.

Allow visitors to rotate the visualization.

### Waste Transformation Section

Show before-and-after transformations.

Examples:

- Plastic bottle into a hanging planter.
- Cardboard into a desk organizer.
- Tin can into a pencil holder.
- Old fabric into a reusable bag.

### How It Works

Present four main stages:

1. Scan your waste.
2. Discover what you can create.
3. Build with interactive 3D tutorials.
4. Use, sell, or donate your creation.

### Explore Creations

Display community creations with:

- Product image.
- Materials used.
- Difficulty.
- Estimated creation time.
- Estimated waste reused.

### Environmental Impact

Show real platform statistics when available.

- Total waste repurposed.
- Completed projects.
- Products reused.
- Products sold or donated.

Do not fabricate environmental impact statistics. Clearly label demonstration data.

### Final CTA

Your waste deserves a second life.

Button: Start Your First Project.

## 7. Application Navigation

After signing in, users should access the main application with the following navigation:

- Overview.
- Scrap Scanner.
- My Materials.
- Discover.
- 3D Workshop.
- My Projects.
- Marketplace.
- Custom Requests.
- Impact.
- Settings.

## 8. Scrap Scanner

Allow users to upload photographs or capture images of their household waste.

The AI should identify:

- Object name.
- Material type.
- Estimated quantity.
- Physical condition.
- Reusability.
- Potential hazards.
- Suggested applications.

Support multiple objects in a single image.

Users must be able to review and correct AI detection results.

Allow users to manually enter dimensions and weight because these cannot always be accurately determined from photographs.

Save confirmed materials into My Materials.

## 9. Material Inventory

Create a personal inventory of reusable materials.

Each material should contain:

- Material name.
- Category.
- Quantity.
- Dimensions.
- Weight.
- Condition.
- Photograph.
- Availability status.

Users can add, edit, remove, and combine materials.

The recommendation engine should prioritize materials already available in the user's inventory.

## 10. Product Recommendation Engine

Generate personalized upcycling recommendations based on:

- Available materials.
- Available tools.
- User skill level.
- Preferred product category.
- Available budget.
- Available time.
- Intended product use.

Each recommendation must include:

- Product name.
- Description.
- Product preview.
- Required materials.
- Additional materials.
- Required tools.
- Estimated cost.
- Estimated completion time.
- Difficulty level.
- Estimated waste reused.
- Estimated selling price, clearly identified as an estimate.

Prioritize useful products that solve practical household problems.

Do not recommend projects involving hazardous chemicals, unsafe electrical components, or contaminated materials.

## 11. Interactive 3D Workshop

This must be the flagship feature of ScrapLab.

Create a fully interactive 3D tutorial system that visually demonstrates how users can transform waste into a finished product.

### 3D Viewer

Users must be able to:

- Rotate objects 360 degrees.
- Zoom in and out.
- Pan the camera.
- Reset the camera.
- Play and pause animations.
- Change animation speed.
- Navigate between tutorial steps.
- Inspect individual components.
- View the finished product.

### Tutorial Interface

Display:

- Interactive 3D scene.
- Current step number.
- Step instructions.
- Required tools.
- Required materials.
- Safety instructions.
- Progress indicator.
- Previous and next buttons.
- Mark as completed button.

### Procedural 3D Generation

Do not rely entirely on external text-to-3D generation services.

Create a reusable library of parametrically generated 3D objects:

- Plastic bottles.
- Cardboard sheets.
- Cardboard boxes.
- Aluminum cans.
- Plastic containers.
- Wooden sticks.
- Fabric sheets.
- Ropes.
- Bottle caps.

Create reusable animation operations:

- Cut.
- Fold.
- Punch hole.
- Attach.
- Glue.
- Rotate.
- Insert.
- Combine.
- Stack.
- Paint.

Gemini should generate structured tutorial instructions using a validated JSON schema.

Each instruction should describe:

- Object identifier.
- Operation type.
- Dimensions.
- Position.
- Rotation.
- Target component.
- Animation duration.
- Instruction text.
- Required tool.
- Safety information.

The 3D engine must interpret this JSON and execute the corresponding predefined animation.

Validate every generated operation before rendering it.

Only generate fully interactive tutorials for supported objects and operations. For unsupported projects, provide a clearly labeled alternative tutorial instead of generating incorrect 3D animations.

### Example Tutorial

Product: Hanging planter.

Materials:

- One used plastic bottle.
- Two pieces of rope.

Animation sequence:

1. Display all materials.
2. Highlight the bottle cutting area.
3. Animate the bottle being cut.
4. Create attachment holes.
5. Attach the ropes.
6. Assemble the components.
7. Display the finished hanging planter.

The final result must visually match the preceding construction steps.

## 12. Project Completion and Verification

After completing a tutorial, users can upload photographs of their finished product.

Use AI to assist with:

- Identifying the finished product.
- Comparing it with the selected project.
- Identifying visible materials.
- Detecting obvious inconsistencies.

Allow users to confirm the actual material weight reused.

AI verification should be treated as an assessment, not definitive proof of environmental impact or structural safety.

After completing a project, users can select:

- Keep for personal use.
- Sell in the marketplace.
- Donate.
- Share with the community.

Update the material inventory and impact dashboard without double-counting materials.

## 13. Scrap Market

Create a marketplace with three main categories:

### Raw Materials

Users can list reusable waste materials for other creators.

### Upcycled Products

Users can sell finished products created from waste.

### Free and Donation

Users can offer reusable materials or finished products for free.

Each listing should display:

- Product photographs.
- Product name.
- Description.
- Materials.
- Price or free status.
- Seller profile.
- General location.
- Listing availability.

Implement search, filters, product details, saved listings, and buyer inquiries.

For the hackathon MVP, prioritize a functional listing and inquiry system instead of complex payment integrations.

## 14. Custom Requests

Allow users to request specific upcycled products.

Example:

A buyer wants a desk organizer made from recycled cardboard.

Creators can browse requests and submit offers.

AI can recommend suitable requests based on the creator's available materials and supported project types.

## 15. Impact Tracker

Create a personal environmental impact dashboard.

Track:

- Total waste repurposed.
- Completed projects.
- Material composition.
- Products kept.
- Products sold.
- Products donated.
- Estimated expenses avoided.
- Confirmed sales revenue.

Separate measured values from estimated values.

Only calculate carbon emission savings when credible emission factors and calculation methods are available.

Provide daily, weekly, monthly, and all-time filters.

Show progress through interactive charts and material breakdowns.

## 16. User Motivation

Encourage users through practical benefits:

- Save money by creating useful products.
- Earn money by selling creations.
- Sell reusable materials without crafting.
- Receive custom product requests.
- Track personal environmental contributions.
- Discover creations from other users.

Add optional achievements and weekly challenges after the main features are working.

## 17. Database

Design the Supabase database with the following core tables:

- profiles
- materials
- project_templates
- recommendations
- tutorial_steps
- projects
- project_materials
- project_verifications
- marketplace_listings
- listing_inquiries
- custom_requests
- request_offers
- impact_records
- saved_listings

Use proper relationships, foreign keys, indexes, timestamps, and Row Level Security.

Users must only be able to modify their own private data.

Public marketplace listings should be accessible according to their visibility status.

## 18. Hackathon Judging Criteria

Optimize the application according to the official Theme Track scoring.

### Impact on the Waste Problem, 35 points

Demonstrate measurable waste reduction through completed projects, material reuse, and redistribution.

### Technical Execution, 25 points

Demonstrate functional AI image recognition, personalized recommendations, validated structured AI output, procedural 3D generation, and interactive animations.

### Feasibility, 20 points

Ensure the application is accessible through ordinary smartphones and computers.

Prioritize affordable materials, realistic tutorials, reliable AI output, and maintainable infrastructure.

### Presentation and Demo Clarity, 20 points

Create a complete and understandable demonstration from waste scanning to product completion and environmental impact tracking.

## 19. Development Priorities

Phase 1, Core Infrastructure

- Project initialization.
- Database.
- Authentication.
- Design system.
- Landing page.
- Application navigation.

Phase 2, AI and Materials

- Scrap Scanner.
- Material inventory.
- AI recommendations.
- Structured tutorial generation.

Phase 3, 3D Workshop

- Procedural object library.
- Interactive 3D viewer.
- Animation engine.
- Tutorial navigation.
- Supported construction operations.

Phase 4, Circular Economy

- Project completion.
- AI-assisted verification.
- Marketplace.
- Custom requests.
- Impact dashboard.

Phase 5, Finalization

- Testing.
- Responsive optimization.
- Performance optimization.
- Security review.
- Deployment.
- Demo preparation.

## 20. MVP Requirements

Prioritize at least three complete, reliable, and visually polished 3D projects:

1. Plastic bottle hanging planter.
2. Cardboard desk organizer.
3. Tin can pencil holder.

Each project must support the complete workflow from material recognition to tutorial completion.

The AI must dynamically adapt recommendations and supported tutorial parameters according to user input.

Do not sacrifice functional features to create a large number of unfinished features.

## 21. Demo Scenario

Prepare a complete demonstration:

1. Open the ScrapLab landing page.
2. Sign in.
3. Upload a photograph of household waste.
4. Review detected materials.
5. Generate personalized product recommendations.
6. Select a recommended product.
7. Open the interactive 3D workshop.
8. Demonstrate cutting and assembly animations.
9. Complete the project.
10. Upload the finished product photograph.
11. Confirm the material weight reused.
12. Publish the product to the marketplace.
13. View the updated environmental impact dashboard.

## 22. Development Rules

- Do not create non-functional buttons.
- Do not fabricate AI responses.
- Do not use hardcoded results as a substitute for working features.
- Clearly label all sample and demonstration data.
- Implement proper loading, empty, success, and error states.
- Handle unavailable AI services gracefully.
- Optimize 3D performance for mobile devices.
- Validate AI-generated JSON on the server.
- Implement database security policies.
- Create reusable components.
- Maintain a consistent design system.
- Test the complete user workflow.
- Include a README and .env.example.
- Ensure the project can be deployed to Vercel.

Before implementation, inspect the existing repository if one is available.

Create a PRD.md, ARCHITECTURE.md, and TASKS.md containing the product requirements, technical architecture, database structure, 3D engine specification, and development checklist.

Then proceed with implementation according to the development priorities.

The final result must be a functional, polished, hackathon-ready product rather than a static website prototype.

Always prioritize ScrapLab's central mission:

Transform household waste into real value through creativity, technology, and practical environmental action.
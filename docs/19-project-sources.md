# Five projects to use on a sales call

Local pitch 0.20.6 · 26 December 2026

## During the call

1. Open **Knowledge** and expand **Customer experience, backend and presentation** to read a project before the call. During a meeting, **View more** on a cited cue shows the workflow, implementation and a question to ask.
2. For a slide, click **Slide** in Meet or **Create slide** in the presenter. Type a project name or pick **Approved example**. Choose **Use prepared slide** to get editable copy without a model call. OPRO has separate supplier selection and RFQ slides.
3. For an animation, click **Explainer** in Meet or **Animate** on the website. Describe one change you want the client to see. Expand **Review project details to send** before generating. The brief includes the request and selected example, including the illustration idea. It excludes the transcript, repository code and credentials.
4. Preview the result. **Add to end of deck** saves it to this meeting. **Show selected** controls what the client sees. The separate Presentation tab keeps its own additions in the browser tab. The approved master has 12 pages with the OKNO and NHB tours at 8 and 10.

## OKNO Modhomes

**Start with Forza.** A visitor chooses a model from the Signature collection, explores it and checks the gallery and floor plan. Ask which details buyers need before they book a visit.

The team chooses the order, cover media and visibility of models. Next.js exposes the published content revision. When the local enquiry feature is enabled, the server checks submissions and saves them in SQLite. Confirm availability before promising a live enquiry demo.

Use the owner's **OKNO Homes/website** working tree, including local changes. The reviewed files are `docs/model-collection.md`, `src/data/models.ts`, `src/lib/publicContent.ts`, `src/app/api/site-content/route.ts`, `src/app/api/enquiries/route.ts` and `src/lib/enquiryStore.ts`. Keep source files, private media and admin settings outside Meet Bot. Use the existing film for an exact view of the site. Label a drawn floor plan as illustrative.

## OPRO Maldives

**For resort sourcing**, show one requirement that separates two offers. The buyer makes the choice. The [catalogue](https://github.com/cyberpaapi/opro-db/blob/a883d326b0d2e3818a2f257aaaf3d920dc1f32b9/app/catalog-browser.tsx) loads a JSON file and filters by item, SKU, category and unit in the browser. Staff can export matches to CSV.

**For RFQ procurement**, show a missing unit rate. The buyer checks coverage, freight and duties before comparing totals. A split award must cover every item. Ask who approves exceptions. The [comparison rules](https://github.com/cyberpaapi/rfq-app/blob/f41fca3ed98f2c64a96c895700a4d415492cb2c7/shared/evaluation.js), [approval routes](https://github.com/cyberpaapi/rfq-app/blob/f41fca3ed98f2c64a96c895700a4d415492cb2c7/server/routes/rfqs.js) and [versioned PostgreSQL storage](https://github.com/cyberpaapi/rfq-app/blob/f41fca3ed98f2c64a96c895700a4d415492cb2c7/server/lib/cloud-store.js) support this walkthrough. No direct catalogue-to-RFQ integration was verified.

## Proofit

**Follow one defect through the report.** The inspector marks a photo, adds the observation, checks the draft and exports a PDF. Ask who reviews findings before a client sees them. The [editor](https://github.com/cyberpaapi/proofit-app/blob/7abf0eb68e83400bcc1a2bf5333dcf6e78e3735a/src/pages/Editor.tsx) and [review screen](https://github.com/cyberpaapi/proofit-app/blob/7abf0eb68e83400bcc1a2bf5333dcf6e78e3735a/src/pages/Review.tsx) use a [workspace that checks for conflicting saves](https://github.com/cyberpaapi/proofit-app/blob/7abf0eb68e83400bcc1a2bf5333dcf6e78e3735a/server/workspace.ts).

The public site has a separate [Next.js enquiry and appointment handler](https://github.com/cyberpaapi/ProofitRevamp/blob/765550d3c53d976648714abab98de087e3e3a806/app/api/enquiry/route.ts). Keep bookings separate from report editing unless the team confirms a handoff.

## Vivid Design Studio · Demo

**Show the room from one viewpoint.** Rotate the room, hold the camera and change the illustrated finish. Ask which choice a client needs to see in context. The [demo](https://github.com/cyberpaapi/Vividdesigns-demo/tree/258434f2f2468943178a28df3277526f48105492) uses prepared examples and a [Three.js viewer](https://github.com/cyberpaapi/Vividdesigns-demo/blob/258434f2f2468943178a28df3277526f48105492/room-viewer.js). Its code supports browser rendering. A design generation backend is unverified.

## Ohh My Dog · Demo

**Follow the application reference.** An adopter chooses a fictional dog, applies and checks the status. Staff review the request and arrange a meeting. Ask when an applicant needs an update. The [React and Express demo](https://github.com/cyberpaapi/boop-dog-shop/tree/724bd7238a7eb8b56a3fdc7b3b127b9c17f20e49) uses SQLite locally and PostgreSQL when hosted. The [adoption handler](https://github.com/cyberpaapi/boop-dog-shop/blob/724bd7238a7eb8b56a3fdc7b3b127b9c17f20e49/server/adoption.js) checks the previous status before accepting a staff update.

## Maintaining the examples

The six prepared slides and illustration directions live in `src/case-guides.ts`. The knowledge entries and matching rules live in `src/case-studies.ts`. Editing or deleting a source withdraws its prepared details. The app checks the source again before generating and validates the reference when appending to a saved meeting. The MVP planner still uses conversation evidence first. No background repository sync runs during a call.

After updates run `npm run check`, `npm test`, `MEET_BOT_LOCAL_TEST=1 npm run build:extensions` and `node test/browser/project-guides.mjs`. The last check uses an isolated local workspace on port 4174, a mock Meet and a simulated animation response.

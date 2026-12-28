# Adding slides, researching a project and showing a prototype

Local pitch 0.21.0 · 26 December 2026

## Create a slide during a call

Open **Slide** in Meet or **Create slide** on the website. Try “Show how Proofit turns a site photo into a report.” Check **Approved example** and expand **Review project details to send**. Pick **Use prepared slide** for reviewed copy or **Generate slide** for a new draft. Review the copy and select **Preview**.

**Add to end of deck** in Meet keeps the current slide on screen. On the website you can insert after the selected page. Use **Show selected** when you’re ready. The private talking point stays out of the audience view and the exported slide.

The original 12 pages stay intact, including the OKNO and NHB videos on pages 8 and 10. The generator writes copy. The presentation applies the typography, artwork and layout. A prompt cannot choose a new theme or load an arbitrary image.

## Design matrix

Measurements are PowerPoint points on a 960 × 540 canvas. References use the visible page order in the 12-page presentation.

| Check | Earlier generated slide | Approved master | Current slide |
| --- | --- | --- | --- |
| Light palette | F6F8FB, 091226, 003DFF | Pages 3 and 5 use F7F9FC, 0C1425, 164BFA | Same three values |
| Dark palette | One light layout | Pages 4 and 7 use 091226, FFFFFF, 8FCCFF | Same three values on dark layouts |
| Title | Whole title in one serif block | DM Sans lead, blue italic Times New Roman phrase | Two editable runs in separate text boxes. Long headings scale down. |
| Case copy | Arial, 23 or 26 pt | DM Sans, 22.5 and 21.75 pt | Uses the master sizes when the text fits. Long first sentences share one text area. |
| Project photography | No image | Portrait area 423 × 540, flush to one edge | Matching crop for each master image. Vivid and Ohh My Dog use their own approved images. |
| OKNO | Same layout as every topic | Full-width 960 × 300 panorama over two columns | Original crop, with headline left and explanation right |
| New topic | Generic text on a light page | Page 12 has a full-bleed image, company mark and address | Uses page 12 artwork and palette, with the new topic on the left |
| Export | Preview and export had separate style logic | Text and photos are editable | One frame definition feeds the overlay, presenter and PowerPoint. PowerPoint needs DM Sans and Times New Roman installed for the closest match. |

OPRO RFQ uses the resort photograph as context. It is not a screenshot of the RFQ app. New project art comes from the approved [Vivid room](https://github.com/cyberpaapi/Vividdesigns-demo/blob/258434f2f2468943178a28df3277526f48105492/assets/experimental-v2/01-living-sun-mobile.webp) and [Ohh My Dog profile](https://github.com/cyberpaapi/boop-dog-shop/blob/724bd7238a7eb8b56a3fdc7b3b127b9c17f20e49/public/chutney-card.webp). See [project sources](19-project-sources.md) for the scope of each example.

## Use the suggester

Open **More controls** and **Ask a different question**. Choose the source that fits the question.

- **Ask GPT** uses the active agency library. For example, ask how OPRO handles incomplete quotes. Expand **View more** for the customer workflow, implementation details and a question to ask.
- **GitHub** accepts a name or an exact public repository such as `expressjs/express`. The approved agency repositories use reviewed notes. Other public matches require an identifiable repository and a readable README. The model receives a filtered excerpt. Click the source to verify the explanation. A README can describe a design without proving what runs in production.
- **Web search** accepts a public product name. The model must complete a search and provide a usable HTTPS citation. This action uses the OpenAI budget. It does not save the result to Knowledge.

Before starting transcription, optionally enable **Search public GitHub for named project questions**. A clear request such as “How does Cellbird work?” sends just the extracted name to the lookup. A passing mention may be private, so the overlay avoids searching every word. If the name is ambiguous, enter the exact owner and repository. Search results never become requirements automatically.

## Show the client what would happen

The planner starts from the saved conversation. It uses a past project only for a comparison the client explicitly requested. Review **Full brief for Codex** before approving. The brief separates the first customer screen, the walkthrough, proposed architecture, simulated services and deferred work.

In the [offline repair example](../fixtures/repair-demo.html), submit the leak, select a plumbing team and assign it. Open **How it works**. The same ticket and assigned team appear in the diagram. The SMS is simulated. Return to the customer view to see what the resident sees. Reset clears the sample state.

The connector checks a visible action, a separate diagram that opens and closes, and horizontal fit at 390 and 1280 pixels. These checks catch broken controls. They cannot establish that an implementation is correct or that a proposed backend exists.

## Repeat the local checks

Run from the repository root after installing dependencies and preparing the compact pitch. Stop any local pitch server before the packaged overlay test, which needs port 4174.

```sh
npm run check
MEET_BOT_LOCAL_TEST=1 npm run build:extensions
node --test --test-concurrency=3 test/*.test.ts test/*.test.mjs
MATRIX_DIR=dist/review/matrix node test/browser/slide-matrix.mjs
node test/browser/project-guides.mjs
node test/browser/pitch.mjs
node test/browser/delivery.mjs
```

The matrix renders six prepared examples, a new topic and a long title in Chromium. It checks text bounds, loaded artwork and preview agreement, then compares the exported typefaces and colors with the master XML. Keep the inspection deck in private storage because it includes the original videos. These browser checks use fictional calls and an offline demo. They do not start a paid cloud build.

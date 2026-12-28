// Sales-safe summaries from the reviewed sources in docs/19-project-sources.md.
// Visual directions describe an illustration. They are not claims about the product.
export type CaseGuide = {
  demo?: boolean;
  customer: string;
  operation: string;
  backend: string;
  visual: string;
  slide: { title: string; body: string };
};

const guides: Record<string, CaseGuide> = {
  "case-okno": {
    customer: "Buyers open Forza in the Signature collection, explore the house and switch between photographs and the floor plan.",
    operation: "The team controls which models appear, their order, cover images and whether buyers can configure them.",
    backend: "Next.js serves published content by revision. With local enquiries enabled, the server validates each request and saves it in SQLite.",
    visual: "Move from the collection to Forza, then align a plan with its gallery view. Use Forza only. Keep any illustrated plan schematic.",
    slide: {
      title: "OKNO · From the gallery to the floor plan",
      body: "A buyer opens Forza, looks around the home and checks the layout. The team can change the gallery and decide which models offer configuration."
    }
  },
  "case-opro": {
    customer: "A resort buyer checks supplier offers against the resort’s requirements and reviews a shortlist.",
    operation: "The buyer chooses the supplier. A separate OPRO catalogue lets staff look up items by name, category, unit or SKU and export the matches.",
    backend: "The catalogue filters a JSON file in the browser and exports CSV. In the separate RFQ app, Express checks awards and PostgreSQL stores revisions.",
    visual: "Align two offers with a resort brief. Highlight a requirement one supplier missed. Let the buyer make the final choice. Keep catalogue lookup separate.",
    slide: {
      title: "OPRO · Which supplier fits the resort?",
      body: "Two offers can look similar until the buyer checks each one against the resort’s requirements. The team reviews the shortlist and makes the final choice."
    }
  },
  "case-opro-rfq": {
    customer: "Buyers compare quotes against one item list. Missing or zero rates count as unquoted, and freight and duties change the total.",
    operation: "Reviewers can award the whole order or split it across qualified suppliers. Every item needs coverage. Staff check deliveries before rating suppliers.",
    backend: "React shows the comparison. Express checks approvals and award coverage. The hosted app uses versioned PostgreSQL storage.",
    visual: "Keep one order in view. Align supplier quotes by item, reveal a missing rate and add freight. Show the buyer splitting the order so every row is covered.",
    slide: {
      title: "OPRO · A missing price changes the decision",
      body: "A blank rate is an unquoted item. Buyers check coverage, add freight and duties, then choose one supplier or split the order without leaving a gap."
    }
  },
  "case-proofit": {
    customer: "An inspector marks a defect on a photograph, adds the finding to the report and checks the draft before exporting a PDF.",
    operation: "The separate Proofit website collects enquiries and appointment requests. Staff manage those requests independently of inspection reports.",
    backend: "The report app checks the saved version before writing to private blob storage to catch conflicting edits. The Next.js website validates appointment requests.",
    visual: "Follow one marked crack from an inspection photo to the matching report entry. Pause for the inspector’s review, then reveal the PDF. Keep bookings separate.",
    slide: {
      title: "Proofit · From a site photo to a report",
      body: "An inspector marks a defect on a photo, adds an observation and checks the report before exporting it. The client can see which finding goes with which image."
    }
  },
  "case-vivid": {
    demo: true,
    customer: "In the Vivid Design Studio demo, visitors move from an opening film into a living room they can rotate and inspect.",
    operation: "Visitors explore prepared material and lighting examples. The demo illustrates choices using existing scenes.",
    backend: "The browser renders the room with Three.js and bundled models. Viewers load near their sections and pause off screen. The demo uses prepared assets.",
    visual: "Illustrate the demo with a slow orbit around a living room. Hold the angle while the material or lighting example changes. Label the scene as a demo.",
    slide: {
      title: "Vivid Design Studio · Inside the room",
      body: "In this demo, visitors rotate a living room and explore prepared finishes and lighting examples. A designer can use the same view to discuss what feels right."
    }
  },
  "case-ohh-my-dog": {
    demo: true,
    customer: "In the Ohh My Dog demo, a visitor opens a dog’s profile, applies to adopt and uses a reference to track the application.",
    operation: "Staff review applications, arrange meetings and update the status. The demo has fictional listings, care requests and shop orders.",
    backend: "React shows the profiles. Express validates submissions and checks the previous status before saving a change. Storage uses SQLite locally or PostgreSQL when hosted.",
    visual: "Use a fictional dog profile. Carry the same reference from application to staff review, then show the status changing to Meeting on the applicant’s phone. Label it a demo.",
    slide: {
      title: "Ohh My Dog · What happens after applying?",
      body: "In this demo, an adopter chooses a dog and submits a request. Staff review it and set up a meeting. The adopter can check progress using the same reference."
    }
  }
};

export function caseGuide(id: string): CaseGuide | undefined {
  return Object.hasOwn(guides,id) ? guides[id] : undefined;
}

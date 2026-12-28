export type Evidence = Readonly<{
  id: string;
  title: string;
  excerpt: string;
  url: string;
  version: number;
}>;

type Project = Readonly<{
  evidence: Evidence;
  capabilities: readonly (readonly string[])[];
}>;

const companySite = "https://www.alphacodeai.com/";

// Public facts only. Treat related capabilities as examples, not proof of a prospect's exact requirements.
export const workflowAutomation: Evidence = {
  id: "alphacode-applied-ai",
  title: "Workflow automation",
  excerpt: "AlphaCode AI builds AI workflows, private copilots and retrieval systems around business processes.",
  url: companySite,
  version: 1,
};

export const projects: readonly Project[] = [
  {
    evidence: {
      id: "alphacode-shapotools",
      title: "Shapotools · Offer operations",
      excerpt: "AlphaCode AI turned a complex commercial workbook into a guided workflow for product configuration, rule checks, revisions and offer documents.",
      url: companySite,
      version: 1,
    },
    capabilities: [
      ["approval workflow", "approval workflows", "approval flow", "multi step approval", "dual approval", "purchase approval", "purchase approvals"],
      ["offer operations", "workbook", "pricing rules", "quote generation", "commercial approvals"],
      ["rule checks", "configuration", "revisions"],
    ],
  },
  {
    evidence: {
      id: "alphacode-proofit",
      title: "Proofit · Guided enquiries",
      excerpt: "AlphaCode AI built a digital experience with guided service discovery, structured enquiry capture and an assistant that can route serious property concerns toward an appointment.",
      url: companySite,
      version: 1,
    },
    capabilities: [
      ["enquiry form", "inquiry form", "website enquiries", "website inquiries", "lead intake"],
      ["intake queue", "submission queue"],
    ],
  },
  {
    evidence: {
      id: "alphacode-opro",
      title: "Opro Maldives · Project control",
      excerpt: "AlphaCode AI designed a project-control product that brought progress, cost variance and decision points into one view.",
      url: companySite,
      version: 1,
    },
    capabilities: [
      ["project control", "project management", "project dashboard"],
      ["budgets", "milestones", "cost variance", "procurement"],
    ],
  },
];

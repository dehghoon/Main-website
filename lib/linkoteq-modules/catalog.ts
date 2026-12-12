export type LinkoteqModuleProposal = {
  slug: string;
  title: string;
  category: "Loads" | "Steel" | "Concrete";
  sourceWorkbook: string;
  summary: string;
  readiness: "Page proposal";
};

export const LINKOTEQ_MODULE_PROPOSALS: readonly LinkoteqModuleProposal[] = [
  {
    slug: "wind-asce-7-10",
    title: "Wind Loads",
    category: "Loads",
    sourceWorkbook: "ASCE 7-10 Wind Loads",
    summary: "A proposed input-to-results workspace for velocity pressure, net wall pressure and a transparent preliminary force summary.",
    readiness: "Page proposal",
  },
  {
    slug: "roof-snow-and-drift",
    title: "Roof Snow and Drift",
    category: "Loads",
    sourceWorkbook: "Roof Snow and Drift Worksheets",
    summary: "A proposed roof-condition workspace for uniform snow, parapet and lower-roof accumulation inputs.",
    readiness: "Page proposal",
  },
  {
    slug: "steel-beam-selection",
    title: "Steel Beam Selection",
    category: "Steel",
    sourceWorkbook: "Steel Beam Selection Table",
    summary: "A proposed beam workspace that separates factored strength checks from service-load deflection results.",
    readiness: "Page proposal",
  },
  {
    slug: "rc-flexure-and-shear",
    title: "RC Flexure and Shear",
    category: "Concrete",
    sourceWorkbook: "RC Flexure and Shear Capacity",
    summary: "A proposed concrete section workspace for geometry, reinforcement, demands and governing utilization.",
    readiness: "Page proposal",
  },
  {
    slug: "fillet-weld-strength",
    title: "Fillet Weld Strength",
    category: "Steel",
    sourceWorkbook: "Fillet Weld Strength (historical S16-09)",
    summary: "Review the source worksheet's weld and base-metal resistance arithmetic with live inputs and a trace.",
    readiness: "Page proposal",
  },
  {
    slug: "anchor-rod-plate-washer-dimensions",
    title: "Anchor Rod Plate Washer Dimensions",
    category: "Steel",
    sourceWorkbook: "Plate Washer Dimensions for Anchor Rods",
    summary: "Explore the worksheet arithmetic for square plate side, bearing pressure and washer thickness.",
    readiness: "Page proposal",
  },
];

export const linkoteqModulePath = (slug: string) => `/knowledge/linkoteq-modules/${slug}`;

export function getLinkoteqModuleProposal(slug: string) {
  return LINKOTEQ_MODULE_PROPOSALS.find((module) => module.slug === slug);
}

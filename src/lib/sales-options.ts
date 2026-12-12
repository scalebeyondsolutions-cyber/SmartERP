export const OPPORTUNITY_STAGES = [
  "New",
  "Discussion",
  "Negotiation",
  "Quotation Sent",
  "Won",
  "Lost",
] as const;

export const QUOTATION_STATUSES = [
  "Draft",
  "Sent",
  "Viewed",
  "Accepted",
  "Rejected",
  "Expired",
] as const;

export const DISCOUNT_TYPES = [
  { value: "amount", label: "Amount (INR)" },
  { value: "percentage", label: "Percentage" },
] as const;

export const PRODUCT_UNITS = [
  "Each",
  "Hour",
  "Day",
  "Month",
  "Project",
  "Kg",
  "Litre",
  "Set",
] as const;

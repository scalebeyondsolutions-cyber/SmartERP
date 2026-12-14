export const INDIAN_STATES_AND_UTS = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export const CUSTOMER_TYPES = ["Individual", "Business", "Institution"] as const;
export const CUSTOMER_SOURCES = ["Field Visit", "Reference", "Other"] as const;
export const CUSTOMER_STATUSES = ["Active", "Inactive"] as const;
export const LEAD_PRIORITIES = ["High", "Medium", "Low"] as const;
export const LEAD_STATUSES = [
  "New",
  "Assigned",
  "Contacted",
  "Qualified",
  "Not Interested",
  "Converted",
  "Lost",
] as const;
export const OPEN_LEAD_STATUSES = LEAD_STATUSES.filter(
  (status) => !["Not Interested", "Converted", "Lost"].includes(status),
);

export function crmRecordNumber(prefix: string, id: string) {
  return `${prefix}-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

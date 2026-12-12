export const FOLLOW_UP_MODES = ["Phone", "WhatsApp", "Email", "Direct Visit"] as const;
export const CONTACT_STATUSES = ["Connected", "Not Connected", "Busy", "Switched Off"] as const;
export const CUSTOMER_RESPONSES = ["Interested", "Not Interested", "Need Time"] as const;
export const FOLLOW_UP_STATUSES = ["Completed", "Pending"] as const;

export function todayInIndia() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

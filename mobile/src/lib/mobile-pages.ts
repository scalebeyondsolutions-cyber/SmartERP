import type { ComponentProps } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { SupabaseClient } from "@supabase/supabase-js";

export const MOBILE_PAGE_KEYS = [
  "mobile-add-lead",
  "mobile-add-customer",
  "mobile-add-invoice",
  "mobile-invoice",
  "mobile-add-payment",
  "mobile-receipt",
  "mobile-account-statement",
  "mobile-balance-payment",
  "mobile-add-crm-call",
  "mobile-my-attendance",
  "mobile-leave-request",
  "mobile-leave-approval",
  "mobile-salary-slip",
] as const;

export type MobilePage = {
  id: string;
  page_key: string;
  name: string;
  route: string;
  sort_order: number;
};

export type MobilePageAccess = {
  pages: MobilePage[];
  message: string | null;
};

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

const pageIcons: Record<(typeof MOBILE_PAGE_KEYS)[number], IconName> = {
  "mobile-add-lead": "account-plus-outline",
  "mobile-add-customer": "account-multiple-plus-outline",
  "mobile-add-invoice": "file-plus-outline",
  "mobile-invoice": "file-document-outline",
  "mobile-add-payment": "cash-plus",
  "mobile-receipt": "receipt-text-outline",
  "mobile-account-statement": "text-box-check-outline",
  "mobile-balance-payment": "cash-sync",
  "mobile-add-crm-call": "phone-plus-outline",
  "mobile-my-attendance": "calendar-check-outline",
  "mobile-leave-request": "calendar-arrow-right",
  "mobile-leave-approval": "calendar-check",
  "mobile-salary-slip": "cash-multiple",
};

export function mobilePageIcon(pageKey: string): IconName {
  return pageIcons[pageKey as keyof typeof pageIcons] ?? "view-grid-outline";
}

export function mobilePageSlug(pageKey: string) {
  return pageKey.startsWith("mobile-") ? pageKey.slice("mobile-".length) : pageKey;
}

function throwOnQueryError(
  error: { message: string } | null,
  operation: string,
): void {
  if (error) {
    console.error(`SmartERP mobile ${operation} failed`, error.message);
    throw new Error(`Unable to ${operation}. Please try again.`);
  }
}

export async function getAssignedMobilePages(
  client: SupabaseClient,
  userId: string,
): Promise<MobilePageAccess> {
  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("company_id, business_role_id")
    .eq("user_id", userId)
    .maybeSingle();
  throwOnQueryError(profileError, "load your employee profile");

  if (!profile?.company_id || !profile.business_role_id) {
    return {
      pages: [],
      message: "Your account is not assigned to a company role yet.",
    };
  }

  const { data: module, error: moduleError } = await client
    .from("modules")
    .select("id")
    .eq("module_key", "mobile-app")
    .eq("is_active", true)
    .maybeSingle();
  throwOnQueryError(moduleError, "load the Mobile App module");
  if (!module) {
    throw new Error("The Mobile App module is missing. Apply the latest Supabase migrations.");
  }

  const { data: companyModule, error: companyModuleError } = await client
    .from("company_modules")
    .select("module_id")
    .eq("company_id", profile.company_id)
    .eq("module_id", module.id)
    .maybeSingle();
  throwOnQueryError(companyModuleError, "check your company modules");
  if (!companyModule) {
    return {
      pages: [],
      message: "The Mobile App module has not been enabled for your company.",
    };
  }

  const { data: assignments, error: assignmentError } = await client
    .from("role_pages")
    .select("page_id")
    .eq("role_id", profile.business_role_id);
  throwOnQueryError(assignmentError, "load your page assignments");
  const pageIds = (assignments ?? []).map((assignment) => assignment.page_id);
  if (!pageIds.length) {
    return {
      pages: [],
      message: "No Mobile App pages have been assigned to your role.",
    };
  }

  const { data: pages, error: pagesError } = await client
    .from("pages")
    .select("id, page_key, name, route, sort_order")
    .eq("module_id", module.id)
    .eq("is_active", true)
    .in("id", pageIds)
    .order("sort_order");
  throwOnQueryError(pagesError, "load your Mobile App pages");

  return {
    pages: pages ?? [],
    message: pages?.length ? null : "No Mobile App pages have been assigned to your role.",
  };
}

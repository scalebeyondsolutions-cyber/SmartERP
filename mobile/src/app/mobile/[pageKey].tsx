import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import {
  getAssignedMobilePages,
  MOBILE_PAGE_KEYS,
  mobilePageIcon,
  mobilePageSlug,
  type MobilePage,
} from "../../lib/mobile-pages";
import { supabase } from "../../lib/supabase";

export function generateStaticParams(): Record<string, string>[] {
  return MOBILE_PAGE_KEYS.map((pageKey) => ({ pageKey: mobilePageSlug(pageKey) }));
}

export default function MobilePageScreen() {
  const { pageKey } = useLocalSearchParams<{ pageKey: string }>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [page, setPage] = useState<MobilePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function verifyPageAccess() {
      if (!userId || !supabase) {
        setLoading(false);
        setError("Sign in to open this mobile page.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const access = await getAssignedMobilePages(supabase, userId);
        if (!active) return;
        const assignedPage = access.pages.find(
          (item) => item.route.split("/").pop() === pageKey,
        );
        if (!assignedPage) {
          setError("This page is not assigned to your company role.");
          return;
        }
        setPage(assignedPage);
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to verify page access. Please try again.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void verifyPageAccess();
    return () => {
      active = false;
    };
  }, [pageKey, userId]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={20}
            color="#167c79"
          />
          <Text style={styles.backText}>Home</Text>
        </Pressable>

        {loading ? (
          <View style={styles.messageCard}>
            <ActivityIndicator color="#167c79" />
            <Text style={styles.messageText}>Checking page access...</Text>
          </View>
        ) : error ? (
          <View style={styles.messageCard}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={28}
              color="#b13d3d"
            />
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          </View>
        ) : page ? (
          <View style={styles.pageCard}>
            <View style={styles.pageIcon}>
              <MaterialCommunityIcons
                name={mobilePageIcon(page.page_key)}
                size={27}
                color="#167c79"
              />
            </View>
            <Text style={styles.eyebrow}>MOBILE APP</Text>
            <Text style={styles.title}>{page.name}</Text>
            <Text style={styles.description}>
              This page is enabled for your role. Its mobile workflow is ready
              to be connected to the company data.
            </Text>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f6f8fa",
  },
  content: {
    flex: 1,
    padding: 20,
  },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 42,
    marginBottom: 15,
  },
  backText: {
    color: "#167c79",
    fontSize: 13,
    fontWeight: "600",
  },
  messageCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 14,
    backgroundColor: "#fff",
  },
  messageText: {
    color: "#718092",
    fontSize: 13,
  },
  errorText: {
    color: "#b13d3d",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
  pageCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 14,
    backgroundColor: "#fff",
  },
  pageIcon: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 19,
    borderRadius: 17,
    backgroundColor: "#e8f5f0",
  },
  eyebrow: {
    marginBottom: 8,
    color: "#167c79",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: "#182b3c",
    fontSize: 23,
    fontWeight: "700",
    textAlign: "center",
  },
  description: {
    maxWidth: 320,
    marginTop: 12,
    color: "#718092",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
});

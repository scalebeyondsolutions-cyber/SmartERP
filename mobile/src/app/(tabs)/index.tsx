import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth-context";
import {
  getAssignedMobilePages,
  mobilePageIcon,
  mobilePageSlug,
  type MobilePage,
} from "../../lib/mobile-pages";
import { supabase } from "../../lib/supabase";

export default function HomeScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [pages, setPages] = useState<MobilePage[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadPages() {
      if (!userId || !supabase) {
        setPages([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const access = await getAssignedMobilePages(supabase, userId);
        if (!active) return;
        setPages(access.pages);
        setMessage(access.message);
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load your mobile pages. Please try again.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPages();
    return () => {
      active = false;
    };
  }, [userId]);

  const displayName =
    session?.user.user_metadata?.full_name ?? session?.user.email ?? "there";

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <View>
            <Text style={styles.eyebrow}>SMARTERP MOBILE</Text>
            <Text style={styles.title}>Home</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {String(displayName).trim().charAt(0).toUpperCase() || "S"}
            </Text>
          </View>
        </View>

        <View style={styles.welcomeCard}>
          <Text style={styles.welcomeLabel}>YOUR WORKSPACE</Text>
          <Text style={styles.welcomeTitle}>Welcome back</Text>
          <Text style={styles.welcomeCopy}>{displayName}</Text>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Your mobile pages</Text>
          {!loading && pages.length > 0 ? (
            <Text style={styles.pageCount}>{pages.length} available</Text>
          ) : null}
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color="#167c79" />
            <Text style={styles.stateText}>Loading your assigned pages...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={25}
              color="#b13d3d"
            />
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          </View>
        ) : pages.length ? (
          <View style={styles.pageGrid}>
            {pages.map((page) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={page.name}
                key={page.id}
                onPress={() =>
                  router.push({
                    pathname: "/mobile/[pageKey]",
                    params: { pageKey: mobilePageSlug(page.page_key) },
                  })
                }
                style={({ pressed }) => [
                  styles.pageCard,
                  pressed && styles.pageCardPressed,
                ]}
              >
                <View style={styles.pageIcon}>
                  <MaterialCommunityIcons
                    name={mobilePageIcon(page.page_key)}
                    size={23}
                    color="#167c79"
                  />
                </View>
                <Text style={styles.pageName}>{page.name}</Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={19}
                  color="#9aa7b0"
                />
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons
              name="view-grid-outline"
              size={26}
              color="#167c79"
            />
            <Text style={styles.stateText}>
              {message ?? "No mobile pages are available for this account."}
            </Text>
            <Text style={styles.stateHint}>
              Ask your company administrator to enable the Mobile App module
              and assign pages to your role.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f6f8fa",
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 30,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 21,
  },
  eyebrow: {
    marginBottom: 6,
    color: "#167c79",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: "#182b3c",
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  avatar: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#d8f1e8",
  },
  avatarText: {
    color: "#167c79",
    fontSize: 16,
    fontWeight: "700",
  },
  welcomeCard: {
    marginBottom: 27,
    padding: 20,
    borderRadius: 14,
    backgroundColor: "#1d5960",
  },
  welcomeLabel: {
    color: "#a6d9cd",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.3,
  },
  welcomeTitle: {
    marginTop: 10,
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
  },
  welcomeCopy: {
    marginTop: 6,
    color: "#d4e5e3",
    fontSize: 12,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  sectionTitle: {
    color: "#182b3c",
    fontSize: 16,
    fontWeight: "700",
  },
  pageCount: {
    color: "#718092",
    fontSize: 11,
  },
  pageGrid: {
    gap: 10,
  },
  pageCard: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 11,
    backgroundColor: "#fff",
  },
  pageCardPressed: {
    opacity: 0.72,
  },
  pageIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    borderRadius: 12,
    backgroundColor: "#e8f5f0",
  },
  pageName: {
    flex: 1,
    color: "#24394a",
    fontSize: 13,
    fontWeight: "600",
  },
  stateCard: {
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 22,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 12,
    backgroundColor: "#fff",
  },
  stateText: {
    color: "#34495a",
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  stateHint: {
    color: "#718092",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
  },
  errorText: {
    color: "#b13d3d",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});

import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth-context";
import { supabase } from "../../lib/supabase";

export default function SettingsScreen() {
  const { session } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    if (!supabase) {
      setError("Authentication is not configured.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) setError("Unable to sign out. Please try again.");
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>PREFERENCES</Text>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Manage your mobile account.</Text>

        <View style={styles.accountCard}>
          <View style={styles.accountIcon}>
            <MaterialCommunityIcons
              name="account-outline"
              size={24}
              color="#167c79"
            />
          </View>
          <View style={styles.accountDetails}>
            <Text style={styles.accountLabel}>Signed in as</Text>
            <Text style={styles.accountEmail}>
              {session?.user.email ?? "SmartERP account"}
            </Text>
          </View>
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={pending}
          onPress={handleSignOut}
          style={({ pressed }) => [
            styles.signOutButton,
            pressed && styles.pressed,
            pending && styles.disabled,
          ]}
        >
          {pending ? (
            <ActivityIndicator color="#b13d3d" />
          ) : (
            <>
              <MaterialCommunityIcons
                name="logout"
                size={19}
                color="#b13d3d"
              />
              <Text style={styles.signOutText}>Sign out</Text>
            </>
          )}
        </Pressable>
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
    padding: 20,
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
  subtitle: {
    marginTop: 7,
    marginBottom: 24,
    color: "#718092",
    fontSize: 13,
  },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 12,
    backgroundColor: "#fff",
  },
  accountIcon: {
    width: 43,
    height: 43,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    borderRadius: 12,
    backgroundColor: "#e8f5f0",
  },
  accountDetails: {
    flex: 1,
  },
  accountLabel: {
    marginBottom: 4,
    color: "#718092",
    fontSize: 11,
  },
  accountEmail: {
    color: "#24394a",
    fontSize: 13,
    fontWeight: "600",
  },
  signOutButton: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 18,
    borderWidth: 1,
    borderColor: "#f0d7d7",
    borderRadius: 9,
    backgroundColor: "#fff",
  },
  signOutText: {
    color: "#b13d3d",
    fontSize: 13,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.6,
  },
  error: {
    marginTop: 14,
    color: "#b13d3d",
    fontSize: 12,
  },
});

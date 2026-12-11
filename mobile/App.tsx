import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { isSupabaseConfigured, supabase } from "./src/lib/supabase";

const modules = [
  "HR & Payroll",
  "Sales & CRM",
  "Accounts",
  "Inventory",
  "Manufacturing",
  "Logistics",
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setErrorMessage("Unable to restore your saved session.");
      setSession(data.session);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSignIn() {
    setErrorMessage("");
    if (!email.trim() || !password) {
      setErrorMessage("Enter your work email and password.");
      return;
    }
    if (!supabase) {
      setErrorMessage("Connect the mobile app to Supabase before signing in.");
      return;
    }

    setPending(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMessage("Unable to sign in with those credentials.");
      }
    } catch {
      setErrorMessage("Sign-in failed because the server could not be reached.");
    } finally {
      setPending(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setErrorMessage("Unable to sign out. Please try again.");
  }

  if (!ready) {
    return (
      <SafeAreaView style={styles.loading}>
        <ActivityIndicator color="#167c79" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {session ? (
          <ScrollView contentContainerStyle={styles.dashboard}>
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <View style={styles.brandMark}>
                  <Text style={styles.brandLetter}>S</Text>
                </View>
                <Text style={styles.brandName}>SmartERP</Text>
              </View>
              <Pressable onPress={handleSignOut} accessibilityRole="button">
                <Text style={styles.signOut}>Sign out</Text>
              </Pressable>
            </View>
            <Text style={styles.eyebrow}>YOUR WORKSPACE</Text>
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>{session.user.email}</Text>
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>BUSINESS, IN SYNC</Text>
              <Text style={styles.heroTitle}>
                Everything you need to move work forward.
              </Text>
              <Text style={styles.heroCopy}>
                Your SmartERP mobile workspace is connected.
              </Text>
            </View>
            <Text style={styles.sectionTitle}>Business modules</Text>
            <View style={styles.moduleGrid}>
              {modules.map((module, index) => (
                <View style={styles.moduleCard} key={module}>
                  <Text style={styles.moduleNumber}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                  <Text style={styles.moduleName}>{module}</Text>
                </View>
              ))}
            </View>
            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {errorMessage}
              </Text>
            ) : null}
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={styles.loginPage}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.brandRow}>
              <View style={styles.brandMark}>
                <Text style={styles.brandLetter}>S</Text>
              </View>
              <Text style={styles.brandName}>SmartERP</Text>
            </View>
            <View style={styles.loginContent}>
              <Text style={styles.eyebrow}>WELCOME BACK</Text>
              <Text style={styles.title}>Sign in to your account</Text>
              <Text style={styles.subtitle}>
                Use your work email and password to continue.
              </Text>

              <Text style={styles.label}>Work email</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder="you@company.com"
                placeholderTextColor="#9aa7b0"
                style={styles.input}
                value={email}
              />
              <Text style={styles.label}>Password</Text>
              <TextInput
                autoCapitalize="none"
                onChangeText={setPassword}
                placeholder="Enter your password"
                placeholderTextColor="#9aa7b0"
                secureTextEntry
                style={styles.input}
                value={password}
              />
              {errorMessage ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {errorMessage}
                </Text>
              ) : null}
              {!isSupabaseConfigured ? (
                <View style={styles.setupNotice}>
                  <Text style={styles.setupNoticeText}>
                    Copy mobile/.env.example to mobile/.env.local, add your
                    Supabase credentials, and restart Expo.
                  </Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={pending || !isSupabaseConfigured}
                onPress={handleSignIn}
                style={({ pressed }) => [
                  styles.button,
                  (pressed || pending) && styles.buttonPressed,
                  !isSupabaseConfigured && styles.buttonDisabled,
                ]}
              >
                {pending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Sign in</Text>
                )}
              </Pressable>
            </View>
            <Text style={styles.footer}>Secure access for your organization</Text>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f6f8fa",
  },
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f6f8fa",
  },
  loginPage: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: 26,
    paddingTop: 24,
    paddingBottom: 28,
    backgroundColor: "#fff",
  },
  loginContent: {
    width: "100%",
    maxWidth: 450,
    alignSelf: "center",
    paddingVertical: 36,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  brandMark: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#d8f1e8",
  },
  brandLetter: {
    color: "#183143",
    fontSize: 20,
    fontWeight: "800",
  },
  brandName: {
    color: "#182b3c",
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  eyebrow: {
    marginBottom: 10,
    color: "#167c79",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  title: {
    color: "#182b3c",
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.9,
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 30,
    color: "#718092",
    fontSize: 13,
  },
  label: {
    marginBottom: 8,
    color: "#33475a",
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    height: 48,
    marginBottom: 20,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#dfe6ea",
    borderRadius: 7,
    color: "#182b3c",
    fontSize: 14,
  },
  button: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
    borderRadius: 7,
    backgroundColor: "#167c79",
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  error: {
    marginBottom: 14,
    color: "#b13d3d",
    fontSize: 12,
    lineHeight: 18,
  },
  setupNotice: {
    marginBottom: 15,
    padding: 12,
    borderWidth: 1,
    borderColor: "#f1dfb8",
    borderRadius: 7,
    backgroundColor: "#fff9ec",
  },
  setupNoticeText: {
    color: "#765b24",
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    alignSelf: "center",
    color: "#99a5af",
    fontSize: 11,
  },
  dashboard: {
    flexGrow: 1,
    padding: 22,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 36,
  },
  signOut: {
    color: "#167c79",
    fontSize: 12,
    fontWeight: "600",
  },
  hero: {
    marginTop: 3,
    marginBottom: 29,
    padding: 22,
    borderRadius: 11,
    backgroundColor: "#1d5960",
  },
  heroKicker: {
    color: "#a6d9cd",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.3,
  },
  heroTitle: {
    marginTop: 10,
    color: "#fff",
    fontSize: 21,
    fontWeight: "700",
    lineHeight: 28,
  },
  heroCopy: {
    marginTop: 10,
    color: "#d4e5e3",
    fontSize: 11,
    lineHeight: 17,
  },
  sectionTitle: {
    marginBottom: 13,
    color: "#182b3c",
    fontSize: 16,
    fontWeight: "700",
  },
  moduleGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 11,
  },
  moduleCard: {
    width: "48%",
    minHeight: 104,
    justifyContent: "space-between",
    padding: 13,
    borderWidth: 1,
    borderColor: "#e9edef",
    borderRadius: 8,
    backgroundColor: "#fff",
  },
  moduleNumber: {
    color: "#167c79",
    fontSize: 10,
    fontWeight: "700",
  },
  moduleName: {
    color: "#182b3c",
    fontSize: 12,
    fontWeight: "600",
  },
});

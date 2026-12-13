import { useState } from "react";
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
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { loginIdentityToEmail } from "../lib/login-identity";
import { useAuth } from "../lib/auth-context";

export default function LoginScreen() {
  const { sessionError } = useAuth();
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSignIn() {
    setErrorMessage("");
    if (!identity.trim() || !password) {
      setErrorMessage("Enter your work email or username and password.");
      return;
    }
    if (!supabase) {
      setErrorMessage("Authentication is not configured. Contact your administrator.");
      return;
    }

    setPending(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginIdentityToEmail(identity),
        password,
      });
      if (error) setErrorMessage("Unable to sign in with those credentials.");
    } catch {
      setErrorMessage("Sign-in failed because the server could not be reached.");
    } finally {
      setPending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandLetter}>S</Text>
            </View>
            <Text style={styles.brandName}>SmartERP</Text>
          </View>

          <View style={styles.loginCard}>
            <Text style={styles.eyebrow}>EMPLOYEE WORKSPACE</Text>
            <Text style={styles.title}>Sign in to your account</Text>
            <Text style={styles.subtitle}>
              Use the same work email or username and password as SmartERP web.
            </Text>

            <Text style={styles.label}>Work email or username</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="username"
              autoCorrect={false}
              onChangeText={setIdentity}
              placeholder="you@company.com"
              placeholderTextColor="#94a3b2"
              style={styles.input}
              value={identity}
              returnKeyType="next"
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="current-password"
              onChangeText={setPassword}
              onSubmitEditing={handleSignIn}
              placeholder="Enter your password"
              placeholderTextColor="#94a3b2"
              secureTextEntry
              style={styles.input}
              value={password}
              returnKeyType="done"
            />

            {!isSupabaseConfigured ? (
              <Text style={styles.error}>
                Supabase is not configured. Add the mobile environment variables before signing in.
              </Text>
            ) : null}
            {sessionError ? <Text style={styles.error}>{sessionError}</Text> : null}
            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {errorMessage}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={pending || !isSupabaseConfigured}
              onPress={handleSignIn}
              style={({ pressed }) => [
                styles.button,
                (pressed || pending) && styles.buttonPressed,
                (!isSupabaseConfigured || pending) && styles.buttonDisabled,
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
  page: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 28,
    backgroundColor: "#f6f8fa",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  brandMark: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: "#d8f1e8",
  },
  brandLetter: {
    color: "#183143",
    fontSize: 21,
    fontWeight: "800",
  },
  brandName: {
    color: "#182b3c",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  loginCard: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    padding: 22,
    borderWidth: 1,
    borderColor: "#e7ecef",
    borderRadius: 16,
    backgroundColor: "#fff",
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
    fontSize: 27,
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 9,
    marginBottom: 28,
    color: "#718092",
    fontSize: 13,
    lineHeight: 20,
  },
  label: {
    marginBottom: 8,
    color: "#33475a",
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    height: 48,
    marginBottom: 19,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#dfe6ea",
    borderRadius: 8,
    color: "#182b3c",
    fontSize: 14,
  },
  button: {
    height: 49,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
    borderRadius: 8,
    backgroundColor: "#167c79",
  },
  buttonPressed: {
    opacity: 0.82,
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
    marginBottom: 13,
    color: "#b13d3d",
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    alignSelf: "center",
    color: "#99a5af",
    fontSize: 11,
  },
});

import { useState } from "react";
import { Link, router } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { signInWithPhone } from "../lib/auth";
import { colors, fonts } from "../lib/theme";

export default function LoginScreen() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    const result = await signInWithPhone(phone, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    router.replace("/(app)/dashboard");
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.eyebrow}>CONNEXION PAR NUMÉRO DE TÉLÉPHONE</Text>
      <Text style={styles.title}>Accéder à la plateforme</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Numéro de téléphone</Text>
      <TextInput
        style={styles.input}
        placeholder="07 00 00 00 00"
        placeholderTextColor={colors.textMuted}
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={setPhone}
      />

      <Text style={styles.label}>Mot de passe</Text>
      <TextInput
        style={styles.input}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
      />

      <Pressable style={styles.button} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>Se connecter</Text>}
      </Pressable>

      <Link href="/activer" style={styles.link}>
        Première connexion ? Activer mon compte
      </Link>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: 24 },
  eyebrow: { color: colors.green700, fontSize: 12, fontFamily: fonts.bold, letterSpacing: 1, marginBottom: 8 },
  title: { color: colors.textPrimary, fontSize: 24, fontFamily: fonts.bold, marginBottom: 24 },
  label: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: fonts.regular,
  },
  button: {
    backgroundColor: colors.green800,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 24,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  buttonText: { color: colors.white, fontFamily: fonts.bold, fontSize: 16 },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    fontSize: 13,
    fontFamily: fonts.regular,
  },
  link: { color: colors.green800, textAlign: "center", marginTop: 20, fontSize: 14, fontFamily: fonts.medium },
});

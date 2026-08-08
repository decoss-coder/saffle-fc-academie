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
import { activateAccount } from "../lib/auth";
import { colors, fonts } from "../lib/theme";

export default function ActivateScreen() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    const result = await activateAccount(phone, password, passwordConfirm);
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
      <Text style={styles.eyebrow}>PREMIÈRE CONNEXION</Text>
      <Text style={styles.title}>Activer mon compte</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {success ? <Text style={styles.success}>{success}</Text> : null}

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
        placeholder="8 caractères minimum"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      <Text style={styles.label}>Confirmer le mot de passe</Text>
      <TextInput
        style={styles.input}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={passwordConfirm}
        onChangeText={setPasswordConfirm}
      />

      <Pressable style={styles.button} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <Text style={styles.buttonText}>Créer mon accès</Text>
        )}
      </Pressable>

      <Link href="/login" style={styles.link}>
        Déjà activé ? Se connecter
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
  success: {
    color: colors.success,
    backgroundColor: colors.successBg,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    fontSize: 13,
    fontFamily: fonts.regular,
  },
  link: { color: colors.green800, textAlign: "center", marginTop: 20, fontSize: 14, fontFamily: fonts.medium },
});

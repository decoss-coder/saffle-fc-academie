import { Redirect } from "expo-router";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { useSession } from "../lib/session";
import { colors, fonts } from "../lib/theme";

export default function Index() {
  const { loading, session } = useSession();

  if (loading) {
    return (
      <View style={styles.container}>
        <Image source={require("../assets/logo.jpg")} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>SAFFLE FF Académie CI</Text>
        <ActivityIndicator color={colors.green800} style={styles.spinner} />
      </View>
    );
  }

  return <Redirect href={session ? "/(app)/dashboard" : "/login"} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  logo: { width: 96, height: 96, marginBottom: 16, borderRadius: 48 },
  title: { color: colors.textPrimary, fontSize: 18, fontFamily: fonts.bold, marginBottom: 24 },
  spinner: { marginTop: 8 },
});

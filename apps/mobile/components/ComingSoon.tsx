import { StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "./ScreenHeader";
import { BOTTOM_NAV_HEIGHT } from "./BottomNav";
import { colors, fonts } from "../lib/theme";

export function ComingSoon({ title }: { title: string }) {
  return (
    <View style={styles.container}>
      <ScreenHeader title={title} showBack />
      <Text style={styles.body}>Cet écran arrive bientôt sur mobile.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingBottom: BOTTOM_NAV_HEIGHT },
  body: { color: colors.textSecondary, fontSize: 15, fontFamily: fonts.regular, paddingHorizontal: 20 },
});

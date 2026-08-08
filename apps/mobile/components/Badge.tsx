import { StyleSheet, Text, View } from "react-native";
import { badgeColors, fonts, type BadgeVariant } from "../lib/theme";

export function Badge({ label, variant }: { label: string; variant: BadgeVariant }) {
  const { bg, text } = badgeColors(variant);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  text: { fontSize: 11, fontFamily: fonts.bold },
});

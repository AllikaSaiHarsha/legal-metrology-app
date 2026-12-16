import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";

export const c = {
  forest: "#103E31",
  ink: "#123E30",
  action: "#125940",
  gold: "#FFCF52",
  mint: "#DFF1E6",
  paper: "#F5F7F3",
  white: "#FFFFFF",
  line: "#DFE6DE",
  soft: "#EDF2EC",
  muted: "#52695E",
  green: "#18794E",
  red: "#A42E35",
  rust: "#804700",
  dim: "#658174",
  black: "#071D18",
};
export const font = {
  body: "Inter_400Regular",
  bold: "Inter_600SemiBold",
  display: "BarlowSemiCondensed_600SemiBold",
};
export type IconName = React.ComponentProps<typeof Feather>["name"];
export type Feel = "selection" | "impact" | "success" | "error" | "warning" | "none";
export type Preferences = { haptics: boolean; sounds: boolean; saveToGallery: boolean };
export function feedback(enabled: boolean, kind: Feel = "selection") {
  if (!enabled || kind === "none" || Platform.OS === "web") return;
  try {
    const task =
      kind === "selection"
        ? Haptics.selectionAsync()
        : kind === "impact"
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
          : Haptics.notificationAsync(
              kind === "success"
                ? Haptics.NotificationFeedbackType.Success
                : kind === "warning"
                  ? Haptics.NotificationFeedbackType.Warning
                  : Haptics.NotificationFeedbackType.Error,
            );
    void task.catch(() => undefined);
  } catch {
    /* Optional device feedback must never block an action. */
  }
}
const Interaction = createContext({ haptics: true, reduced: false });
export function InteractionProvider({ haptics, children }: { haptics: boolean; children: React.ReactNode }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    const request = AccessibilityInfo.isReduceMotionEnabled?.();
    if (request)
      void request
        .then((v) => {
          if (mounted) setReduced(v);
        })
        .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);
  return <Interaction.Provider value={{ haptics, reduced }}>{children}</Interaction.Provider>;
}
export function useFeedback() {
  const { haptics } = useContext(Interaction);
  return (feel: Feel) => feedback(haptics, feel);
}
export function Reveal({ children }: { children: React.ReactNode }) {
  const { reduced } = useContext(Interaction);
  const ref = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) {
      ref.setValue(1);
      return;
    }
    ref.setValue(0);
    const anim = Animated.timing(ref, { toValue: 1, duration: 175, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduced, ref]);
  return (
    <Animated.View
      style={{
        gap: 18,
        opacity: ref.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        transform: [{ translateY: ref.interpolate({ inputRange: [0, 1], outputRange: [7, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
export function Tap({
  label,
  children,
  onPress,
  style,
  disabled = false,
  selected,
  feel = "selection",
  role = "button",
  hint,
  testID,
}: {
  label: string;
  children: React.ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  selected?: boolean;
  feel?: Feel;
  role?: "button" | "tab" | "link";
  hint?: string;
  testID?: string;
}) {
  const { haptics, reduced } = useContext(Interaction);
  const scale = useRef(new Animated.Value(1)).current;
  function spring(toValue: number) {
    if (!reduced)
      Animated.spring(scale, {
        toValue,
        damping: 20,
        stiffness: 380,
        mass: 0.55,
        useNativeDriver: true,
      }).start();
  }
  return (
    <Animated.View style={[style, { opacity: disabled ? 0.46 : 1, transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole={role}
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled, selected }}
        testID={testID}
        disabled={disabled}
        onPressIn={() => spring(0.966)}
        onPressOut={() => spring(1)}
        onPress={() => {
          feedback(haptics, feel);
          onPress();
        }}
        style={({ pressed }) => ({
          flexGrow: 1,
          minHeight: 44,
          alignSelf: "stretch",
          justifyContent: "center",
          opacity: pressed ? 0.61 : 1,
        })}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
export function Icon({ name, size = 20, color = c.ink }: { name: IconName; size?: number; color?: string }) {
  return <Feather accessible={false} importantForAccessibility="no" name={name} size={size} color={color} />;
}
export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontSize: 32, lineHeight: 38, letterSpacing: -1.1, fontFamily: font.bold, color: c.ink },
  heading: { fontSize: 20, lineHeight: 26, fontFamily: font.bold, letterSpacing: -0.5, color: c.ink },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.body, color: c.ink },
  strong: { fontSize: 15, lineHeight: 21, fontFamily: font.bold, color: c.ink, letterSpacing: -0.18 },
  caption: { fontSize: 13, lineHeight: 19, fontFamily: font.body, color: c.muted },
  small: { fontSize: 12, lineHeight: 17, fontFamily: font.bold, color: c.muted },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.3,
    lineHeight: 16,
    fontFamily: font.bold,
    color: c.muted,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: c.white,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  pad: { padding: 16, gap: 12 },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: c.line },
  field: {
    color: c.ink,
    fontSize: 16,
    fontFamily: font.body,
    paddingHorizontal: 14,
    minHeight: 50,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1.4,
    backgroundColor: c.white,
  },
  link: { color: c.action, fontSize: 14, fontFamily: font.bold },
  error: {
    backgroundColor: "#FCE8E8",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  num: { fontVariant: ["tabular-nums"], fontFamily: font.bold, color: c.ink },
});
export function Disc({
  icon,
  size = 40,
  bg = c.mint,
  color = c.action,
}: {
  icon: IconName;
  size?: number;
  bg?: string;
  color?: string;
}) {
  return (
    <View
      style={[
        s.center,
        {
          width: size,
          height: size,
          borderRadius: size * 0.34,
          borderCurve: "continuous",
          backgroundColor: bg,
        },
      ]}
    >
      <Icon name={icon} color={color} size={size * 0.5} />
    </View>
  );
}
export function Card({
  children,
  style,
  plain,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  plain?: boolean;
}) {
  return <View style={[s.card, !plain && s.pad, style]}>{children}</View>;
}
export function Action({
  label,
  icon,
  onPress,
  tone = "primary",
  disabled,
  loading,
  style,
  feel,
  selected,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  tone?: "primary" | "gold" | "soft" | "glass" | "danger" | "white";
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  feel?: Feel;
  selected?: boolean;
}) {
  const bg = {
    gold: c.gold,
    primary: c.action,
    soft: c.soft,
    white: c.white,
    glass: "#FFFFFF22",
    danger: "#FCEBEB",
  }[tone];
  const fg = tone === "primary" || tone === "glass" ? c.white : tone === "danger" ? c.red : c.ink;
  return (
    <Tap
      label={label}
      selected={selected}
      disabled={loading || disabled}
      feel={feel}
      onPress={onPress}
      style={[{ backgroundColor: bg, borderRadius: 16, borderCurve: "continuous", minHeight: 49 }, style]}
    >
      <View style={[s.row, s.center, { paddingHorizontal: 11, paddingVertical: 10, gap: 8 }]}>
        {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} size={19} /> : null}
        <Text style={[s.strong, { color: fg, textAlign: "center", flexShrink: 1 }]}>{label}</Text>
      </View>
    </Tap>
  );
}
export function Round({
  label,
  icon,
  onPress,
  dark = false,
  disabled = false,
  ghost = false,
  color,
  selected,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  dark?: boolean;
  disabled?: boolean;
  ghost?: boolean;
  color?: string;
  selected?: boolean;
}) {
  return (
    <Tap
      label={label}
      disabled={disabled}
      selected={selected}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: ghost ? "transparent" : dark ? "#FFFFFF24" : selected ? c.mint : c.white,
      }}
    >
      <View style={s.center}>
        <Icon name={icon} color={color || (dark ? c.white : c.ink)} />
      </View>
    </Tap>
  );
}
export function Title({ text, detail }: { text: string; detail?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={s.title}>
        {text}
      </Text>
      {detail ? <Text style={s.caption}>{detail}</Text> : null}
    </View>
  );
}
export function Section({ text, link, onPress }: { text: string; link?: string; onPress?: () => void }) {
  return (
    <View style={[s.between, { minHeight: 30, marginBottom: link ? -3 : 5 }]}>
      <Text accessibilityRole="header" style={[s.heading, { flexShrink: 1 }]}>
        {text}
      </Text>
      {link && onPress && (
        <Tap label={link} onPress={onPress}>
          <Text style={s.link}>{link}</Text>
        </Tap>
      )}
    </View>
  );
}
export function Pill({
  text,
  tone = "plain",
}: {
  text: string;
  tone?: "success" | "pending" | "error" | "plain";
}) {
  const color = { success: c.green, pending: c.rust, error: c.red, plain: c.muted }[tone];
  const bg = { success: c.mint, pending: "#FFF0CA", error: "#FCE6E4", plain: c.soft }[tone];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 9,
        paddingVertical: 5,
        backgroundColor: bg,
        borderRadius: 12,
      }}
    >
      <Text style={[s.small, { color }]}>{text}</Text>
    </View>
  );
}
export function Input({ style, ...props }: TextInputProps) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      placeholderTextColor="#71847C"
      selectionColor={c.action}
      {...props}
      onFocus={(e) => {
        setFocus(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocus(false);
        props.onBlur?.(e);
      }}
      style={[s.field, { borderColor: focus ? c.action : c.line }, style]}
    />
  );
}
export function Segment<T extends string>({
  items,
  value,
  onChange,
}: {
  items: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "stretch",
        borderRadius: 16,
        backgroundColor: "#E6ECE5",
        padding: 4,
        gap: 2,
      }}
    >
      {items.map(([v, label]) => (
        <Tap
          role="tab"
          key={v}
          label={label}
          selected={value === v}
          onPress={() => onChange(v)}
          style={[
            s.grow,
            {
              backgroundColor: value === v ? c.white : "transparent",
              borderRadius: 12,
              elevation: value === v ? 1 : 0,
            },
          ]}
        >
          <Text
            style={[
              s.small,
              {
                fontSize: width >= 370 && fontScale <= 1.15 ? 14 : 12,
                textAlign: "center",
                paddingHorizontal: 2,
                paddingVertical: 5,
                color: value === v ? c.action : c.muted,
              },
            ]}
          >
            {label}
          </Text>
        </Tap>
      ))}
    </View>
  );
}
export function Item({
  title,
  detail,
  icon,
  onPress,
  end,
  tone = "default",
  last,
  leading,
  label,
}: {
  title: string;
  detail?: string;
  icon?: IconName;
  onPress: () => void;
  end?: React.ReactNode;
  leading?: React.ReactNode;
  last?: boolean;
  label?: string;
  tone?: "default" | "red";
}) {
  return (
    <Tap label={label || [title, detail].filter(Boolean).join(", ")} onPress={onPress}>
      <View style={[s.row, { paddingHorizontal: 15, paddingVertical: 14, minHeight: 64 }]}>
        {leading ||
          (icon && (
            <Disc
              size={36}
              icon={icon}
              bg={tone === "red" ? "#FFECE9" : c.soft}
              color={tone === "red" ? c.red : c.action}
            />
          ))}
        <View style={[s.grow, { gap: 3 }]}>
          <Text style={[s.strong, tone === "red" && { color: c.red }]}>{title}</Text>
          {detail ? <Text style={s.caption}>{detail}</Text> : null}
        </View>
        {end}
        <Icon name="chevron-right" color={c.dim} size={17} />
      </View>
      {!last && <View style={[s.line, { marginLeft: leading || icon ? 63 : 16 }]} />}
    </Tap>
  );
}
export function Empty({
  icon,
  title,
  detail,
  children,
}: {
  icon: IconName;
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <Card style={{ alignItems: "center", paddingVertical: 28 }}>
      <Disc icon={icon} size={52} />
      <Text style={[s.strong, { fontSize: 17, textAlign: "center" }]}>{title}</Text>
      <Text style={[s.caption, { textAlign: "center", maxWidth: 290 }]}>{detail}</Text>
      {children}
    </Card>
  );
}
export function Notice({ text, close }: { text: string; close?: () => void }) {
  return (
    <View style={s.error}>
      <Icon name="alert-circle" color={c.red} />
      <Text accessibilityRole="alert" style={[s.caption, s.grow, { color: c.red }]}>
        {text}
      </Text>
      {close && <Round icon="x" label="Dismiss message" ghost onPress={close} />}
    </View>
  );
}
export function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const { reduced } = useContext(Interaction);
  return (
    <Modal
      visible
      transparent
      animationType={reduced ? "none" : "slide"}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#071D1870" }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          style={{
            maxHeight: "92%",
            backgroundColor: c.paper,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          }}
        >
          <View
            style={{
              width: 38,
              height: 5,
              borderRadius: 3,
              backgroundColor: "#C8D4CC",
              alignSelf: "center",
              marginTop: 10,
            }}
          />
          <View style={[s.between, { paddingHorizontal: 20, paddingVertical: 10 }]}>
            <Text accessibilityRole="header" style={[s.heading, s.grow]}>
              {title}
            </Text>
            <Round icon="x" label="Close" onPress={onClose} />
          </View>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 18, gap: 15, paddingBottom: 28 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function dateLabel(iso: string, includeTime = true) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Date unavailable";
  return (
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) +
    (includeTime ? " · " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "")
  );
}
export function showError(err: unknown) {
  if (!(err instanceof Error)) return "Something went wrong. Try again.";
  if (/fetch failed|network request failed|failed to fetch|ConnectException/i.test(err.message))
    return "Cannot reach the server. Check your connection and try again.";
  return err.message;
}

import React from "react";
import { Image, View, Text, StyleSheet, useWindowDimensions, Keyboard, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Tap, Icon, c, font, s, type IconName } from "./Kit";
import { Officer } from "../../services/rounds-api";

const destinations = [
  ["Dashboard", "home", "Home"],
  ["Visits", "map-pin", "Visits"],
  ["Scan", "camera", "Scan"],
  ["History", "clock", "History"],
  ["Profile", "user", "Profile"],
] as const;
export type Screen = (typeof destinations)[number][0] | "Settings";
export function Avatar({ user, size = 42 }: { user: Officer; size?: number }) {
  const words = (user.name?.trim() || user.email?.split("@")[0] || "Inspector").split(/\s+/);
  const initials = (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
  return (
    <View
      style={[
        s.center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.mint,
          borderWidth: 1,
          borderColor: "#C1E2D1",
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: font.bold, fontSize: size * 0.37, letterSpacing: -0.6, color: c.action }}
      >
        {initials}
      </Text>
    </View>
  );
}
// Rasterized from the web header's Lucide ScanLine at 6x. See assets/LICENSE-lucide.txt.
export function Mark({ size = 64, tile = true }: { size?: number; tile?: boolean }) {
  const side = tile ? size * 0.7 : size;
  return (
    <View
      style={[s.center, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: c.forest }]}
    >
      <Image
        source={require("../../assets/rounds-scan-line.png")}
        accessible={false}
        resizeMode="contain"
        style={{ width: side, height: side }}
      />
    </View>
  );
}
export function Header({
  user,
  online,
  pending,
  onStatus,
  onAvatar,
  onBack,
  backTitle,
  screen,
}: {
  user: Officer;
  online: boolean;
  pending: number;
  onStatus: () => void;
  onAvatar: () => void;
  onBack?: () => void;
  backTitle?: string;
  screen: Screen;
}) {
  const narrow = useWindowDimensions().width < 360;
  const state = !online ? "Offline" : pending ? pending + " pending" : "Online";
  return (
    <View style={[s.between, { paddingHorizontal: narrow ? 14 : 20, paddingVertical: 7, minHeight: 60 }]}>
      {onBack ? (
        <Tap onPress={onBack} label={"Back to " + backTitle} style={s.grow}>
          <View style={[s.row, { gap: 4 }]}>
            <Icon name="chevron-left" size={25} color={c.white} />
            <Text numberOfLines={1} style={[s.strong, { color: c.white, flexShrink: 1 }]}>
              {backTitle}
            </Text>
          </View>
        </Tap>
      ) : (
        <View style={[s.row, s.grow, { gap: 8 }]}>
          <Mark size={narrow ? 24 : 26} tile={false} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.18}
            style={{
              color: c.white,
              fontFamily: font.display,
              fontSize: narrow ? 22 : 26,
              flexShrink: 1,
              letterSpacing: -0.5,
            }}
          >
            LegalMetrics
          </Text>
        </View>
      )}
      <Tap label={state + ", synchronization"} onPress={onStatus}>
        <View
          style={[
            s.row,
            {
              backgroundColor: !online || pending ? "#FFF0C9" : c.mint,
              borderRadius: 22,
              paddingHorizontal: 10,
              paddingVertical: 6,
              gap: 6,
            },
          ]}
        >
          <View
            style={{
              borderRadius: 5,
              width: 7,
              height: 7,
              backgroundColor: !online || pending ? "#A25900" : c.green,
            }}
          />
          <Text
            maxFontSizeMultiplier={1.25}
            style={[s.small, { color: !online || pending ? c.rust : c.action }]}
          >
            {state}
          </Text>
        </View>
      </Tap>
      {screen === "Dashboard" && !onBack && (
        <Tap label="My profile" onPress={onAvatar} style={{ width: 44 }}>
          <View style={s.center}>
            <Avatar user={user} size={38} />
          </View>
        </Tap>
      )}
    </View>
  );
}
export function Dock({
  screen,
  onSelect,
  pending,
}: {
  screen: Screen;
  onSelect: (v: Screen) => void;
  pending: number;
}) {
  const [keyboard, setKeyboard] = React.useState(false);
  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const compact = useWindowDimensions().width < 360;
  if (keyboard && Platform.OS !== "web") return null;
  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={nav.bar}>
      <View style={[nav.inset, { paddingHorizontal: compact ? 5 : 12 }]}>
        {destinations.map(([target, icon, caption]) => {
          const active = (screen === "Settings" ? "Profile" : screen) === target;
          const scan = target === "Scan";
          const color = active ? c.action : "#63766F";
          return (
            <Tap
              key={target}
              role="tab"
              label={target}
              selected={active}
              style={s.grow}
              onPress={() => onSelect(target)}
            >
              <View style={[s.center, { gap: 3, minHeight: 58 }]}>
                {scan ? (
                  <View style={[s.center, nav.scan, { backgroundColor: active ? c.forest : c.gold }]}>
                    <Icon name="camera" color={active ? c.gold : c.ink} size={25} />
                  </View>
                ) : (
                  <View style={[s.center, nav.tabIcon]}>
                    {/* Mount a painted pill so Android never reuses a transparent, square background. */}
                    {active && (
                      <View
                        testID="active-tab-pill"
                        collapsable={false}
                        pointerEvents="none"
                        style={nav.pill}
                      />
                    )}
                    <View pointerEvents="none" style={nav.foreground}>
                      <Icon name={icon as IconName} color={color} size={21} />
                      {target === "History" && pending > 0 && <View style={nav.dot} />}
                    </View>
                  </View>
                )}
                <Text
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    fontSize: compact ? 10.5 : 11.5,
                    fontFamily: active || scan ? font.bold : font.body,
                    color: active || scan ? c.action : color,
                  }}
                >
                  {caption}
                </Text>
              </View>
            </Tap>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
const nav = StyleSheet.create({
  bar: {
    backgroundColor: c.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
    shadowColor: c.forest,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.045,
    shadowRadius: 12,
    elevation: 6,
  },
  inset: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    flexDirection: "row",
    paddingBottom: 4,
    paddingTop: 5,
    alignItems: "center",
  },
  tabIcon: { width: 48, height: 28 },
  foreground: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", zIndex: 1 },
  pill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: c.mint,
    borderRadius: 14,
    overflow: "hidden",
  },
  scan: {
    marginTop: -18,
    height: 46,
    width: 56,
    borderRadius: 21,
    borderCurve: "continuous",
    shadowColor: "#6F5616",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  dot: {
    position: "absolute",
    top: 1,
    right: 6,
    borderRadius: 6,
    backgroundColor: "#DF861A",
    width: 9,
    height: 9,
    borderWidth: 1.5,
    borderColor: c.white,
  },
});

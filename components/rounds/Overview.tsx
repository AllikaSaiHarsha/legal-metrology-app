import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Updates from "expo-updates";
import { Dashboard, Officer, Summary, demoEnabled } from "../../services/rounds-api";
import { previewOwner } from "../../services/local-preview";
import { Draft } from "../../services/rounds-outbox";
import {
  Action,
  Card,
  Disc,
  Empty,
  Icon,
  Input,
  Item,
  Notice,
  Pill,
  Preferences,
  Round,
  Section,
  Tap,
  Title,
  c,
  dateLabel,
  font,
  s,
  type IconName,
} from "./Kit";
import { Avatar, Mark } from "./Navigation";

function UpdateBadge() {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return null;
  return (
    <View style={{ alignSelf: "center" }}>
      <Pill tone="success" text={`OTA active · ${Updates.updateId.slice(-6).toUpperCase()}`} />
    </View>
  );
}

export function Login({
  initialWorkspace,
  email,
  password,
  setEmail,
  setPassword,
  signIn,
  error,
  busy,
}: {
  initialWorkspace: string;
  email: string;
  password: string;
  setEmail: (v: string) => void;
  setPassword: (v: string) => void;
  signIn: (demo?: boolean, workspace?: string) => void;
  error: string;
  busy: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const canSignIn = !!(email.trim() && password && (!previewOwner || workspace.trim()));
  const submit = () => {
    if (canSignIn && !busy) signIn(false, previewOwner ? workspace : undefined);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            gap: 24,
            paddingHorizontal: 23,
            paddingVertical: 30,
            maxWidth: 520,
            width: "100%",
            alignSelf: "center",
          }}
        >
          <View style={{ gap: 18 }}>
            <Mark size={64} />
            <View style={{ gap: 6 }}>
              <Text
                accessibilityRole="header"
                style={{ fontSize: 44, fontFamily: font.display, color: c.ink, letterSpacing: -1 }}
              >
                LegalMetrics
              </Text>
              <Text style={s.body}>
                {previewOwner
                  ? "Sign in to your workspace or use the offline preview."
                  : "Sign in to your inspection workspace."}
              </Text>
            </View>
          </View>
          <Card style={{ padding: 20, gap: 16 }}>
            {previewOwner && (
              <View style={{ gap: 7 }}>
                <Text style={s.strong}>Workspace address</Text>
                <Input
                  accessibilityLabel="Workspace address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!busy}
                  placeholder="HTTPS domain or public IPv4"
                  value={workspace}
                  onChangeText={(value) => {
                    setWorkspace(value);
                    if (password) setPassword("");
                  }}
                />
                <Text style={s.caption}>Use the same HTTPS address as your web dashboard. Check it before entering your password.</Text>
              </View>
            )}
            <View style={{ gap: 7 }}>
              <Text style={s.strong}>Officer email</Text>
              <Input
                accessibilityLabel="Officer email"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                autoCorrect={false}
                placeholder="Your work email"
                value={email}
                onChangeText={setEmail}
              />
            </View>
            <View style={{ gap: 7 }}>
              <Text style={s.strong}>Password</Text>
              <View style={[s.row, { gap: 0 }]}>
                <Input
                  accessibilityLabel="Password"
                  value={password}
                  secureTextEntry={!visible}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  onChangeText={setPassword}
                  onSubmitEditing={submit}
                  style={{ flex: 1, paddingRight: 48 }}
                />
                <View style={{ position: "absolute", right: 4 }}>
                  <Round
                    label={visible ? "Hide password" : "Show password"}
                    icon={visible ? "eye-off" : "eye"}
                    ghost
                    onPress={() => setVisible(!visible)}
                  />
                </View>
              </View>
            </View>
            {!!error && <Notice text={error} />}
            <Action
              label="Sign in"
              onPress={submit}
              disabled={!canSignIn}
              loading={busy}
              icon="arrow-right"
            />
          </Card>
          {(previewOwner || demoEnabled) && (
            <Action
              label={previewOwner ? "Open offline preview" : "Open sample workspace"}
              onPress={() => signIn(true)}
              disabled={busy}
              tone="soft"
            />
          )}
          <View style={[s.row, s.center, { gap: 7 }]}>
            <Icon name="lock" size={14} color={c.muted} />
            <Text style={[s.caption, { flexShrink: 1 }]}>Your drafts stay encrypted on this device.</Text>
          </View>
          <UpdateBadge />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function inspectionStatus(
  status?: string,
  analysis?: string,
): { text: string; tone: "error" | "pending" | "success" | "plain" } {
  if (analysis === "failed") return { text: "Check photo", tone: "error" };
  if (analysis === "running" || analysis === "queued") return { text: "Analyzing", tone: "plain" };
  if (analysis === "waiting_upload") return { text: "Uploading", tone: "plain" };
  if (status === "completed") return { text: "Reviewed", tone: "success" };
  if (status === "in-progress" || analysis === "complete") return { text: "To review", tone: "pending" };
  return { text: "Received", tone: "plain" };
}
export function InspectionItem({
  row,
  onPress,
  last,
}: {
  row: Summary;
  onPress: () => void;
  last?: boolean;
}) {
  const status = inspectionStatus(row.status, row.analysisState);
  const name = row.product.name || "Package inspection";
  const reviewed = row.status === "completed";
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 360 || fontScale > 1.2;
  const score = typeof row.complianceScore === "number" && reviewed ? row.complianceScore + "%" : undefined;
  const detail = [dateLabel(row.date, !narrow), row.location || row.inspector].filter(Boolean).join(" · ");
  return (
    <Item
      title={name}
      label={[name, status.text, score, detail].filter(Boolean).join(", ")}
      detail={narrow ? [detail, status.text, score].filter(Boolean).join(" · ") : detail}
      icon={reviewed ? "check-circle" : status.tone === "error" ? "alert-circle" : "package"}
      last={last}
      end={
        narrow ? undefined : (
          <View style={{ alignItems: "center", gap: 3 }}>
            {score && <Text style={[s.num, { fontSize: 14 }]}>{score}</Text>}
            <Pill {...status} />
          </View>
        )
      }
      onPress={onPress}
    />
  );
}

function Parcel() {
  return (
    <View pointerEvents="none" accessible={false} style={{ width: 88, height: 84, alignSelf: "center" }}>
      <View
        style={{
          position: "absolute",
          width: 66,
          height: 66,
          top: 8,
          left: 10,
          borderRadius: 33,
          backgroundColor: "#275E49",
        }}
      />
      <View style={{ position: "absolute", top: 13, left: 15, transform: [{ rotate: "-10deg" }] }}>
        <Icon name="package" color="#E3F7E6" size={57} />
      </View>
      <View
        style={{
          position: "absolute",
          top: 40,
          left: 3,
          width: 82,
          height: 2,
          borderRadius: 3,
          backgroundColor: c.gold,
        }}
      />
      <View
        style={{
          position: "absolute",
          right: 3,
          bottom: 2,
          backgroundColor: c.gold,
          borderRadius: 18,
          padding: 4,
        }}
      >
        <Icon name="check" size={15} />
      </View>
    </View>
  );
}
export function Home({
  user,
  data,
  online,
  waiting,
  openHistory,
  openRecord,
  scan,
  gallery,
  status,
  visits,
  visitCount,
}: {
  user: Officer;
  data?: Dashboard;
  online: boolean;
  waiting: number;
  openHistory: (filter?: string) => void;
  openRecord: (id: string) => void;
  scan: () => void;
  gallery: () => void;
  status: () => void;
  visits: () => void;
  visitCount: number;
}) {
  const { width, fontScale } = useWindowDimensions();
  const tight = width < 355 || fontScale > 1.25;
  const greeting =
    new Date().getHours() < 12
      ? "Good morning"
      : new Date().getHours() < 17
        ? "Good afternoon"
        : "Good evening";
  const first = user.name?.trim().split(/\s+/)[0];
  const recent = data?.recent ?? [];
  const stats: [string, number | string | undefined, IconName, string, string, string][] = [
    ["Inspections", data?.total, "layers", c.action, c.mint, ""],
    ["To review", data?.pending, "clock", c.rust, "#FFF1C9", "in-progress"],
    [
      "Compliance",
      data?.complianceRate == null ? undefined : data.complianceRate + "%",
      "check-circle",
      c.green,
      "#E2F2E8",
      "completed",
    ],
    ["Open violations", data?.openFlags, "alert-triangle", c.red, "#FCEAE5", "violations"],
  ];
  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={s.eyebrow}>
          {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        </Text>
        <Text accessibilityRole="header" style={[s.title, { fontSize: tight ? 26 : 30 }]}>
          {greeting}
          {first ? ", " + first : ""}
        </Text>
      </View>
      <View
        style={{
          backgroundColor: c.forest,
          borderRadius: 26,
          borderCurve: "continuous",
          padding: tight ? 16 : 20,
          gap: 15,
        }}
      >
        <View style={s.row}>
          <View style={[s.grow, { gap: 6 }]}>
            <Text style={{ fontFamily: font.display, fontSize: 30, letterSpacing: -0.2, color: c.white }}>
              Scan a package
            </Text>
            <Text style={[s.caption, { color: "#D1E8DD", fontSize: 14, lineHeight: 20 }]}>
              {online
                ? "Check all nine declarations from the label."
                : user === previewOwner
                  ? "Capture photos and review them on this device."
                  : "Save photos now. Analysis starts when you reconnect."}
            </Text>
          </View>
          {!tight && <Parcel />}
        </View>
        <View style={[s.row, { gap: 10 }]}>
          <Action label="Camera" icon="camera" onPress={scan} tone="gold" style={s.grow} feel="impact" />
          <Action label="Gallery" icon="image" tone="glass" onPress={gallery} style={s.grow} />
        </View>
      </View>
      {waiting > 0 && (
        <Card plain>
          <Item
            icon="upload-cloud"
            title={waiting + " on this device"}
            detail={online ? "Check saved and pending photos" : "Your saved work stays on this phone"}
            onPress={status}
            last
          />
        </Card>
      )}
      <View>
        <Section text="Inspection overview" />
        <Card plain style={{ paddingVertical: 5 }}>
          {[0, 2].map((k) => (
            <React.Fragment key={k}>
              {k !== 0 && <View style={[s.line, { marginHorizontal: 16 }]} />}
              <View style={{ flexDirection: "row" }}>
                {stats.slice(k, k + 2).map(([label, value, icon, col, bg, filter], j) => {
                  const inside = (
                    <View
                      style={[
                        s.row,
                        {
                          gap: 9,
                          paddingHorizontal: tight ? 11 : 14,
                          paddingVertical: 14,
                          flexDirection: tight ? "column" : "row",
                          alignItems: tight ? "flex-start" : "center",
                        },
                      ]}
                    >
                      <Disc icon={icon} size={34} color={col} bg={bg} />
                      <View style={tight ? {} : s.grow}>
                        <Text style={[s.num, { fontSize: 23, letterSpacing: -0.7 }]}>{value ?? "—"}</Text>
                        <Text style={[s.caption, { fontSize: 12 }]}>{label}</Text>
                      </View>
                    </View>
                  );
                  return (
                    <View key={label} style={[s.grow, { borderLeftWidth: j ? 0.6 : 0, borderColor: c.line }]}>
                      <Tap
                        label={label + ", " + (value ?? "unavailable")}
                        onPress={() => openHistory(filter)}
                      >
                        {inside}
                      </Tap>
                    </View>
                  );
                })}
              </View>
            </React.Fragment>
          ))}
        </Card>
      </View>
      <View>
        <Section text="Recent inspections" link="See all" onPress={() => openHistory()} />
        {recent.length ? (
          <Card plain>
            {recent.slice(0, 4).map((item, i) => (
              <InspectionItem
                key={item.id}
                last={i === Math.min(3, recent.length - 1)}
                row={{
                  ...item,
                  product: { name: item.product },
                  complianceScore: item.score ?? null,
                  analysisState: "",
                  status: item.status || "",
                }}
                onPress={() => openRecord(item.id)}
              />
            ))}
          </Card>
        ) : !data && online ? (
          <ActivityIndicator accessibilityLabel="Loading inspections" color={c.action} />
        ) : (
          <Empty
            icon={online ? "inbox" : "wifi-off"}
            title={online ? "No inspections yet" : "Offline"}
            detail={
              online
                ? "Use Camera or Gallery to start your first inspection."
                : "Find saved packages in History. Team records need a connection."
            }
          />
        )}
      </View>
      <Card plain>
        <Item
          last
          icon="map-pin"
          title="Assigned visits"
          detail={visitCount ? visitCount + " stops remaining" : "Check routes and downloaded stops"}
          onPress={visits}
        />
      </Card>
    </>
  );
}

type SyncProps = {
  online: boolean;
  waiting: Draft[];
  lastSync?: string;
  sync: () => void;
  syncing: boolean;
  history: () => void;
};
export function SyncInfo({ online, waiting, lastSync, sync, syncing, history }: SyncProps) {
  const bytes = waiting.reduce(
    (total, item) => total + item.panels.reduce((sum, p) => sum + p.byteLength, 0),
    0,
  );
  const count = waiting.filter((d) => d.state !== "draft").length;
  return (
    <Card style={{ gap: 16 }}>
      <View style={s.row}>
        <Disc
          icon={!online ? "wifi-off" : count ? "upload-cloud" : "check-circle"}
          bg={online ? c.mint : "#FFF0CC"}
        />
        <View style={s.grow}>
          <Text style={s.strong}>
            {!online ? "Working offline" : count ? count + " awaiting upload" : "No pending uploads"}
          </Text>
          <Text style={s.caption}>
            {lastSync
              ? "Last sync at " + lastSync
              : online
                ? "Connected to the network"
                : "Saved packages will sync after reconnecting."}
          </Text>
        </View>
      </View>
      <View style={s.between}>
        <Text style={s.caption}>
          {waiting.length - count} {waiting.length - count === 1 ? "draft" : "drafts"} on device
        </Text>
        <Text style={s.small}>
          {bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " kB"}
        </Text>
      </View>
      <View style={s.row}>
        <Action label="History" icon="clock" onPress={history} tone="soft" style={s.grow} />
        <Action
          label="Sync now"
          onPress={sync}
          loading={syncing}
          disabled={!online}
          icon="refresh-cw"
          style={s.grow}
        />
      </View>
    </Card>
  );
}
export function Profile({
  user,
  settings,
  signout,
  visits,
  visitCount,
  ...sync
}: {
  user: Officer;
  settings: () => void;
  signout: () => void;
  visits: () => void;
  visitCount: number;
} & SyncProps) {
  return (
    <>
      <Title text="Profile" />
      <Card style={{ alignItems: "center", paddingVertical: 23, gap: 9 }}>
        <View style={{ padding: 4, borderRadius: 60, borderWidth: 2, borderColor: c.mint }}>
          <Avatar user={user} size={76} />
        </View>
        <Text style={[s.heading, { fontSize: 23, textAlign: "center" }]}>{user.name || "Field officer"}</Text>
        {!!user.email && (
          <Text selectable style={[s.body, { fontSize: 14, color: c.muted, textAlign: "center" }]}>
            {user.email}
          </Text>
        )}
        <View>
          <Pill tone="success" text={user.role === "admin" ? "Administrator" : "Inspector"} />
        </View>
        <UpdateBadge />
      </Card>
      <Card plain>
        <Item
          title="Assigned visits"
          detail={visitCount + (visitCount === 1 ? " stop remaining" : " stops remaining")}
          icon="map-pin"
          onPress={visits}
        />
        <Item
          title="Settings"
          label="Settings"
          detail="Haptics, camera and updates"
          icon="settings"
          onPress={settings}
          last
        />
      </Card>
      <View>
        <Section text="Synchronization" />
        <SyncInfo {...sync} />
      </View>
      <Card plain>
        <Item
          title="Sign out"
          tone="red"
          icon="log-out"
          last
          onPress={() =>
            Alert.alert(
              "Sign out?",
              sync.waiting.length
                ? "Sign back in to this account to resume saved work."
                : "You can sign in again with your officer account.",
              [
                { text: "Cancel", style: "cancel" },
                { text: "Sign out", style: "destructive", onPress: signout },
              ],
            )
          }
        />
      </Card>
    </>
  );
}
export function Settings({
  value,
  change,
  update,
  checking,
  back,
  ...sync
}: {
  value: Preferences;
  change: (next: Preferences) => void;
  update: () => void;
  checking: boolean;
  back: () => void;
} & SyncProps) {
  const prefs: [keyof Preferences, string, IconName, string][] = [
    ["haptics", "Haptic feedback", "smartphone", "Feel selections, captures and saves."],
    ["sounds", "Scan sounds", "volume-2", "Play a short sound after capture."],
    ["saveToGallery", "Save scans to gallery", "image", "Keep an extra copy outside encrypted storage."],
  ];
  return (
    <>
      <Title text="Settings" />
      <View>
        <Section text="Capture preferences" />
        <Card plain>
          {prefs.map(([key, label, icon, detail], i) => (
            <React.Fragment key={key}>
              {i > 0 && <View style={[s.line, { marginLeft: 64 }]} />}
              <View style={[s.row, { padding: 15 }]}>
                <Disc icon={icon} size={35} />
                <View style={[s.grow, { gap: 4 }]}>
                  <Text style={s.strong}>{label}</Text>
                  <Text style={s.caption}>{detail}</Text>
                </View>
                <Switch
                  accessibilityLabel={label}
                  value={value[key]}
                  onValueChange={(v) => change({ ...value, [key]: v })}
                  trackColor={{ false: "#CCD6D0", true: c.action }}
                  thumbColor={c.white}
                />
              </View>
            </React.Fragment>
          ))}
        </Card>
      </View>
      <View>
        <Section text="Device storage" />
        <SyncInfo {...sync} />
      </View>
      {Platform.OS !== "web" && (
        <Card plain>
          <Item
            title={checking ? "Checking for updates…" : "Check for updates"}
            onPress={update}
            last
            icon="download-cloud"
          />
        </Card>
      )}
      <Action tone="soft" label="Back to profile" icon="arrow-left" onPress={back} />
    </>
  );
}

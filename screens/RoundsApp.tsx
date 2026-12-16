import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  c,
  s,
  Notice,
  Sheet,
  Reveal,
  InteractionProvider,
  feedback,
  Preferences,
  showError,
  Action,
  Pill,
} from "../components/rounds/Kit";
import { Dock, Header, Screen } from "../components/rounds/Navigation";
import { Home, Profile, Settings, Login, SyncInfo } from "../components/rounds/Overview";
import { History, Visits } from "../components/rounds/Registry";
import { Scanner, Scorecard } from "../components/rounds/Scanner";
import * as ImagePicker from "expo-image-picker";

import * as Crypto from "expo-crypto";
import * as Network from "expo-network";
import * as Updates from "expo-updates";
import { createAudioPlayer } from "expo-audio";
import { File } from "expo-file-system";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import scanTick from "../assets/scan-tick.wav";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { BarlowSemiCondensed_600SemiBold } from "@expo-google-fonts/barlow-semi-condensed/600SemiBold";

import {
  api,
  Dashboard,
  demoEnabled,
  demoLogin,
  currentWorkspace,
  FieldRoute,
  login,
  logout,
  refreshOfficer,
  onSessionExpired,
  Officer,
  RecordDetail,
  restore,
  Stop,
  Summary,
} from "../services/rounds-api";
import {
  cacheRoutes,
  capture,
  deletePhoto,
  discardDraft,
  Draft,
  drafts,
  flush,
  readRoutes,
  saveDraft,
} from "../services/rounds-outbox";
import { previewOwner } from "../services/local-preview";
import { registerSync } from "../services/rounds-background";
const sides = ["Front", "Back", "Side", "Nutrition", "Top", "Base", "Detail"];
const defaults: Preferences = { haptics: true, sounds: false, saveToGallery: false };
const newDraft = (stop?: Stop): Draft => ({
  operationId: Crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  state: "draft",
  panels: [],
  ...(stop ? { stopId: stop.id, location: stop.name + ", " + stop.address } : {}),
});

export default function RoundsApp({ startAt = "Dashboard" }: { startAt?: Screen } = {}) {
  const [fonts, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    BarlowSemiCondensed_600SemiBold,
  });
  const [user, setUser] = useState<Officer | null>(null);
  const [initial, setInitial] = useState(true);

  const [screen, setScreen] = useState<Screen>(startAt);
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(false);
  const currentUser = useRef(user);
  currentUser.current = user;
  const routeRequest = useRef(0);
  const historyRequest = useRef(0);
  const dashboardRequest = useRef(0);
  const [preferences, setPreferences] = useState(defaults);
  const [data, setData] = useState<Dashboard>();
  const [history, setHistory] = useState<Summary[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [routes, setRoutes] = useState<FieldRoute[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<string>();
  const [selectedStop, setSelectedStop] = useState<string>();
  const [queue, setQueue] = useState<Draft[]>([]);
  const [draft, setDraft] = useState<Draft>(() => newDraft());
  const [record, setRecord] = useState<RecordDetail>();
  const [refreshing, setRefreshing] = useState(false);
  const [lastSync, setLastSync] = useState<string>();

  const [showSync, setShowSync] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [returnTo, setReturnTo] = useState<Screen>("History");
  const request = useRef(0);
  const scroll = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const visibleRoute = routes.find((route) => route.id === selectedRoute) || routes[0];
  const activeStop = visibleRoute?.stops.find((stop) => stop.id === selectedStop);
  const visitCount = routes.reduce((n, r) => n + r.stops.filter((t) => !t.visit?.completedAt).length, 0);
  function nav(next: Screen) {
    request.current++;
    setOpening(false);
    setScreen(next);
    setError("");
    setRecord(undefined);
    setShowSync(false);
    if (next !== "Visits") setSelectedStop(undefined);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function back() {
    if (screen === "Scan" && draft.stopId) {
      const route = routes.find((item) => item.stops.some((stop) => stop.id === draft.stopId));
      if (route) {
        setSelectedRoute(route.id);
        setSelectedStop(draft.stopId);
        nav("Visits");
        return true;
      }
    }
    if (record || opening) {
      if (screen === "Scan") openScanner();
      else nav(returnTo);
      return true;
    }
    if (screen === "Settings") {
      nav("Profile");
      return true;
    }
    if (screen === "Visits" && activeStop) {
      setSelectedStop(undefined);
      return true;
    }
    if (screen !== "Dashboard") {
      nav("Dashboard");
      return true;
    }
    return false;
  }
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  });
  const pageKey = record?.id || (screen === "Visits" && activeStop?.id) || screen;
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [pageKey]);

  useEffect(() => {
    void restore()
      .then(setUser)
      .catch((err) => setError(showError(err)))
      .finally(() => setInitial(false));
  }, []);
  const reloadQueue = useCallback(async () => {
    if (!user) return [];
    const rows = await drafts(user);
    if (user === currentUser.current) setQueue(rows);
    return rows;
  }, [user]);
  const sync = useCallback(
    async (manual = false) => {
      if (!user) return;
      try {
        if (manual) setSyncing(true);
        const before = await reloadQueue();
        if (!online || user !== currentUser.current) return;
        await flush(user, manual);
        const saved = await drafts(user);
        if (user !== currentUser.current) return;
        setQueue(saved);
        const priorReceipts = new Set(
          before.filter((row) => row.state === "received").map((row) => row.operationId),
        );
        if (saved.some((row) => row.state === "received" && !priorReceipts.has(row.operationId)))
          setLastSync(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
        if (manual)
          feedback(
            preferences.haptics,
            saved.some((d) => d.state === "blocked" || d.state === "saved") ? "warning" : "success",
          );
      } catch (err) {
        if (user !== currentUser.current) return;
        setError(showError(err));
        if (manual) feedback(preferences.haptics, "error");
      } finally {
        if (manual) setSyncing(false);
      }
    },
    [user, reloadQueue, online, preferences.haptics],
  );
  const refreshProfile = useCallback(async () => {
    if (!user || user === previewOwner || !online) return;
    try {
      const updated = await refreshOfficer();
      if (currentUser.current === user && updated !== user) setUser(updated);
    } catch (err) {
      if (currentUser.current === user) setError(showError(err));
    }
  }, [user, online]);

  const loadDashboard = useCallback(async () => {
    const request = ++dashboardRequest.current;
    if (!user || !online) return;
    try {
      const result = await api<Dashboard>("/dashboard");
      if (request === dashboardRequest.current) setData(result);
    } catch (err) {
      if (request === dashboardRequest.current) setError(showError(err));
    }
  }, [user, online]);
  const loadHistory = useCallback(async () => {
    const request = ++historyRequest.current;
    if (!user || !online) {
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    try {
      const response = await api<{ items: Summary[]; total: number }>(
        "/inspections?page=" + page + "&q=" + encodeURIComponent(query) + "&status=" + filter,
      );
      if (request !== historyRequest.current) return;
      setHistory(response.items);
      setTotal(response.total);
    } catch (err) {
      if (request === historyRequest.current) setError(showError(err));
    } finally {
      if (request === historyRequest.current) setHistoryLoading(false);
    }
  }, [user, page, query, filter, online]);
  const loadRoutes = useCallback(async () => {
    if (!user) return;
    const token = ++routeRequest.current;
    const valid = () => token === routeRequest.current && user === currentUser.current;
    async function cached() {
      if (!user) return;
      const stored = await readRoutes(user);
      if (valid()) setRoutes(stored);
    }
    setRouteLoading(true);
    try {
      if (!online) {
        await cached();
        return;
      }
      const result = await api<FieldRoute[]>("/routes");
      if (!valid()) return;
      setRoutes(result);
      await cacheRoutes(user, result);
    } catch (err) {
      if (online)
        try {
          await cached();
        } catch {
          if (valid()) setError(showError(err));
        }
    } finally {
      if (valid()) setRouteLoading(false);
    }
  }, [user, online]);
  const loadRecord = useCallback(async (id: string) => {
    const token = ++request.current;
    try {
      const item = await api<RecordDetail>("/inspections/" + id);
      if (token === request.current) setRecord(item);
    } catch (err) {
      if (token === request.current) setError(showError(err));
    } finally {
      if (token === request.current) setOpening(false);
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void AsyncStorage.getItem("rounds-preferences:" + (user.workspace ? user.workspace + ":" : "") + user.teamId + ":" + user.id)
      .then((value) => {
        if (!cancelled) setPreferences(value ? { ...defaults, ...JSON.parse(value) } : defaults);
      })
      .catch(() => undefined);
    if (user === previewOwner) {
      setOnline(false);
      return () => {
        cancelled = true;
      };
    }
    void registerSync().catch(() => undefined);
    let live = true,
      notified = false;
    const connection = Network.addNetworkStateListener((state) => {
      notified = true;
      if (live) setOnline(state.isConnected === true && state.isInternetReachable !== false);
    });
    void Network.getNetworkStateAsync()
      .then((state) => {
        if (live && !notified) setOnline(state.isConnected !== false && state.isInternetReachable !== false);
      })
      .catch(() => {
        if (live && !notified) setOnline(true);
      });
    return () => {
      cancelled = true;
      live = false;
      connection.remove();
    };
  }, [user]);
  useEffect(() => {
    if (online) void refreshProfile();
  }, [online, refreshProfile]);

  useEffect(() => {
    if (!user) return;
    void sync();
  }, [user, sync, online]);
  useEffect(() => {
    if (!online || !user) return;
    const lifecycle = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void sync();
        void refreshProfile();
        void loadRoutes();
        if (screen === "Dashboard" || screen === "Profile") void loadDashboard();
        if (screen === "History" && !record) void loadHistory();
        if (record) void loadRecord(record.id);
      }
    });
    return () => lifecycle.remove();
  }, [user, online, sync, refreshProfile, loadRoutes, loadDashboard, loadHistory, loadRecord, record, screen]);

  useEffect(() => {
    if (!user || !online || !queue.some(row => row.state === "saved" || row.state === "uploading")) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void sync();
    }, 12000);
    return () => clearInterval(timer);
  }, [user, sync, online, queue]);
  // A reconnect can fetch the empty registry before the upload is committed.
  // Refresh when a new receipt is observed, including uploads from a background task.
  const receivedCount = queue.filter((item) => item.state === "received").length;
  useEffect(() => {
    if (screen === "Dashboard" || screen === "Profile") void loadDashboard();
    if (screen === "Visits" || screen === "Dashboard" || screen === "Profile") void loadRoutes();
    if (screen === "History" && !record) void loadHistory();
    return () => {
      historyRequest.current++;
      dashboardRequest.current++;
    };
  }, [screen, loadDashboard, loadRoutes, loadHistory, record, receivedCount]);
  useEffect(() => {
    if (
      !online ||
      screen !== "History" ||
      record ||
      !history.some((row) => ["queued", "running"].includes(row.analysisState))
    )
      return;
    const timer = setTimeout(() => void loadHistory(), 3500);
    return () => clearTimeout(timer);
  }, [online, screen, record, history, loadHistory]);
  const receivedDraft = queue.find((item) => item.operationId === draft.operationId && item.serverId);
  useEffect(() => {
    if (online && screen === "Scan" && receivedDraft?.serverId && !record)
      void loadRecord(receivedDraft.serverId);
  }, [online, screen, receivedDraft?.serverId, record, loadRecord]);
  useEffect(() => {
    if (!record || !online || !["queued", "running"].includes(record.analysisState)) return;
    const timer = setTimeout(() => void loadRecord(record.id), 1800);
    return () => clearTimeout(timer);
  }, [record, online, loadRecord]);

  function openHistory(next = "") {
    setQuery("");
    setFilter(next);
    setPage(1);
    nav("History");
  }
  function openRecord(id: string) {
    if (!online) {
      setError("Reconnect to view a synchronized inspection.");
      return;
    }
    setReturnTo(screen);
    setScreen("History");
    setOpening(true);
    setError("");
    void loadRecord(id);
  }
  function openScanner(stop?: Stop) {
    setDraft(newDraft(stop));
    nav("Scan");
  }
  function immediate(camera: boolean) {
    const next = newDraft();
    setDraft(next);
    nav("Scan");
    void pick(camera, undefined, next);
  }
  async function authenticate(demo = false, workspace?: string) {
    setBusy(true);
    setError("");
    try {
      const person = demo ? (previewOwner ?? (await demoLogin())) : await login(email.trim(), pass, workspace);
      feedback(preferences.haptics, "success");
      setUser(person);
      setPass("");
      setScreen(startAt);
    } catch (err) {
      feedback(preferences.haptics, "error");
      setError(showError(err));
    } finally {
      setBusy(false);
    }
  }
  async function pick(camera: boolean, replaceId?: string, targetedDraft?: Draft) {
    if (!user || busy) return;
    setBusy(true);
    setError("");
    try {
      if (camera && (await ImagePicker.requestCameraPermissionsAsync()).status !== "granted")
        throw new Error("Camera access is off. Allow it in Settings or use Gallery.");
      const source = targetedDraft ?? draft;
      const single = !!replaceId || !!source.replacement;
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: !single,
            selectionLimit: single ? 1 : Math.max(1, 24 - source.panels.length),
            quality: 1,
          });
      if (result.canceled) return;
      feedback(preferences.haptics, "impact");
      if (preferences.sounds && Platform.OS !== "web") {
        const player = createAudioPlayer(scanTick);
        player.play();
        setTimeout(() => player.remove(), 400);
      }
      let copyToGallery: ((uri: string) => Promise<void>) | undefined;
      if (preferences.saveToGallery && Platform.OS !== "web") {
        try {
          const gallery = await import("expo-media-library");
          if ((await gallery.requestPermissionsAsync(true)).granted) {
            copyToGallery = async (uri) => {
              await gallery.Asset.create(uri);
            };
          } else {
            setError("Gallery permission is off. The encrypted inspection can still be saved.");
          }
        } catch {
          setError("Saving a gallery copy is unavailable. The encrypted inspection can still be saved.");
        }
      }
      let current = { ...source, panels: [...source.panels] };
      for (const item of result.assets.slice(
        0,
        source.replacement ? 1 : 24 - current.panels.length + (replaceId ? 1 : 0),
      )) {
        const prepared = await manipulateAsync(
          item.uri,
          item.width > 2800 ? [{ resize: { width: 2800 } }] : [],
          { format: SaveFormat.JPEG, compress: 0.88 },
        );
        const old = replaceId ? current.panels.find((p) => p.id === replaceId) : undefined;
        const next = await capture(
          user,
          current,
          prepared.uri,
          "image/jpeg",
          old?.label || sides[current.panels.length] || "Detail",
        );
        if (old) {
          const replacement = next.panels.at(-1)!;
          next.panels = current.panels.map((p) => (p.id === old.id ? replacement : p));
          await saveDraft(user, next);
          await deletePhoto(user, current, old.id);
        }
        current = next;
        if (copyToGallery)
          await copyToGallery(prepared.uri).catch(() =>
            setError("The photo was saved to the inspection. The gallery copy could not be created."),
          );
        setDraft(current);
        if (Platform.OS !== "web" && prepared.uri !== item.uri) {
          try {
            const temp = new File(prepared.uri);
            if (temp.exists) temp.delete();
          } catch {
            /* Temporary file cleanup must not hide a saved capture. */
          }
        }
      }
      setDraft(current);
      await reloadQueue();
    } catch (err) {
      feedback(preferences.haptics, "error");
      setError(showError(err));
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!user || !draft.panels.length) return;
    setBusy(true);
    setError("");
    try {
      const next: Draft = { ...draft, state: "saved" };
      await saveDraft(user, next);
      setDraft(next);
      await reloadQueue();
      if (online) await sync(true);
      else feedback(preferences.haptics, "success");
    } catch (err) {
      feedback(preferences.haptics, "error");
      setError(showError(err));
    } finally {
      setBusy(false);
    }
  }
  async function removePhoto(id: string) {
    if (!user) return;
    const next = { ...draft, panels: draft.panels.filter((p) => p.id !== id) };
    try {
      await saveDraft(user, next);
      setDraft(next);
      await deletePhoto(user, draft, id);
      await reloadQueue();
    } catch (err) {
      setError(showError(err));
    }
  }
  async function settings(next: Preferences) {
    if (!user) return;
    setPreferences(next);
    feedback(next.haptics, "selection");
    await AsyncStorage.setItem("rounds-preferences:" + (user.workspace ? user.workspace + ":" : "") + user.teamId + ":" + user.id, JSON.stringify(next));
    if (online) await api("/me/preferences", "PATCH", next).catch((err) => setError(showError(err)));
  }
  async function updateApp() {
    if (checking) return;
    if (!Updates.isEnabled) {
      Alert.alert("Updates unavailable", "This build has over-the-air updates turned off.");
      return;
    }
    setChecking(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        await Updates.fetchUpdateAsync();
        Alert.alert("Update ready", "Restart LegalMetrics to apply the update.", [
          { text: "Later" },
          {
            text: "Restart",
            onPress: () => {
              void Updates.reloadAsync();
            },
          },
        ]);
      } else Alert.alert("LegalMetrics is up to date");
    } catch (err) {
      setError(showError(err));
    } finally {
      setChecking(false);
    }
  }
  async function refresh() {
    setRefreshing(true);
    setError("");
    try {
      await sync(true);
      if (!online || !user || currentUser.current !== user) return;
      await Promise.all([
        refreshProfile(),
        loadRoutes(),
        loadDashboard(),
        record ? loadRecord(record.id) : screen === "History" ? loadHistory() : undefined,
      ]);
    } finally {
      setRefreshing(false);
    }
  }
  async function complete(stop: Stop) {
    if (!user || !stop.visit) return;
    if (queue.some((item) => item.stopId === stop.id && item.panels.length && item.state !== "received")) {
      setError("Sync every scan for this stop before completing the visit.");
      return;
    }
    try {
      await api("/visits/" + stop.visit.id + "/commit", "POST", {});
      await loadRoutes();
      feedback(preferences.haptics, "success");
    } catch (err) {
      setError(showError(err));
    }
  }
  function retake(inspectionId: string, panelId: string) {
    const next = { ...newDraft(), replacement: { inspectionId, panelId } };
    setDraft(next);
    nav("Scan");
    void pick(true, undefined, next);
  }

  const working =
    queue.find((item) => item.operationId === draft.operationId && item.state !== "draft") || draft;
  const waiting = queue.filter((item) => item.panels.length && item.state !== "received");
  const syncProps = {
    online,
    waiting,
    lastSync,
    sync: () => void refresh(),
    syncing,
    history: () => openHistory(),
  };
  async function editDraft(next: Draft) {
    if (busy || !user) return;
    setBusy(true);
    try {
      if (next.panels.length) await saveDraft(user, next);
      setDraft(next);
      await reloadQueue();
    } catch (err) {
      setError(showError(err));
    } finally {
      setBusy(false);
    }
  }
  async function discard(item: Draft) {
    if (!user) return;
    try {
      await discardDraft(user, item);
      if (item.operationId === draft.operationId) setDraft(newDraft());
      await reloadQueue();
    } catch (err) {
      setError(showError(err));
    }
  }
  useEffect(() => onSessionExpired(() => {
    const previous = currentUser.current;
    if (!previous || previous === previewOwner) return;
    clearWorkspace();
    setEmail(previous.email || "");
    setPass("");
    setError("Sign in again to resume. Your saved drafts are still on this device.");
  }), []);
  async function signout() {
    await logout();
    clearWorkspace();
  }
  function clearWorkspace() {
    currentUser.current = null;
    routeRequest.current++;
    historyRequest.current++;
    dashboardRequest.current++;
    setUser(null);
    setTotal(0);
    setRouteLoading(false);
    setHistoryLoading(false);
    setOnline(false);
    setLastSync(undefined);
    setData(undefined);
    setHistory([]);
    setRoutes([]);
    setQueue([]);
    setDraft(newDraft());
    setPreferences(defaults);
    setQuery("");
    setPage(1);
    setFilter("");
    setSelectedRoute(undefined);
    nav("Dashboard");
  }
  const backTitle =
    screen === "Scan" && draft.stopId && routes.some((r) => r.stops.some((stop) => stop.id === draft.stopId))
      ? "Visit"
      : record || opening
        ? screen === "Scan"
          ? "New scan"
          : returnTo === "Dashboard"
            ? "Home"
            : returnTo
        : screen === "Settings"
          ? "Profile"
          : screen === "Visits" && activeStop
            ? "Visits"
            : undefined;
  if (initial || (!fonts && !fontError))
    return (
      <SafeAreaView style={[s.center, { backgroundColor: c.paper, flex: 1 }]}>
        <ActivityIndicator color={c.action} />
      </SafeAreaView>
    );
  return (
    <InteractionProvider haptics={preferences.haptics}>
      <StatusBar barStyle={user ? "light-content" : "dark-content"} />
      {!user ? (
        <Login
          initialWorkspace={currentWorkspace?.() || ""}
          email={email}
          password={pass}
          setEmail={setEmail}
          setPassword={setPass}
          signIn={authenticate}
          error={error}
          busy={busy}
        />
      ) : (
        <View style={{ backgroundColor: c.paper, flex: 1 }}>
          <SafeAreaView edges={["top", "left", "right"]} style={{ backgroundColor: c.forest }}>
            <View style={{ maxWidth: 680, width: "100%", alignSelf: "center" }}>
              <Header
                user={user}
                screen={screen}
                online={online}
                pending={waiting.length}
                onStatus={() => setShowSync(true)}
                onAvatar={() => nav("Profile")}
                onBack={backTitle ? back : undefined}
                backTitle={backTitle}
              />
            </View>
          </SafeAreaView>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <ScrollView
              ref={scroll}
              contentContainerStyle={{
                width: "100%",
                alignSelf: "center",
                maxWidth: 680,
                paddingHorizontal: width < 355 ? 14 : 20,
                paddingTop: 10,
                paddingBottom: 40,
                gap: 12,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refresh}
                  tintColor={c.action}
                  colors={[c.action]}
                />
              }
            >
              {user === previewOwner && <Pill text="Offline preview - local photos only" tone="pending" />}
              {demoEnabled && <Pill text="Demonstration workspace" tone="pending" />}
              {!!error && <Notice text={error} close={() => setError("")} />}
              <Reveal key={pageKey}>
                {opening ? (
                  <View style={[s.center, { padding: 36, gap: 14 }]}>
                    <ActivityIndicator color={c.action} />
                    <Text style={s.body}>Opening inspection…</Text>
                  </View>
                ) : record ? (
                  <>
                    <Scorecard
                      record={record}
                      online={online}
                      editable={user.role === "admin" || record.ownerId === user.id}
                      onChange={loadRecord}
                      onRetake={(id) => retake(record.id, id)}
                    />
                    {screen === "Scan" && (
                      <Action label="New scan" icon="camera" onPress={() => openScanner()} />
                    )}
                  </>
                ) : screen === "Dashboard" ? (
                  <Home
                    user={user}
                    data={data}
                    online={online}
                    waiting={waiting.length}
                    openHistory={openHistory}
                    openRecord={openRecord}
                    scan={() => immediate(true)}
                    gallery={() => immediate(false)}
                    status={() => setShowSync(true)}
                    visits={() => nav("Visits")}
                    visitCount={visitCount}
                  />
                ) : screen === "History" ? (
                  <History
                    waiting={waiting}
                    online={online}
                    search={query}
                    setSearch={(v) => {
                      setQuery(v);
                      setPage(1);
                    }}
                    filter={filter}
                    setFilter={(v) => {
                      setFilter(v);
                      setPage(1);
                    }}
                    items={history}
                    total={total}
                    page={page}
                    setPage={setPage}
                    open={openRecord}
                    resume={(item) => {
                      setDraft(item);
                      nav("Scan");
                    }}
                    discard={discard}
                    loading={historyLoading}
                  />
                ) : screen === "Visits" ? (
                  <Visits
                    online={online}
                    routes={routes}
                    route={visibleRoute}
                    stop={activeStop}
                    setRoute={(id) => {
                      setSelectedRoute(id);
                      setSelectedStop(undefined);
                    }}
                    setStop={setSelectedStop}
                    scan={openScanner}
                    open={openRecord}
                    complete={complete}
                    fail={() => setError("Could not open directions.")}
                    loading={routeLoading}
                  />
                ) : screen === "Scan" ? (
                  <Scanner
                    key={draft.operationId}
                    user={user}
                    draft={working}
                    busy={busy}
                    online={online}
                    pick={pick}
                    remove={removePhoto}
                    change={editDraft}
                    save={send}
                    sync={
                      working.state === "received" && working.serverId
                        ? () => void loadRecord(working.serverId!)
                        : syncProps.sync
                    }
                    newScan={() => openScanner()}
                    syncing={syncing}
                  />
                ) : screen === "Profile" ? (
                  <Profile
                    {...syncProps}
                    user={user}
                    settings={() => nav("Settings")}
                    visits={() => nav("Visits")}
                    visitCount={visitCount}
                    signout={() => void signout().catch((err) => setError(showError(err)))}
                  />
                ) : (
                  <Settings
                    {...syncProps}
                    value={preferences}
                    change={(next) => void settings(next).catch((err) => setError(showError(err)))}
                    update={updateApp}
                    checking={checking}
                    back={() => nav("Profile")}
                  />
                )}
              </Reveal>
            </ScrollView>
          </KeyboardAvoidingView>
          <Dock
            screen={screen}
            pending={waiting.length}
            onSelect={(next) => {
              if (next === "Scan" && working.state === "received") openScanner();
              else nav(next);
            }}
          />
          {showSync && (
            <Sheet title="Synchronization" onClose={() => setShowSync(false)}>
              <SyncInfo {...syncProps} />
              {!!error && <Notice text={error} />}
            </Sheet>
          )}
        </View>
      )}
    </InteractionProvider>
  );
}

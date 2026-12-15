import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Text,
  View,
  StyleSheet,
  useWindowDimensions,
  type ImageURISource,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Observation, RecordDetail } from "../../services/rounds-api";
import { loadEvidence } from "../../services/rounds-api";
import { Icon, Round, Tap, c, s } from "./Kit";

type Size = { width: number; height: number };
export function fitted(view: Size, photo: Size) {
  if (!photo.height || !photo.width || !view.width || !view.height) return { width: 0, height: 0 };
  const k = Math.min(view.width / photo.width, view.height / photo.height);
  return { width: photo.width * k, height: photo.height * k };
}
export function clampView(scale: number, x: number, y: number, frame: Size, image: Size) {
  const z = Math.min(5, Math.max(1, scale));
  const limit = (v: number, w: number, d: number) =>
    Math.sign(v) * Math.min(Math.abs(v), Math.max(0, (w * z - d) / 2));
  return { scale: z, x: limit(x, image.width, frame.width), y: limit(y, image.height, frame.height) };
}
const home = { scale: 1, x: 0, y: 0 };
type Position = typeof home;
function Canvas({
  source,
  alt,
  boxes,
  highlight,
  full,
  onRetry,
  dimensions,
}: {
  source?: ImageURISource;
  alt: string;
  boxes: Observation[];
  highlight: string[];
  full?: boolean;
  onRetry?: () => void;
  dimensions?: Size;
}) {
  const [frame, setFrame] = useState<Size>({ width: 0, height: 0 });
  const [natural, setNatural] = useState<Size | undefined>(dimensions);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState(home);
  const start = useRef<Position>(home);
  const span = useRef(0);
  const image = fitted(frame, natural || frame);
  const distance = (touches: { pageX: number; pageY: number }[]) =>
    touches.length < 2
      ? 0
      : Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
  const move = (scale: number, x = position.x, y = position.y) =>
    setPosition(clampView(scale, x, y, frame, image));
  // Keep the native responder stable across renders during a pinch.
  const current = useRef({ position, frame, image });
  current.current = { position, frame, image };
  const pan = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !!full,
        onMoveShouldSetPanResponder: () => !!full,
        onPanResponderGrant: (e) => {
          start.current = current.current.position;
          span.current = distance(e.nativeEvent.touches);
        },
        onPanResponderMove: (e, g) => {
          const dist = distance(e.nativeEvent.touches);
          if (dist > 0 && !span.current) span.current = dist;
          const scale =
            dist && span.current ? (start.current.scale * dist) / span.current : start.current.scale;
          if (!dist && span.current) return;
          setPosition(
            clampView(
              scale,
              start.current.x + g.dx,
              start.current.y + g.dy,
              current.current.frame,
              current.current.image,
            ),
          );
        },
      }),
    [full],
  );
  return (
    <>
      <View
        style={[s.center, { flex: 1, overflow: "hidden", width: "100%" }]}
        onLayout={(e) => setFrame(e.nativeEvent.layout)}
        {...(full ? pan.panHandlers : {})}
      >
        {!!source && image.width > 0 && state !== "failed" && (
          <View
            style={{
              ...image,
              transform: [{ translateX: position.x }, { translateY: position.y }, { scale: position.scale }],
            }}
          >
            <Image
              key={attempt}
              accessibilityLabel={alt}
              source={source}
              resizeMode="contain"
              style={StyleSheet.absoluteFill}
              onError={() => setState("failed")}
              onLoad={(e) => {
                // Native image events expose source dimensions. The browser adapter
                // supplies an HTML image target instead, including for historical evidence.
                const info = e.nativeEvent?.source;
                const target = e.target as unknown as { naturalWidth?: number; naturalHeight?: number };
                const width = info?.width || target?.naturalWidth;
                const height = info?.height || target?.naturalHeight;
                if (width && height) setNatural({ width, height });
                setState("ready");
              }}
            />
            {state === "ready" &&
              boxes.map((o) =>
                o.box ? (
                  <View
                    key={o.id}
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      borderWidth: highlight.includes(o.id) ? 2 : 1.5,
                      borderRadius: 3,
                      borderColor: highlight.includes(o.id) ? c.gold : "#55EBBA",
                      backgroundColor: highlight.includes(o.id) ? "#FFCF5222" : "transparent",
                      left: (image.width * o.box.x) / 1000,
                      top: (image.height * o.box.y) / 1000,
                      width: (image.width * o.box.width) / 1000,
                      height: (image.height * o.box.height) / 1000,
                    }}
                  />
                ) : null,
              )}
          </View>
        )}
        {source && state === "loading" && (
          <ActivityIndicator
            accessibilityLabel="Loading photo"
            color={c.white}
            style={StyleSheet.absoluteFill}
          />
        )}
        {(!source || state === "failed") && (
          <View style={[s.center, { padding: 16, gap: 8 }]}>
            <Icon name="image" color={c.white} />
            <Text style={[s.caption, { color: c.white }]}>Photo unavailable</Text>
            {(!!source || onRetry) && (
              <Tap
                label="Retry preview"
                onPress={() => {
                  setState("loading");
                  setAttempt((n) => n + 1);
                  onRetry?.();
                }}
              >
                <Text style={[s.strong, { color: c.gold }]}>Retry preview</Text>
              </Tap>
            )}
          </View>
        )}
      </View>
      {full && (
        <View style={[s.row, s.center, { marginVertical: 12 }]}>
          <Round
            dark
            icon="minus"
            label="Zoom out"
            disabled={position.scale <= 1}
            onPress={() => move(position.scale - 0.5)}
          />
          <Tap onPress={() => setPosition(home)} label="Fit photo" style={{ minWidth: 100 }}>
            <Text style={[s.strong, { textAlign: "center", color: c.white }]}>
              {Math.round(position.scale * 100)}% · Fit
            </Text>
          </Tap>
          <Round
            dark
            icon="plus"
            label="Zoom in"
            disabled={position.scale >= 5}
            onPress={() => move(position.scale + 0.5)}
          />
        </View>
      )}
    </>
  );
}

type ViewerProps = {
  id: string;
  label: string;
  uri?: string;
  privatePhoto?: boolean;
  dimensions?: Size;
  observations?: Observation[];
  highlight?: string[];
  onRetry?: () => void;
  loading?: boolean;
  compact?: boolean;
  count?: number;
  index?: number;
  onSelect?: (index: number) => void;
};
export function Viewer({
  id,
  label,
  uri,
  privatePhoto,
  dimensions,
  observations = [],
  highlight = [],
  onRetry,
  loading,
  compact,
  count = 1,
  index = 0,
  onSelect,
}: ViewerProps) {
  const [full, setFull] = useState(false);
  const [boxes, setBoxes] = useState(true);
  const { width, height } = useWindowDimensions();
  const [attempt, setAttempt] = useState(0);
  const [photo, setPhoto] = useState<{ path: string; attempt: number; data?: string }>();
  const path = privatePhoto ? uri : undefined;
  React.useEffect(() => {
    setPhoto(undefined);
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadEvidence(path, signal).then(
      (data) => { if (!signal.aborted) setPhoto({ path, attempt, data }); },
      () => { if (!signal.aborted) setPhoto({ path, attempt }); },
    );
    return () => controller.abort();
  }, [path, attempt]);

  // Share one in-memory photo with the zoom modal. A late response must never
  // appear under the next panel's label or bounding boxes.
  const active = photo?.path === path && photo?.attempt === attempt ? photo : undefined;
  const pending = loading || (!!path && !active);
  const preview = privatePhoto ? active?.data : uri;
  const props = {
    alt: label,
    source: preview ? { uri: preview } : undefined,
    boxes: boxes ? observations : [],
    highlight,
    onRetry: path ? () => setAttempt((n) => n + 1) : onRetry,
    dimensions,
  };
  const controls = (
    <View style={[s.between, { padding: 9, gap: 8 }]}>
      <View style={[s.row, { gap: 6 }]}>
        {count > 1 && (
          <Round
            dark
            icon="chevron-left"
            label="Previous photo"
            onPress={() => onSelect?.((index + count - 1) % count)}
          />
        )}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            s.small,
            {
              color: c.white,
              maxWidth:
                count <= 1
                  ? width - 182
                  : Math.min(150, Math.max(54, width - (observations.some((o) => o.box) ? 270 : 214))),
            },
          ]}
        >
          {label}
          {count > 1 ? "  " + (index + 1) + "/" + count : ""}
        </Text>
        {count > 1 && (
          <Round
            dark
            icon="chevron-right"
            label="Next photo"
            onPress={() => onSelect?.((index + 1) % count)}
          />
        )}
      </View>
      <View style={[s.row, { gap: 6 }]}>
        {observations.some((o) => o.box) && (
          <Round
            dark
            icon={boxes ? "eye-off" : "eye"}
            label={boxes ? "Hide boxes" : "Show boxes"}
            onPress={() => setBoxes((v) => !v)}
          />
        )}
        <Round
          dark
          icon={full ? "x" : "maximize-2"}
          label={full ? "Close photo" : "Zoom photo"}
          disabled={!full && (pending || !preview)}
          onPress={() => setFull((v) => !v)}
        />
      </View>
    </View>
  );
  return (
    <View style={{ borderRadius: 20, overflow: "hidden", backgroundColor: c.black }}>
      <View style={{ height: compact ? 190 : Math.max(190, Math.min(335, height * 0.33)), paddingTop: 8 }}>
        {pending ? (
          <ActivityIndicator style={{ flex: 1 }} color={c.white} accessibilityLabel="Loading photo" />
        ) : (
          <Canvas key={id} {...props} />
        )}
      </View>
      {!full && controls}
      {full && (
        <Modal visible animationType="fade" onRequestClose={() => setFull(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: c.black }}>
            {controls}
            {pending ? (
              <ActivityIndicator color={c.white} style={{ flex: 1 }} />
            ) : (
              <Canvas full key={id} {...props} />
            )}
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

export function RecordViewer({
  record,
  index,
  select,
  selected,
  compact,
}: {
  record: RecordDetail;
  index: number;
  select: (n: number) => void;
  selected?: string;
  compact?: boolean;
}) {
  const panel = record.panels[index];
  const annotations =
    record.assessment?.fields.flatMap((f) =>
      f.observations.filter((o) => o.panelId === panel?.id && o.box),
    ) || [];
  const highlight =
    record.assessment?.fields.find((f) => f.id === selected)?.observations.map((o) => o.id) || [];
  const size = panel?.result;
  return (
    <Viewer
      id={panel?.id || record.id}
      compact={compact}
      privatePhoto
      uri={panel ? panel.url || undefined : record.legacyImage || undefined}
      label={panel?.label || "Historical photo"}
      observations={selected ? annotations.filter((o) => highlight.includes(o.id)) : annotations}
      highlight={highlight}
      dimensions={size?.width && size.height ? { width: size.width, height: size.height } : undefined}
      index={index}
      count={record.panels.length}
      onSelect={select}
    />
  );
}

import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Alert, Linking } from "react-native";
import { Draft, photoPreview } from "../../services/rounds-outbox";
import { api, Officer, RecordDetail, Outcome, Declaration, evidenceUrl } from "../../services/rounds-api";
import { queueLabel, declarationLabels as marks } from "../../services/rounds-labels";
import {
  Action,
  Card,
  Icon,
  Input,
  Notice,
  Pill,
  Round,
  Segment,
  Sheet,
  Tap,
  Title,
  c,
  dateLabel,
  s,
  showError,
  useFeedback,
} from "./Kit";
import { previewOwner } from "../../services/local-preview";
import { Viewer, RecordViewer } from "./Evidence";
import { inspectionStatus } from "./Overview";

const origins = [
  ["unknown", "Unknown"],
  ["not_applicable", "Domestic"],
  ["applicable", "Imported"],
] as const;
const labels = ["Front", "Back", "Side", "Nutrition", "Top", "Base", "Detail"];
type CaptureProps = {
  user: Officer;
  draft: Draft;
  busy: boolean;
  online: boolean;
  pick: (camera: boolean, id?: string) => void;
  remove: (id: string) => void;
  change: (draft: Draft) => void;
  save: () => void;
  sync: () => void;
  newScan: () => void;
  syncing: boolean;
};
export function Scanner({
  user,
  draft,
  busy,
  online,
  pick,
  remove,
  change,
  save,
  sync,
  newScan,
  syncing,
}: CaptureProps) {
  const [active, setActive] = useState<string>();
  const [preview, setPreview] = useState<{ id: string; uri?: string }>();
  const [retry, setRetry] = useState(0);
  const [rename, setRename] = useState(false);
  const previous = React.useRef<string[]>([]);
  const { panels } = draft;
  const ids = panels.map((p) => p.id).join(",");
  const index = Math.max(
    0,
    panels.findIndex((p) => p.id === active),
  );
  const panel = panels[index];
  const editable = draft.state === "draft";
  const target = panel?.id;
  const latest = React.useRef(draft);
  latest.current = draft;
  useEffect(() => {
    const keys = latest.current.panels.map((p) => p.id);
    const added = keys.filter((id) => !previous.current.includes(id));
    if (previous.current.length && added.length) setActive(added[added.length - 1]);
    previous.current = keys;
  }, [ids]);
  useEffect(() => {
    if (!target || draft.state === "received") {
      setPreview(undefined);
      return;
    }
    let live = true;
    void photoPreview(user, latest.current, target)
      .then((uri) => {
        if (live) setPreview({ id: target, uri });
      })
      .catch(() => {
        if (live) setPreview({ id: target });
      });
    return () => {
      live = false;
    };
  }, [user, target, retry, draft.state === "received"]);
  function move(step: number) {
    const next = [...panels];
    const to = index + step;
    if (to < 0 || to >= panels.length) return;
    [next[index], next[to]] = [next[to], next[index]];
    setActive(target);
    change({ ...draft, panels: next });
  }
  if (draft.state === "received")
    return (
      <>
        <Title text="Inspection received" detail={draft.location} />
        <Card>
          <Pill text="Saved to server" tone="success" />
          <Text style={s.body}>
            {online
              ? "Open your synchronized inspection to view the photos and analysis."
              : "Reconnect to view the photos and analysis."}
          </Text>
          <Action label="Open inspection" icon="file-text" disabled={!online} onPress={sync} />
          <Action label="New scan" tone="soft" icon="plus" onPress={newScan} />
        </Card>
      </>
    );
  return (
    <>
      <Title
        text={draft.replacement ? "Replace evidence" : "Scan a package"}
        detail={draft.location || "Standalone inspection"}
      />
      {panels.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Viewer
            id={target}
            uri={preview?.id === target ? preview?.uri : undefined}
            label={panel.label}
            index={index}
            count={panels.length}
            onSelect={(i) => setActive(panels[i].id)}
            loading={preview?.id !== target}
            onRetry={() => {
              setPreview(undefined);
              setRetry((r) => r + 1);
            }}
          />
          {panels.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {panels.map((p, i) => (
                <Tap
                  label={"Photo " + (i + 1) + ", " + p.label}
                  key={p.id}
                  selected={i === index}
                  onPress={() => setActive(p.id)}
                  style={{
                    borderRadius: 14,
                    paddingHorizontal: 12,
                    backgroundColor: i === index ? c.mint : c.white,
                    borderWidth: 1,
                    borderColor: i === index ? c.action : c.line,
                  }}
                >
                  <Text style={s.strong}>
                    {i + 1} · {p.label}
                  </Text>
                </Tap>
              ))}
            </ScrollView>
          )}
          {editable && (
            <Card plain style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
              <View style={s.between}>
                <Tap
                  label="Change panel label"
                  style={s.grow}
                  disabled={busy}
                  onPress={() => setRename(true)}
                >
                  <View style={[s.row, { gap: 5 }]}>
                    <Text style={s.strong}>{panel.label}</Text>
                    <Icon name="chevron-down" size={16} />
                  </View>
                </Tap>
                <Round
                  label="Move up"
                  icon="arrow-left"
                  ghost
                  disabled={busy || index === 0}
                  onPress={() => move(-1)}
                />
                <Round
                  label="Move down"
                  icon="arrow-right"
                  ghost
                  disabled={busy || index === panels.length - 1}
                  onPress={() => move(1)}
                />
                <Round
                  label="Remove"
                  icon="trash-2"
                  ghost
                  color={c.red}
                  disabled={busy}
                  onPress={() =>
                    Alert.alert(
                      "Remove this photo?",
                      panel.label + " will be removed from this inspection.",
                      [
                        { text: "Cancel", style: "cancel" },
                        { text: "Remove", style: "destructive", onPress: () => remove(panel.id) },
                      ],
                    )
                  }
                />
              </View>
              <View style={s.line} />
              <View style={s.row}>
                <Tap label="Retake" style={s.grow} disabled={busy} onPress={() => pick(true, panel.id)}>
                  <View style={[s.row, s.center]}>
                    <Icon name="camera" size={17} />
                    <Text style={s.link}>Retake</Text>
                  </View>
                </Tap>
                <Tap
                  label="Replace from gallery"
                  style={s.grow}
                  disabled={busy}
                  onPress={() => pick(false, panel.id)}
                >
                  <View style={[s.row, s.center]}>
                    <Icon name="image" size={17} />
                    <Text style={s.link}>Replace</Text>
                  </View>
                </Tap>
              </View>
            </Card>
          )}
          {rename && (
            <Sheet title="Panel label" onClose={() => setRename(false)}>
              <Card plain>
                {labels.map((label) => (
                  <Tap
                    key={label}
                    label={label}
                    selected={label === panel.label}
                    onPress={() => {
                      change({
                        ...draft,
                        panels: panels.map((p) => (p.id === target ? { ...p, label } : p)),
                      });
                      setRename(false);
                    }}
                  >
                    <View style={[s.between, { padding: 15 }]}>
                      <Text style={s.strong}>{label}</Text>
                      {label === panel.label && <Icon name="check" />}
                    </View>
                  </Tap>
                ))}
              </Card>
            </Sheet>
          )}
        </View>
      ) : (
        <Tap
          onPress={() => pick(true)}
          label="Take a label photo"
          feel="impact"
          disabled={busy}
          style={{ borderRadius: 26, backgroundColor: c.forest }}
        >
          <View style={[s.center, { minHeight: 235, gap: 16, padding: 18 }]}>
            <View style={[s.center, { width: 104, height: 91 }]}>
              <Icon name="maximize" size={88} color={c.gold} />
              <View style={{ position: "absolute" }}>
                <Icon name="camera" size={36} color={c.white} />
              </View>
            </View>
            <Text style={[s.heading, { color: c.white, textAlign: "center" }]}>Photograph the label</Text>
            <Text style={[s.caption, { color: "#D8ECE0", textAlign: "center", maxWidth: 260 }]}>
              Keep all four edges visible. Avoid glare and add other sides for missing details.
            </Text>
          </View>
        </Tap>
      )}
      {editable ? (
        <>
          {(!draft.replacement || !panels.length) && panels.length < 24 && (
            <View style={s.row}>
              <Action
                label={panels.length ? "Add photo" : "Camera"}
                icon="camera"
                tone="gold"
                onPress={() => pick(true)}
                disabled={busy}
                feel="impact"
                style={s.grow}
              />
              <Action
                label="Gallery"
                icon="image"
                tone="white"
                onPress={() => pick(false)}
                disabled={busy}
                style={s.grow}
              />
            </View>
          )}
          {!draft.replacement && (
            <View style={{ gap: 8 }}>
              <Text style={s.strong}>Product origin</Text>
              <Segment
                items={origins}
                value={draft.origin || "unknown"}
                onChange={(v) => {
                  if (!busy) change({ ...draft, origin: v === "unknown" ? undefined : v });
                }}
              />
              <Text style={s.caption}>Choose Unknown if the label is unclear.</Text>
            </View>
          )}
          <View style={{ gap: 10 }}>
            {panels.length > 0 && (
              <View style={s.between}>
                <Text style={s.strong}>
                  {panels.length} package photo{panels.length === 1 ? "" : "s"}
                </Text>
                <Text style={s.caption}>
                  {Math.ceil(panels.reduce((n, p) => n + p.byteLength, 0) / 1024)} kB
                </Text>
              </View>
            )}
            <Action
              label={online ? "Analyze and sync" : "Save on device"}
              icon={online ? "upload-cloud" : "save"}
              loading={busy}
              disabled={!panels.length}
              onPress={save}
            />
          </View>
        </>
      ) : (
        <Card>
          <Pill text={queueLabel(draft.state)} tone="pending" />
          <Text style={s.body}>
            {!online
              ? user === previewOwner
                ? "Saved on this device. Open History to see your photos."
                : "This inspection is saved. It will sync when you reconnect."
              : draft.error
                ? showError(new Error(draft.error))
                : "Analysis starts after your photos are received."}
          </Text>
          <Action label="Sync now" icon="refresh-cw" loading={syncing} disabled={!online} onPress={sync} />
          <Action label="New scan" tone="soft" icon="plus" onPress={newScan} />
        </Card>
      )}
    </>
  );
}

type DetailProps = {
  record: RecordDetail;
  editable: boolean;
  onChange: (id: string) => Promise<void>;
  onRetake: (id: string) => void;
  online: boolean;
};
const tones = {
  passed: "success",
  failed: "error",
  needs_review: "pending",
  not_applicable: "plain",
} as const;
export function Scorecard({ record, editable, onChange, onRetake, online }: DetailProps) {
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<Declaration>();
  const [reading, setReading] = useState("");
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<Outcome>("needs_review");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(record.revision);
  const feel = useFeedback();
  const panel = record.panels[active];
  const assessment = record.assessment;
  const analysisUnavailable = record.analysisState === "failed" && !!assessment?.provisional &&
    assessment.fields.every((field) => field.outcome === "needs_review" || field.outcome === "not_applicable");
  const busy = ["queued", "running", "waiting_upload"].includes(record.analysisState);
  const canEdit = editable && !busy && !saving && online;
  function select(f: Declaration) {
    setSelected(f);
    setRevision(record.revision);
    setReading(f.value || "");
    setReason("");
    setOutcome(f.outcome);
    setError("");
    const obs = f.observations.find((o) => o.box) || f.observations[0];
    const index = record.panels.findIndex((p) => p.id === obs?.panelId);
    if (index >= 0) setActive(index);
  }
  async function mutate(path: string, body: object) {
    if (!canEdit) return;
    setSaving(true);
    setError("");
    try {
      await api("/inspections/" + record.id + "/" + path, "POST", body);
      await onChange(record.id);
      setSelected(undefined);
      feel("success");
    } catch (err) {
      setError(showError(err));
      feel("error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <View style={{ gap: 7 }}>
        <Title
          text={record.product.name || "Package inspection"}
          detail={[record.product.manufacturer, record.product.netQuantity].filter(Boolean).join(" · ")}
        />
        <Text style={s.caption}>
          {dateLabel(record.date)} · {record.inspector}
        </Text>
        <Pill {...inspectionStatus(record.status, record.analysisState)} />
      </View>
      {!!error && !selected && <Notice text={error} close={() => setError("")} />}
      {record.panels.length || record.legacyImage ? (
        <RecordViewer record={record} index={active} select={setActive} />
      ) : (
        <Card>
          <Text style={s.body}>
            {busy ? "Waiting for package evidence…" : "Package evidence is unavailable."}
          </Text>
        </Card>
      )}
      {editable && panel && !busy && (
        <View style={s.row}>
          <Action
            label="Replace photo"
            icon="camera"
            style={s.grow}
            tone="white"
            disabled={saving}
            onPress={() => onRetake(panel.id)}
          />
          {panel.state === "failed" && (
            <Action
              label="Retry photo"
              icon="refresh-cw"
              disabled={!canEdit}
              onPress={() => mutate("retry", { panelIds: [panel.id] })}
            />
          )}
        </View>
      )}
      {busy && (
        <Card>
          <Text style={s.strong}>Analysis pending</Text>
          <Text style={s.caption}>You can leave this screen and reopen the inspection in History.</Text>
        </Card>
      )}
      {assessment && (
        <>
          <Card>
            <View style={s.between}>
              <View style={s.grow}>
                <Text style={s.heading}>Rule 6 scorecard</Text>
                <Text style={s.caption}>
                  {analysisUnavailable
                    ? "Analysis unavailable · readings need review"
                    : assessment.provisional
                    ? "Provisional · check missing readings"
                    : assessment.fields.length + " declarations"}
                </Text>
              </View>
              <Text style={[s.num, { fontSize: 28 }]}>
                {analysisUnavailable || assessment.score === null ? "—" : assessment.score + "%"}
              </Text>
            </View>
            <View style={[s.row, { flexWrap: "wrap", gap: 7 }]}>
              {(Object.keys(marks) as Outcome[]).map((k) => (
                <Pill key={k} tone={tones[k]} text={assessment.counts[k] + " " + marks[k]} />
              ))}
            </View>
            {assessment.fields.map((f) => (
              <Tap key={f.id} label={f.label + ", " + marks[f.outcome]} onPress={() => select(f)}>
                <View style={s.line} />
                <View style={[s.row, { paddingVertical: 12, gap: 9 }]}>
                  <Icon
                    name={
                      f.outcome === "passed"
                        ? "check-circle"
                        : f.outcome === "failed"
                          ? "x-circle"
                          : f.outcome === "needs_review"
                            ? "alert-circle"
                            : "minus-circle"
                    }
                    color={
                      { passed: c.green, failed: c.red, needs_review: c.rust, not_applicable: c.dim }[
                        f.outcome
                      ]
                    }
                    size={19}
                  />
                  <View style={[s.grow, { gap: 4 }]}>
                    <Text style={s.strong}>{f.label}</Text>
                    <Text style={s.caption}>{f.value || f.reason || marks[f.outcome]}</Text>
                  </View>
                  <Icon name="chevron-right" size={17} color={c.muted} />
                </View>
              </Tap>
            ))}
          </Card>
          {editable && record.status !== "completed" && (
            <Action
              label="Save inspection"
              icon="check"
              loading={saving}
              disabled={!canEdit}
              onPress={() => mutate("reviews", { revision: record.revision, finalize: true })}
            />
          )}
        </>
      )}
      <Action
        label="Open web report"
        icon="file-text"
        tone="white"
        disabled={!online}
        onPress={() =>
          void Linking.openURL(evidenceUrl("/inspection/" + record.id)).catch((err) =>
            setError(showError(err)),
          )
        }
      />
      {!!selected && (
        <Sheet
          title={selected.label}
          onClose={() => {
            if (!saving) {
              setSelected(undefined);
              setError("");
            }
          }}
        >
          <Pill text={marks[selected.outcome]} tone={tones[selected.outcome]} />
          <Text style={s.body}>{selected.reason || selected.value || "No reading available."}</Text>
          {selected.observations.length ? (
            <RecordViewer compact record={record} index={active} select={setActive} selected={selected.id} />
          ) : (
            <Text style={s.caption}>No image region was identified for this declaration.</Text>
          )}
          {selected.observations.map((o) => (
            <Tap
              key={o.id}
              label={o.text || "View source"}
              selected={panel?.id === o.panelId && o.text === reading}
              onPress={() => {
                if (editable) setReading(o.text);
                const i = record.panels.findIndex((p) => p.id === o.panelId);
                if (i >= 0) setActive(i);
              }}
              style={[s.card, { padding: 11, backgroundColor: panel?.id === o.panelId ? c.mint : c.white }]}
            >
              <Text style={s.small}>{record.panels.find((p) => p.id === o.panelId)?.label || "Source"}</Text>
              <Text style={s.body}>{o.text}</Text>
            </Tap>
          ))}
          {editable && (
            <>
              <Text style={s.strong}>Review outcome</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(Object.keys(marks) as Outcome[]).map((v) => (
                  <Action
                    key={v}
                    style={{ width: "48%" }}
                    label={marks[v]}
                    selected={outcome === v}
                    tone={outcome === v ? "primary" : "white"}
                    onPress={() => setOutcome(v)}
                  />
                ))}
              </View>
              <Input
                accessibilityLabel="Reviewed value"
                placeholder="Reviewed value"
                value={reading}
                onChangeText={setReading}
                multiline
              />
              <Input
                accessibilityLabel="Review reason"
                placeholder="Reason for this decision"
                value={reason}
                onChangeText={setReason}
                multiline
              />
              {!!error && <Notice text={error} />}
              <Action
                label="Save review"
                icon="check"
                disabled={!canEdit || !reason.trim()}
                loading={saving}
                onPress={() =>
                  mutate("reviews", {
                    revision,
                    field: selected.id,
                    outcome,
                    reason: reason.trim(),
                    value: reading || undefined,
                    observationId: selected.observations.find(
                      (o) => o.text === reading && o.panelId === panel?.id,
                    )?.id,
                  })
                }
              />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

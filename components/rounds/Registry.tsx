import React from "react";
import { ActivityIndicator, Alert, Linking, ScrollView, Text, View, TextInput } from "react-native";
import type { FieldRoute, Stop, Summary } from "../../services/rounds-api";
import type { Draft } from "../../services/rounds-outbox";
import { queueLabel } from "../../services/rounds-labels";
import {
  Action,
  Card,
  Disc,
  Empty,
  Icon,
  Item,
  Pill,
  Round,
  Section,
  Segment,
  Tap,
  Title,
  c,
  dateLabel,
  font,
  s,
} from "./Kit";
import { InspectionItem } from "./Overview";

type RegistryProps = {
  waiting: Draft[];
  online: boolean;
  search: string;
  setSearch: (v: string) => void;
  filter: string;
  setFilter: (v: string) => void;
  items: Summary[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  open: (id: string) => void;
  resume: (d: Draft) => void;
  discard: (d: Draft) => void;
  loading: boolean;
};
export function History({
  waiting,
  online,
  search,
  setSearch,
  filter,
  setFilter,
  items,
  total,
  page,
  setPage,
  open,
  resume,
  discard,
  loading,
}: RegistryProps) {
  const last = Math.ceil(total / 20);
  return (
    <>
      <Title text="History" detail={online ? undefined : "Saved work is available on this device."} />
      <View style={{ gap: 10 }}>
        <View style={[s.row, s.card, { paddingHorizontal: 13, minHeight: 49, borderRadius: 15 }]}>
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            accessibilityLabel="Search scans"
            style={[s.grow, s.body, { minHeight: 47, fontSize: 16, paddingVertical: 8 }]}
            placeholder="Search inspections"
            placeholderTextColor="#65796F"
            value={search}
            autoCapitalize="none"
            returnKeyType="search"
            onChangeText={setSearch}
          />
          {!!search && <Round ghost label="Clear search" icon="x" onPress={() => setSearch("")} />}
        </View>
        {filter === "violations" ? (
          <Action tone="white" icon="x" label="Clear open violations filter" onPress={() => setFilter("")} />
        ) : (
          <Segment
            value={filter}
            onChange={setFilter}
            items={[
              ["", "All"],
              ["completed", "Reviewed"],
              ["in-progress", "In progress"],
            ]}
          />
        )}
      </View>
      {!!waiting.length && (
        <View>
          <Section text="On this device" />
          <Card plain>
            {waiting.map((item, i) => (
              <React.Fragment key={item.operationId}>
                {i > 0 && <View style={s.line} />}
                <View style={[s.row, { paddingHorizontal: 14, paddingVertical: 8 }]}>
                  <Tap
                    label={
                      "Open " +
                      queueLabel(item.state) +
                      " inspection, " +
                      item.panels.length +
                      (item.panels.length === 1 ? " photo" : " photos")
                    }
                    onPress={() => resume(item)}
                    style={s.grow}
                  >
                    <View style={[s.row, { paddingVertical: 8 }]}>
                      <Disc
                        icon={item.state === "blocked" ? "alert-triangle" : "smartphone"}
                        bg="#FFF1CF"
                        color={c.rust}
                      />
                      <View style={s.grow}>
                        <Text style={s.strong}>{queueLabel(item.state)}</Text>
                        <Text style={s.caption}>
                          {item.location || dateLabel(item.createdAt, false)} · {item.panels.length} photo
                          {item.panels.length === 1 ? "" : "s"}
                        </Text>
                      </View>
                      <Icon name="chevron-right" size={18} />
                    </View>
                  </Tap>
                  {item.state === "draft" && (
                    <Round
                      ghost
                      icon="trash-2"
                      label="Discard draft"
                      color={c.red}
                      onPress={() =>
                        Alert.alert("Discard this draft?", "Its photos will be removed from this device.", [
                          { text: "Cancel", style: "cancel" },
                          { text: "Discard", style: "destructive", onPress: () => discard(item) },
                        ])
                      }
                    />
                  )}
                </View>
              </React.Fragment>
            ))}
          </Card>
        </View>
      )}
      <View style={{ gap: 5 }}>
        <View style={s.between}>
          <Section text="Past scans" />
          {loading ? (
            <ActivityIndicator color={c.action} />
          ) : (
            online && (
              <Text style={s.caption}>
                {total} {total === 1 ? "result" : "results"}
              </Text>
            )
          )}
        </View>
        {!online ? (
          <Empty
            icon="wifi-off"
            title="Offline"
            detail="Reconnect to search team history and open synchronized photos."
          />
        ) : items.length ? (
          <Card plain>
            {items.map((item, i) => (
              <InspectionItem
                row={item}
                key={item.id}
                last={i === items.length - 1}
                onPress={() => open(item.id)}
              />
            ))}
          </Card>
        ) : !loading ? (
          <Empty
            icon="archive"
            title={search || filter ? "No matches" : "No inspections yet"}
            detail={
              search || filter
                ? "Try another product or change the filter."
                : "Your synchronized packages will appear here."
            }
          />
        ) : null}
      </View>
      {online && last > 1 && (
        <View style={s.between}>
          <Round
            icon="chevron-left"
            label="Previous"
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}
          />
          <Text style={s.caption}>
            Page {page} of {last}
          </Text>
          <Round
            icon="chevron-right"
            label="Next"
            disabled={page >= last}
            onPress={() => setPage(page + 1)}
          />
        </View>
      )}
    </>
  );
}

export function Visits({
  online,
  routes,
  route,
  stop,
  setRoute,
  setStop,
  scan,
  open,
  complete,
  fail,
  loading,
}: {
  online: boolean;
  routes: FieldRoute[];
  route?: FieldRoute;
  stop?: Stop;
  setRoute: (id: string) => void;
  setStop: (id: string) => void;
  scan: (stop?: Stop) => void;
  open: (id: string) => void;
  complete: (s: Stop) => void;
  fail: () => void;
  loading: boolean;
}) {
  const done = route?.stops.filter((item) => item.visit?.completedAt).length ?? 0;
  if (stop) {
    const submitted = stop.visit?.inspections ?? [];
    const map = stop.latitude != null && stop.longitude != null;
    return (
      <>
        <Title text={stop.name} detail={stop.address} />
        <Card>
          <View style={s.between}>
            <Text style={s.strong}>Visit progress</Text>
            <Pill
              text={stop.visit?.completedAt ? "Complete" : stop.visit ? "In progress" : "Assigned"}
              tone={stop.visit?.completedAt ? "success" : "pending"}
            />
          </View>
          <Text style={s.body}>
            {submitted.length} submitted · {stop.expected} expected
          </Text>
          {map && (
            <>
              <Text selectable style={s.caption}>
                {stop.latitude}, {stop.longitude}
              </Text>
              <Action
                label="Directions"
                icon="navigation"
                tone="soft"
                onPress={() =>
                  void Linking.openURL(
                    "https://www.google.com/maps/dir/?api=1&destination=" +
                      encodeURIComponent(stop.latitude + "," + stop.longitude),
                  ).catch(fail)
                }
              />
            </>
          )}
        </Card>
        {!stop.visit?.completedAt && (
          <Action label="Scan at this stop" icon="camera" tone="gold" onPress={() => scan(stop)} />
        )}
        <View>
          <Section text="Submitted packages" />
          {submitted.length ? (
            <Card plain>
              {submitted.map((item, i) => (
                <Item
                  key={item.id}
                  icon="package"
                  title={item.product.name || "Package inspection"}
                  detail={
                    item.analysisState === "complete"
                      ? "Analysis complete"
                      : item.analysisState === "failed"
                        ? "Photo needs attention"
                        : "Analysis pending"
                  }
                  last={i === submitted.length - 1}
                  onPress={() => open(item.id)}
                />
              ))}
            </Card>
          ) : (
            <Text style={s.caption}>Packages appear here after they sync.</Text>
          )}
        </View>
        {stop.visit && !stop.visit.completedAt && (
          <Action
            label="Complete visit"
            icon="check"
            disabled={!online}
            onPress={() =>
              Alert.alert(
                "Complete this visit?",
                submitted.length + " of " + stop.expected + " packages submitted.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Complete", onPress: () => complete(stop) },
                ],
              )
            }
          />
        )}
      </>
    );
  }
  return (
    <>
      <Title
        text="Visits"
        detail={online ? "Assigned stops in route order" : "Last downloaded routes · offline"}
      />
      {loading && !route ? (
        <ActivityIndicator accessibilityLabel="Loading visits" color={c.action} />
      ) : !route ? (
        <Empty
          icon="map-pin"
          title="No assigned visits"
          detail={
            online
              ? "When a route is assigned, its stops will appear here. You can scan any package now."
              : "Go online to download assigned routes. You can still capture packages."
          }
        >
          <Action
            label="New scan"
            icon="camera"
            tone="gold"
            onPress={() => scan()}
            style={{ marginTop: 6, paddingHorizontal: 12 }}
          />
        </Empty>
      ) : (
        <>
          {routes.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {routes.map((item) => (
                <Action
                  label={item.name + " · " + dateLabel(item.date, false)}
                  selected={route.id === item.id}
                  tone={route.id === item.id ? "primary" : "white"}
                  onPress={() => setRoute(item.id)}
                  key={item.id}
                />
              ))}
            </ScrollView>
          )}
          <View style={{ padding: 20, backgroundColor: c.forest, borderRadius: 24, gap: 14 }}>
            <Text style={[s.small, { color: c.mint }]}>{dateLabel(route.date, false)}</Text>
            <Text style={{ fontFamily: font.display, fontSize: 29, color: c.white }}>{route.name}</Text>
            <View style={{ backgroundColor: "#FFFFFF35", height: 7, borderRadius: 5 }}>
              <View
                style={{
                  backgroundColor: c.gold,
                  height: 7,
                  borderRadius: 5,
                  width: ((100 * done) / Math.max(route.stops.length, 1) + "%") as `${number}%`,
                }}
              />
            </View>
            <Text style={[s.caption, { color: c.white }]}>
              {done} of {route.stops.length} stops complete
            </Text>
          </View>
          <View>
            <Section text="Assigned visits" />
            {!route.stops.length ? (
              <Text style={s.caption}>This route has no stops yet.</Text>
            ) : (
              <Card plain>
                {route.stops.map((item, i) => (
                  <Item
                    key={item.id}
                    title={item.name}
                    detail={
                      item.address +
                      " · " +
                      (item.visit?.completedAt
                        ? "Complete"
                        : (item.visit?.inspections.length ?? 0) + " of " + item.expected + " packages")
                    }
                    last={i === route.stops.length - 1}
                    leading={
                      <View
                        style={[
                          s.center,
                          {
                            borderRadius: 20,
                            backgroundColor: item.visit?.completedAt ? c.mint : c.soft,
                            height: 36,
                            width: 36,
                          },
                        ]}
                      >
                        {item.visit?.completedAt ? (
                          <Icon name="check" color={c.green} />
                        ) : (
                          <Text style={s.strong}>{item.ordinal + 1}</Text>
                        )}
                      </View>
                    }
                    onPress={() => setStop(item.id)}
                  />
                ))}
              </Card>
            )}
          </View>
        </>
      )}
    </>
  );
}

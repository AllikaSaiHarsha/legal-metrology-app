import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as Updates from "expo-updates";
import { Alert } from "react-native";
import { Scanner, Scorecard } from "../components/rounds/Scanner";
import { Home, Login, Profile, Settings } from "../components/rounds/Overview";
import { InteractionProvider, feedback } from "../components/rounds/Kit";
import { Dock } from "../components/rounds/Navigation";
import { clampView, fitted, Viewer } from "../components/rounds/Evidence";
import { api, loadEvidence } from "../services/rounds-api";
import { photoPreview } from "../services/rounds-outbox";

jest.mock("../services/rounds-api", () => ({
  api: jest.fn(),
  demoEnabled: false,
  evidenceUrl: (v) => v,
  loadEvidence: jest.fn(),
}));
jest.mock("../services/local-preview", () => ({ previewOwner: { id: "offline", teamId: "preview" } }));
jest.mock("../services/rounds-outbox", () => ({ photoPreview: jest.fn() }));
jest.mock("@expo/vector-icons/Feather", () => () => null);
jest.mock("expo-updates", () => ({
  isEnabled: true,
  get isEmbeddedLaunch() { return true; },
  updateId: "00000000-0000-4000-8000-000000a2bc34",
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Medium: "medium" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: require("react-native").View }));
const h = React.createElement;
const date = "2026-12-14T10:00:00Z";
const user = { id: "u", teamId: "t", name: "Jaya Menon", email: "jaya@field.test", role: "inspector" };
const front = { id: "front", label: "Front", byteLength: 456 },
  back = { id: "back", label: "Back", byteLength: 456 };
const press = (label) => fireEvent.press(screen.getByLabelText(label));
const draft = { operationId: "one", createdAt: date, panels: [front, back], state: "draft" };
const sync = { online: false, waiting: [draft], syncing: false, sync: jest.fn(), history: jest.fn() };
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());
jest.setTimeout(60000);

test("only a running OTA shows its identifier on Profile and sign-in", () => {
  const profile = () => h(Profile, { ...sync, user, visitCount: 0 });
  const { rerender, unmount } = render(profile());
  expect(screen.queryByText(/OTA active/)).toBeNull();
  jest.spyOn(Updates, "isEmbeddedLaunch", "get").mockReturnValue(false);
  rerender(profile());
  expect(screen.getByText("OTA active · A2BC34")).toBeTruthy();
  unmount();
  render(h(Login, { initialWorkspace: "", email: "", password: "", busy: false, error: "" }));
  expect(screen.getByText("OTA active · A2BC34")).toBeTruthy();
});

test("the dock keeps Profile active in Settings and respects the haptics switch", () => {
  const onSelect = jest.fn();
  const ui = (enabled) =>
    h(InteractionProvider, { haptics: enabled }, h(Dock, { screen: "Settings", pending: 1, onSelect }));
  const { rerender } = render(ui(true));
  expect(screen.getAllByRole("tab")).toHaveLength(5);
  expect(screen.getByLabelText("Profile").props.accessibilityState.selected).toBe(true);
  press("Scan");
  expect(onSelect).toHaveBeenCalledWith("Scan");
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  rerender(ui(false));
  press("History");
  expect(onSelect).toHaveBeenCalledWith("History");
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  feedback(true, "impact");
  feedback(true, "warning");
  feedback(true, "error");
  feedback(true, "success");
  feedback(false, "success");
  expect(Haptics.impactAsync).toHaveBeenCalledWith("medium");
  expect(Haptics.notificationAsync.mock.calls).toEqual([["warning"], ["error"], ["success"]]);
});

test("the rounded indicator follows tab changes without covering the raised Scan button", () => {
  const ui = (page) => h(Dock, { screen: page, pending: 1, onSelect: jest.fn() });
  const { rerender } = render(ui("Dashboard"));
  for (const page of ["Visits", "History", "Profile", "Settings", "Dashboard", "Scan", "History"]) {
    rerender(ui(page));
    const tab = screen.getByLabelText(page === "Settings" ? "Profile" : page);
    expect(tab.props.accessibilityState.selected).toBe(true);
    if (page === "Scan") {
      expect(screen.queryByTestId("active-tab-pill")).toBeNull();
      continue;
    }
    const pill = screen.getByTestId("active-tab-pill");
    expect(tab).toContainElement(pill);
    expect(pill).toHaveStyle({ borderRadius: 14, overflow: "hidden" });
    expect(pill.props.pointerEvents).toBe("none");
  }
});

test("recent inspections open the matching record and provisional scores stay hidden", () => {
  const openRecord = jest.fn(),
    openHistory = jest.fn(),
    scan = jest.fn();
  render(
    h(Home, {
      user,
      online: true,
      openRecord,
      openHistory,
      scan,
      waiting: 0,
      visitCount: 0,
      data: {
        recent: [
          { id: "a", date, product: "Black tea", status: "in-progress", score: 77 },
          { id: "b", date, product: "Coconut oil", status: "completed", score: 88 },
        ],
      },
    }),
  );
  expect(screen.queryByText("77%")).toBeNull();
  expect(screen.getByText(/88%/)).toBeTruthy();
  fireEvent.press(screen.getByText("Black tea"));
  expect(openRecord).toHaveBeenCalledWith("a");
  fireEvent.press(screen.getByText("See all"));
  expect(openHistory).toHaveBeenCalled();
  press("Camera");
  expect(scan).toHaveBeenCalled();
});

test("profile identifies its officer and settings preserve unrelated preferences", () => {
  const settings = jest.fn(),
    change = jest.fn(),
    signout = jest.fn();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const { unmount } = render(h(Profile, { ...sync, user, settings, signout, visitCount: 1 }));
  expect(screen.getByText("JM")).toBeTruthy();
  expect(screen.getByText(user.email)).toBeTruthy();
  press("Sign out");
  expect(signout).not.toHaveBeenCalled();
  expect(alert.mock.calls[0][1]).toContain("resume saved work");
  press("Settings");
  expect(settings).toHaveBeenCalled();
  const value = { haptics: true, sounds: false, saveToGallery: false };
  unmount();
  render(h(Settings, { ...sync, value, change }));
  for (const [label, key] of [
    ["Haptic feedback", "haptics"],
    ["Scan sounds", "sounds"],
    ["Save scans to gallery", "saveToGallery"],
  ]) {
    fireEvent(screen.getByLabelText(label), "valueChange", !value[key]);
    expect(change).toHaveBeenLastCalledWith({ ...value, [key]: !value[key] });
  }
  press("Sync now");
  expect(sync.sync).not.toHaveBeenCalled();
});

test("fit and zoom constrain a landscape photo inside a portrait viewer", () => {
  const frame = { width: 360, height: 640 },
    image = fitted(frame, { width: 2000, height: 1000 });
  expect(image).toEqual({ width: 360, height: 180 });
  expect(clampView(2, 900, 80, frame, image)).toEqual({ scale: 2, x: 180, y: 0 });
  expect(clampView(9, -900, 80, frame, image)).toEqual({ scale: 5, x: -720, y: 80 });
  expect(fitted(frame, { width: 0, height: 0 })).toEqual({ width: 0, height: 0 });
});

test("a reopened draft retries failed decryption, changes panels, retakes and saves offline", async () => {
  const pick = jest.fn(),
    save = jest.fn(),
    change = jest.fn(),
    remove = jest.fn();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  photoPreview
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValue("data:image/jpeg;base64,YQ==");
  render(h(Scanner, { user, draft, pick, save, change, remove, busy: false, online: false }));
  await screen.findByText("Photo unavailable");
  await act(async () => press("Retry preview"));
  expect(photoPreview).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText("Zoom photo").props.accessibilityState.disabled).toBe(false);
  await act(async () => press("Next photo"));
  await waitFor(() => expect(photoPreview).toHaveBeenLastCalledWith(user, draft, "back"));
  expect(screen.getByLabelText("Zoom photo").props.accessibilityState.disabled).toBe(false);
  press("Zoom photo");
  press("Zoom in");
  expect(screen.getByText(/150%/)).toBeTruthy();
  press("Fit photo");
  press("Close photo");
  press("Move up");
  expect(change).toHaveBeenCalledWith({ ...draft, panels: [back, front] });
  press("Retake");
  expect(pick).toHaveBeenCalledWith(true, "back");
  press("Replace from gallery");
  expect(pick).toHaveBeenCalledWith(false, "back");
  press("Remove");
  expect(remove).not.toHaveBeenCalled();
  alert.mock.calls[0][2][1].onPress();
  expect(remove).toHaveBeenCalledWith("back");
  press("Save on device");
  expect(save).toHaveBeenCalledTimes(1);
});
test("an unclear reading is never approved by opening its sheet, and a reason is required", async () => {
  const onChange = jest.fn();
  const field = {
    id: "mrp",
    label: "MRP",
    value: null,
    reason: "Unreadable",
    outcome: "needs_review",
    observations: [],
  };
  const record = {
    id: "record",
    revision: 7,
    date,
    inspector: user.name,
    status: "in-progress",
    product: { name: "Tea" },
    panels: [],
    analysisState: "complete",
    assessment: {
      fields: [field],
      score: null,
      provisional: true,
      counts: { needs_review: 1, passed: 0, failed: 0, not_applicable: 0 },
    },
  };
  const { rerender } = render(h(Scorecard, { record, editable: true, onChange, online: true }));
  press("MRP, Needs review");
  expect(screen.getByLabelText("Needs review").props.accessibilityState.selected).toBe(true);
  expect(screen.getByText(/No image region/)).toBeTruthy();
  press("Save review");
  expect(api).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText("Review reason"), "Panel blurred");
  await act(async () => press("Save review"));
  expect(api).toHaveBeenCalledWith(
    "/inspections/record/reviews",
    "POST",
    expect.objectContaining({ revision: 7, outcome: "needs_review", reason: "Panel blurred" }),
  );
  expect(onChange).toHaveBeenCalledWith("record");
  rerender(h(Scorecard, { record, editable: false, online: true }));
  press("MRP, Needs review");
  expect(screen.queryByLabelText("Save review")).toBeNull();
});

test("private photo retry and switching panels discard stale downloads", async () => {
  let late;
  const panel = (id) => h(Viewer, { id, label: id, uri: "/uploads/" + id + ".jpg", privatePhoto: true });
  loadEvidence.mockRejectedValueOnce(new Error("offline"))
    .mockReturnValueOnce(new Promise(resolve => { late = resolve; }))
    .mockResolvedValueOnce("data:image/jpeg;base64,Yg==");
  const { rerender } = render(panel("Front"));
  await waitFor(() => expect(screen.getByText("Photo unavailable")).toBeTruthy());
  press("Retry preview");
  expect(loadEvidence).toHaveBeenCalledTimes(2);
  rerender(panel("Back"));
  expect(loadEvidence.mock.calls[1][1].aborted).toBe(true);
  await act(async () => late("data:image/jpeg;base64,YQ=="));
  expect(screen.getByLabelText("Zoom photo")).toBeEnabled();
  expect(screen.queryByText("Photo unavailable")).toBeNull();
  expect(loadEvidence.mock.calls[2][0]).toBe("/uploads/Back.jpg");
});

test("a technical processing failure is distinct from a zero compliance result", () => {
  const record = {
    id: "record", date, inspector: user.name, status: "in-progress", product: { name: "Tea" },
    panels: [], analysisState: "failed",
    assessment: {
      fields: [{ id: "mrp", label: "MRP", outcome: "needs_review", observations: [] }],
      score: 0, provisional: true, counts: { needs_review: 1, passed: 0, failed: 0, not_applicable: 0 },
    },
  };
  const ui = (record) => h(Scorecard, { record, editable: false, online: true });
  const { rerender } = render(ui(record));
  expect(screen.getByText(/Analysis unavailable/)).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
  rerender(ui({ ...record, analysisState: "complete", assessment: {
    ...record.assessment, provisional: false, counts: { needs_review: 0, passed: 0, failed: 1, not_applicable: 0 },
    fields: [{ ...record.assessment.fields[0], outcome: "failed" }],
  }}));
  expect(screen.getByText("0%")).toBeTruthy();
});

test("changing the preview workspace clears the typed password before signing in", () => {
  const signIn = jest.fn(), setPassword = jest.fn();
  const ui = (password) => h(Login, {
    initialWorkspace: "", email: "officer@example.invalid", password, setPassword, setEmail: jest.fn(),
    signIn, busy: false, error: "",
  });
  const { rerender } = render(ui("fixture"));
  expect(screen.getByLabelText("Sign in")).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText("Workspace address"), "vm.private.example.org");
  expect(setPassword).toHaveBeenCalledWith("");
  rerender(ui(""));
  expect(screen.getByLabelText("Sign in")).toBeDisabled();
  rerender(ui("new fixture"));
  press("Sign in");
  expect(signIn).toHaveBeenCalledWith(false, "vm.private.example.org");
});

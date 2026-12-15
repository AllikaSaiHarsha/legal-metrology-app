import { fromByteArray } from "base64-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const origin = process.env.EXPO_PUBLIC_WEB_API_URL?.replace(/\/$/, "") || "http://localhost:3000";
export const apiRoot = origin + "/api/v2";
export type Officer = { id: string; teamId: string; name: string | null; email: string | null; role: string };
type Tokens = { accessToken: string; refreshToken: string; accessExpiresAt: string };
type Session = Tokens & { user: Officer };
export type Box = { x: number; y: number; width: number; height: number };
export type Outcome = "passed"|"failed"|"needs_review"|"not_applicable";
export type Observation = { id: string; panelId: string; text: string; box: Box | null };
export type Declaration = { id: string; label: string; reason: string; value: string | null; outcome: Outcome; observations: Observation[] };
export type Assessment = { score: number | null; version: string; provisional: boolean; fields: Declaration[]; counts: Record<Outcome, number> };
export type RecordDetail = {
 id: string; ownerId: string | null; revision: number; inspector: string; date: string; location: string; status: string; analysisState: string;
 product: {name: string; manufacturer: string; mrp: number | null; netQuantity: string};
 assessment: Assessment | null;
 legacyImage?: string | null;
 panels: { id: string; label: string; url: string | null; state: string; result?: {width?: number; height?: number} }[];
};
export type Summary = { id: string; date: string; status: string; product: { name: string; manufacturer?:string }; inspector?: string; location?:string; analysisState: string; complianceScore: number | null };
export type Stop = { id: string; name: string; address: string; ordinal: number; expected: number; latitude: number | null; longitude: number | null;
 visit: { id: string; completedAt: string | null; inspections: {id: string; analysisState: string; product: {name: string}}[] } | null };
export type FieldRoute = { id: string; name: string; date: string; revision: number; stops: Stop[] };
export type Dashboard = {total: number; complianceRate: number | null; openFlags: number; pending: number; uploads: number; delayed: number; reviewed?:number; recent: {id:string; product:string; date:string; inspector?:string; status?:string; score?:number|null}[]};
const sessionKey = "rounds-v1-session";
let session: Session | null = null;
let refreshWork: Promise<void> | undefined;
let generation = 0;
const listeners = new Set<() => void>();

export function onSessionExpired(listener: () => void) {
 listeners.add(listener);
 return () => { listeners.delete(listener); };
}

function changeAccount() {
 generation++;
 refreshWork = undefined;
}
function invalidSession() {
 return new ApiError(401, "Sign in again to resume syncing.");
}

export class ApiError extends Error {
 constructor(readonly status: number, message: string) { super(message); }
}

async function raw<T>(path: string, method: string, body?: unknown, accessToken?: string): Promise<T> {
 const response = await fetch(apiRoot + path, { method, headers: { "Accept": "application/json",
   ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
   ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
  body: body === undefined ? undefined : JSON.stringify(body) });
 const data = await response.json().catch(() => ({}));
 if (!response.ok) throw new ApiError(response.status, data.error || "The server could not complete the request.");
 return data;
}

export async function restore() {
 if (Platform.OS !== "web") {
  const saved = await SecureStore.getItemAsync(sessionKey);
  if (saved && !session) session = JSON.parse(saved);
 }
 return session?.user || null;
}
async function save(sessionValue: Session | null) {
 session = sessionValue;
 if (Platform.OS === "web") return;
 if (sessionValue) await SecureStore.setItemAsync(sessionKey, JSON.stringify(sessionValue));
 else await SecureStore.deleteItemAsync(sessionKey);
}
export async function login(email: string, password: string) {
 const next = await raw<Session>("/auth/mobile/login", "POST", { email, password });
 changeAccount();
 await save(next);
 return next.user;
}
export async function logout() {
 const old = session;
 changeAccount();
 await save(null);
 if (old) await raw("/auth/mobile/logout", "POST", { refreshToken: old.refreshToken }).catch(() => undefined);
}
async function refresh() {
 if (!session) throw new ApiError(401, "Sign in to continue");
 if (!refreshWork) {
  const current = session;
  const version = generation;
  refreshWork = raw<Tokens>("/auth/mobile/refresh", "POST", { refreshToken: current.refreshToken })
   .then(value => session && version === generation && session.refreshToken === current.refreshToken
     ? save({ ...session, ...value }) : undefined)
   .catch(async error => {
     if (error instanceof ApiError && error.status === 401 && version === generation) {
       changeAccount();
       const cleared = save(null);
       listeners.forEach(listener => listener());
       await cleared;
     }
     throw error;
   })
   .finally(() => { if (version === generation) refreshWork = undefined; });
 }
 await refreshWork;
}
async function authenticated<T>(request: (token: string) => Promise<T>): Promise<T> {
 if (!session) throw new ApiError(401, "Sign in to continue");
 const version = generation;
 if (new Date(session.accessExpiresAt).getTime() - Date.now() < 10000) await refresh();
 if (version !== generation || !session) throw invalidSession();
 const key = session.accessToken;
 try {
  const result = await request(key);
  if (version !== generation) throw invalidSession();
  return result;
 } catch (error) {
  if (version !== generation || !(error instanceof ApiError) || error.status !== 401) throw error;
  if (session?.accessToken === key) await refresh();
  if (version !== generation || !session) throw invalidSession();
  const result = await request(session.accessToken);
  if (version !== generation) throw invalidSession();
  return result;
 }
}

export function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
 return authenticated(token => raw<T>(path, method, body, token));
}

// Use the same authenticated transport as inspection details. Native image loaders
// can drop authorization headers and cannot participate in session renewal.
export function loadEvidence(path: string, signal?: AbortSignal): Promise<string> {
 if (!/^\/api\/v2\/inspections\/[\w-]+\/evidence\/[\w-]+$/.test(path) &&
     !/^\/uploads\/[\w.-]+$/.test(path)) {
  return Promise.reject(new ApiError(400, "Invalid evidence path"));
 }
 return authenticated(async token => {
  const response = await fetch(origin + path, {
   headers: { Authorization: "Bearer " + token, Accept: "image/jpeg, image/png, image/webp" },
   signal, redirect: "error", cache: "no-store",
  });
  if (!response.ok) throw new ApiError(response.status, "Cannot load this photo.");
  const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!mime || !["image/jpeg", "image/png", "image/webp"].includes(mime)) {
   throw new ApiError(415, "Unsupported photo format.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new ApiError(422, "Photo is empty.");
  return "data:" + mime + ";base64," + fromByteArray(bytes);
 });
}

// Refresh identity on reconnect, foreground and explicit refresh. Offline work
// is keyed to the original officer and team, independently of the display name.
export async function refreshOfficer() {
 const version = generation;
 const profile = await api<Officer>("/me");
 if (!session || version !== generation) throw invalidSession();
 const old = session.user;
 if (profile.id !== old.id || profile.teamId !== old.teamId) throw invalidSession();
 if (profile.name === old.name && profile.email === old.email && profile.role === old.role) return old;
 await save({ ...session, user: profile });
 if (version !== generation) throw invalidSession();
 return profile;
}
export const account = () => session?.user;
export const evidenceUrl = (path: string) => origin + path;
export const demoEnabled = process.env.EXPO_PUBLIC_ROUNDS_DEMO === "1";

export async function demoLogin() {
 if (!demoEnabled) throw new ApiError(403, "Demo is unavailable");
 const next = await raw<Session>("/auth/mobile/demo", "POST", {});
 changeAccount();
 await save(next);
 return next.user;
}

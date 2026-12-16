import * as SQLite from "expo-sqlite";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { File, Directory, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { account, api, ApiError, FieldRoute, Officer } from "./rounds-api";

type Manifest = { id: string; label: string; mime: string; sha256: string; byteLength: number };
export type QueueState = "draft"|"saved"|"uploading"|"received"|"blocked";
export type Draft = { operationId: string; createdAt: string; stopId?: string; location?: string;
 replacement?: {inspectionId:string;panelId:string};
 origin?: "applicable"|"not_applicable"; panels: Manifest[]; state: QueueState; serverId?: string; retryAt?: number; attempts?: number; error?: string };
type QueueRow = { operationId: string; payload: string };
const webDrafts = new Map<string, Draft>();
const webFiles = new Map<string, Uint8Array<ArrayBuffer>>();
let database: Promise<SQLite.SQLiteDatabase> | undefined;
const keyCache = new Map<string, Promise<Crypto.AESEncryptionKey>>();

function db() {
 database ??= SQLite.openDatabaseAsync("rounds.db").then(async database => {
  await database.execAsync("PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS drafts (owner TEXT, operationId TEXT, payload TEXT, PRIMARY KEY(owner, operationId)); CREATE TABLE IF NOT EXISTS route_cache (owner TEXT PRIMARY KEY, payload TEXT);");
  return database;
 });
 return database;
}
const ownerKey = (user: Officer) => user.workspace
 ? JSON.stringify([user.workspace, user.teamId, user.id])
 : user.teamId + "." + user.id;
function signedIn(user: Officer) {
 const current = account();
 return !!current && ownerKey(current) === ownerKey(user);
}
function requireOfficer(user: Officer) {
 if (!signedIn(user)) throw new ApiError(401, "Sign in to resume syncing");
}
function key(user: Officer) {
 const owner = ownerKey(user);
 let cached = keyCache.get(owner);
 if (!cached) {
  cached = (async () => {
   const label = "rounds-aes." + await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, owner);
   const saved = await SecureStore.getItemAsync(label);
   if (saved) return Crypto.AESEncryptionKey.import(saved, "hex");
   const next = await Crypto.AESEncryptionKey.generate();
   await SecureStore.setItemAsync(label, await next.encoded("hex"), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
   return next;
  })();
  keyCache.set(owner, cached);
  void cached.catch(() => keyCache.delete(owner));
 }
 return cached;
}
async function photo(user: Officer, operationId: string, panelId: string) {
 const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, ownerKey(user));
 const directory = new Directory(Paths.document, "rounds", digest, operationId);
 directory.create({ intermediates: true, idempotent: true });
 return new File(directory, panelId + ".sealed");
}
async function seal(user: Officer, bytes: Uint8Array<ArrayBuffer>) {
 return await (await Crypto.aesEncryptAsync(bytes, await key(user))).combined();
}
async function unseal(user: Officer, bytes: Uint8Array<ArrayBuffer>) {
 return await Crypto.aesDecryptAsync(Crypto.AESSealedData.fromCombined(bytes), await key(user));
}
const toHex = (value: ArrayBuffer) => Array.from(new Uint8Array(value), b => b.toString(16).padStart(2, "0")).join("");
const formKey = (user: Officer, operationId: string) => ownerKey(user) + ":" + operationId;

export async function saveDraft(user: Officer, draft: Draft) {
 if (Platform.OS === "web") { webDrafts.set(formKey(user, draft.operationId), draft); return; }
 const payload = JSON.stringify(Array.from(await seal(user, new TextEncoder().encode(JSON.stringify(draft)))));
 await (await db()).runAsync("INSERT INTO drafts(owner,operationId,payload) VALUES(?,?,?) ON CONFLICT(owner,operationId) DO UPDATE SET payload=excluded.payload",
  ownerKey(user), draft.operationId, payload);
}
export async function drafts(user: Officer) {
 if (Platform.OS === "web") return Array.from(webDrafts).filter(([key]) => key.startsWith(ownerKey(user) + ":")).map(([,v]) => v);
 const rows = await (await db()).getAllAsync<QueueRow>("SELECT operationId,payload FROM drafts WHERE owner=? ORDER BY rowid DESC", ownerKey(user));
 return Promise.all(rows.map(async row => JSON.parse(new TextDecoder().decode(await unseal(user, Uint8Array.from(JSON.parse(row.payload))))) as Draft));
}
export async function capture(user: Officer, draft: Draft, uri: string, mime: string, label: string) {
 if (draft.state !== "draft") throw new Error("This inspection was already queued.");
 const keyId = Crypto.randomUUID();
 const bytes = Platform.OS === "web" ? new Uint8Array(await (await fetch(uri)).arrayBuffer()) : await new File(uri).bytes();
 if (bytes.byteLength < 1 || bytes.byteLength > 16 * 1024 * 1024) throw new Error("Choose a photo under 16 MB.");
 const sha256 = toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
 const next = { ...draft, panels: [...draft.panels, { id: keyId, label, mime, sha256, byteLength: bytes.byteLength }] };
 if (Platform.OS === "web") webFiles.set(formKey(user, draft.operationId) + ":" + keyId, bytes);
 else {
  const target = await photo(user, draft.operationId, keyId);
  target.write(await seal(user, bytes));
 }
 await saveDraft(user, next);
 return next;
}
export async function readPhoto(user: Officer, draft: Draft, panelId: string) {
 if (Platform.OS === "web") {
  const bytes = webFiles.get(formKey(user, draft.operationId) + ":" + panelId);
  if (!bytes) throw new Error("This browser photo is unavailable.");
  return bytes;
 }
 return unseal(user, await (await photo(user, draft.operationId, panelId)).bytes());
}
// Request Base64 directly from Expo Crypto. Avoid allocating a JS array per pixel
// and keep decrypted evidence out of the public gallery and the file cache.
export async function photoPreview(user:Officer,draft:Draft,id:string) {
 const panel=draft.panels.find(p=>p.id===id);
 if(!panel)throw new Error("This photo is no longer attached.");
 if(Platform.OS==="web"){
  const bytes=await readPhoto(user,draft,id);
  let data="";
  for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return "data:"+panel.mime+";base64,"+btoa(data);
 }
 const file=await photo(user,draft.operationId,id);
 const sealed=Crypto.AESSealedData.fromCombined(await file.bytes());
 const base64=await Crypto.aesDecryptAsync(sealed,await key(user),{output:"base64"});
 return "data:"+panel.mime+";base64,"+base64;
}
export async function deletePhoto(user: Officer, draft: Draft, panelId: string) {
 if (Platform.OS === "web") webFiles.delete(formKey(user, draft.operationId) + ":" + panelId);
 else {
  const file = await photo(user, draft.operationId, panelId);
  if (file.exists) file.delete();
 }
}
export async function discardDraft(user: Officer, draft: Draft) {
 if (Platform.OS === "web") webDrafts.delete(formKey(user, draft.operationId));
 else await (await db()).runAsync("DELETE FROM drafts WHERE owner=? AND operationId=?", ownerKey(user), draft.operationId);
 await Promise.all(draft.panels.map(panel => deletePhoto(user, draft, panel.id)));
}
type Upload = {id: string; uploaded: boolean; url: string; headers: Record<string, string>};
async function send(user: Officer, draft: Draft) {
 requireOfficer(user);
 if(draft.replacement){
  const {inspectionId,panelId}=draft.replacement;
  const path="/inspections/"+inspectionId+"/replace/"+panelId;
  const panel=draft.panels[0];
  const existing=await api<{analysisState:string;panels:{id:string;state:string}[]}>("/inspections/"+inspectionId);
  if(!existing.panels.some(p=>p.id===panel.id)){
   const upload=await api<Upload>(path,"POST",{panel});
   if(!upload.uploaded){
    const bytes=await readPhoto(user,draft,panel.id);
    requireOfficer(user);
    const sent=await fetch(upload.url,{method:"PUT",redirect:"error",headers:upload.headers,body:bytes.buffer as ArrayBuffer});
    if(!sent.ok&&sent.status!==412)throw new Error("Replacement upload failed. Retry to resume.");
   }
   requireOfficer(user);
   await api(path,"POST",{commitId:panel.id});
  }
  await saveDraft(user,{...draft,serverId:inspectionId,state:"received",error:undefined});
  await deletePhoto(user,draft,panel.id).catch(()=>undefined);
  return;
 }
 let visitId: string | undefined;
 requireOfficer(user);
 if (draft.stopId) visitId = (await api<{id: string}>("/visits", "POST", { stopId: draft.stopId })).id;
 const row = await api<{id: string; receipt: unknown}>("/inspections", "POST", {
   operationId: draft.operationId, capturedAt: draft.createdAt, visitId, location: draft.location,
   applicability: draft.origin ? { country_of_origin: draft.origin } : {},
 });
 if (!row.receipt) {
  const { uploads } = await api<{uploads: Upload[]}>("/inspections/" + row.id + "/panels", "POST", { panels: draft.panels });
  for (const upload of uploads) {
   if (upload.uploaded) continue;
   requireOfficer(user);
   const bytes = await readPhoto(user, draft, upload.id);
   requireOfficer(user);
   const response = await fetch(upload.url, { method: "PUT", redirect: "error", headers: upload.headers, body: bytes.buffer as ArrayBuffer });
   if (!response.ok && response.status !== 412) throw new Error("Could not upload the photo. Retry to resume.");
  }
  requireOfficer(user);
  await api("/inspections/" + row.id + "/commit", "POST", {});
 }
 await saveDraft(user, { ...draft, serverId: row.id, state: "received", error: undefined });
 await Promise.allSettled(draft.panels.map(panel => deletePhoto(user, draft, panel.id)));
}
const activeSync = new Map<string, Promise<void>>();
export async function flush(user: Officer, manual = false) {
 const owner = ownerKey(user);
 const running = activeSync.get(owner);
 if (running) return running;
 const promise = (async () => {
  const pending = await drafts(user);
  for (const draft of pending) {
   if (!signedIn(user)) break;
   if (draft.state === "draft" || draft.state === "received" || (!manual && ((draft.retryAt ?? 0) > Date.now() || draft.state === "blocked"))) continue;
   await saveDraft(user, { ...draft, state: "uploading" });
   try { await send(user, draft); }
   catch (error) {
    const permanent = error instanceof ApiError && [403,404,409,413,415].includes(error.status);
    const attempts = (draft.attempts || 0) + 1;
    await saveDraft(user, { ...draft, attempts, state: permanent ? "blocked" : "saved",
     retryAt: Date.now() + Math.min(300000, 2000 * 2 ** attempts),
     error: error instanceof Error ? error.message : "Cannot reach the server." });
   }
  }
 })().finally(() => activeSync.delete(owner));
 activeSync.set(owner, promise);
 return promise;
}
export async function cacheRoutes(user: Officer, routes: FieldRoute[]) {
 if (Platform.OS === "web") return;
 const payload = JSON.stringify(Array.from(await seal(user, new TextEncoder().encode(JSON.stringify(routes)))));
 await (await db()).runAsync("INSERT INTO route_cache(owner,payload) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET payload=excluded.payload", ownerKey(user), payload);
}
export async function readRoutes(user: Officer): Promise<FieldRoute[]> {
 if (Platform.OS === "web") return [];
 const row = await (await db()).getFirstAsync<{payload: string}>("SELECT payload FROM route_cache WHERE owner=?", ownerKey(user));
 return row ? JSON.parse(new TextDecoder().decode(await unseal(user, Uint8Array.from(JSON.parse(row.payload))))) : [];
}

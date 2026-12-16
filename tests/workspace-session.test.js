import { restore, login, logout, api, account } from "../services/rounds-api";
import * as SecureStore from "expo-secure-store";

const saved = new Map();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock("../services/workspace", () => ({
  ...jest.requireActual("../services/workspace"), isPreview: true, configuredOrigin: "",
}));
const fields = {id:"field",teamId:"same",name:"Officer",email:"officer@example.invalid",role:"inspector"};
const session={user:fields,accessToken:"fixture",refreshToken:"refresh",accessExpiresAt:new Date(Date.now()+60000).toISOString()};
const value = (body) => ({ok:true,status:200,json:async()=>body});
beforeEach(()=>{
 saved.clear();
 SecureStore.getItemAsync.mockImplementation(async k=>saved.get(k));
 SecureStore.setItemAsync.mockImplementation(async (k,v)=>saved.set(k,v));
 SecureStore.deleteItemAsync.mockImplementation(async k=>saved.delete(k));
 global.fetch=jest.fn();
});
afterEach(async()=>{global.fetch.mockResolvedValue(value({}));await logout();});

test("session and sign-out use the selected HTTPS origin",async()=>{
 global.fetch.mockResolvedValueOnce(value(session)).mockResolvedValueOnce(value(fields)).mockResolvedValueOnce(value({}));
 const user=await login(fields.email,"fixture","vm.forest.example.org");
 expect(user.workspace).toBe("https://vm.forest.example.org");
 await api("/me");
 await expect(login(fields.email,"fixture","other.forest.example.org")).rejects.toMatchObject({status:409});
 await logout();
 expect(global.fetch.mock.calls.map(c=>c[0])).toEqual(["auth/mobile/login","me","auth/mobile/logout"].map(path=>"https://vm.forest.example.org/api/v2/"+path));
 expect(global.fetch.mock.calls.every(c=>c[1].redirect==="error")).toBe(true);
});

test("restoration never forwards an old token to a different host", async()=>{
 saved.set("rounds-selected-workspace","https://new.blue.example.org");
 for (const old of [session, {...session,origin:"https://old.blue.example.org"}]) {
   saved.set("rounds-v1-session",JSON.stringify(old));
   expect(await restore()).toBeNull();
   expect(account()).toBeUndefined();
   await expect(api("/me")).rejects.toMatchObject({status:401});
 }
 expect(global.fetch).not.toHaveBeenCalled();
});

test("a stored private session can restore before the background task runs", async()=>{
 const origin="https://vm.forest.example.org";
 saved.set("rounds-selected-workspace",origin);
 saved.set("rounds-v1-session",JSON.stringify({...session,user:{...fields,workspace:origin},origin}));
 expect((await restore()).workspace).toBe(origin);
 global.fetch.mockResolvedValueOnce(value(fields));
 await api("/me");
 expect(global.fetch.mock.calls[0][0]).toBe(origin+"/api/v2/me");
});

test("a loading page during a cold start cannot replace the saved session",async()=>{
 global.fetch.mockResolvedValueOnce({ok:true,status:200,json:async()=>{throw new SyntaxError("HTML");}});
 await expect(login(fields.email,"fixture","sleeping.onrender.com")).rejects.toMatchObject({status:503});
 expect(saved.has("rounds-v1-session")).toBe(false);
});

test("only the isolated preview uses the Rounds update stream",()=>{
 const configure=require("../app.config.js");
 const config=require("../app.json").expo;
 const env=process.env;
 try{
  process.env={...env,EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW:"0"};
  expect(configure({config})).toBe(config);
  process.env.EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW="1";
  process.env.EXPO_PUBLIC_ROUNDS_DEMO="0";
  const preview=configure({config});
  expect(preview.updates.enabled).toBe(true);
  expect(preview.updates.requestHeaders["expo-channel-name"]).toBe("rounds-preview");
  expect(preview.runtimeVersion).toMatch(/^rounds-preview-/);
  expect(preview.android.package).toBe("com.legalmetrology.roundspreview");
  expect(config.android.package).toBe("com.legalmetrology.app");
  process.env.ROUNDS_CHECK_PRODUCTION="1";
  expect(()=>configure({config})).toThrow();
 }finally{process.env=env;}
});

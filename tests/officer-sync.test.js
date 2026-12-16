import { account, api, loadEvidence, login, logout, onSessionExpired, refreshOfficer } from "../services/rounds-api";

jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));
jest.mock("../services/workspace", () => ({
  ...jest.requireActual("../services/workspace"), configuredOrigin: "https://field.example.org",
}));
const officer = { workspace: "https://field.example.org", id: "a", teamId: "team", name: "Name", email: "a@example.invalid", role: "inspector" };
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
const credentials = (user = officer) => response({user, accessToken: user.id, refreshToken: "refresh-" + user.id,
  accessExpiresAt: new Date(Date.now() + 60000).toISOString()});
beforeEach(async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(credentials());
  await login(officer.email, "fixture");
});
afterEach(async () => {
  global.fetch.mockResolvedValue(response({}));
  await logout();
});

test("a web admin edit updates the signed-in officer while preserving team identity", async () => {
  global.fetch.mockResolvedValueOnce(response({...officer, name:"Updated", role:"admin"}));
  expect((await refreshOfficer()).name).toBe("Updated");
  expect(account().role).toBe("admin");
  expect(global.fetch.mock.calls[1][0]).toMatch(/\/api\/v2\/me$/);
  expect(global.fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer a");
});
test("an offline profile refresh keeps the encrypted workspace accessible", async () => {
  global.fetch.mockRejectedValueOnce(new Error("offline"));
  await expect(refreshOfficer()).rejects.toThrow("offline");
  expect(account()).toEqual(officer);
});
test("a revoked refresh token clears only the mobile session and requests sign-in", async () => {
  const expired = jest.fn();
  const unsubscribe=onSessionExpired(expired);
  global.fetch.mockResolvedValue(response({},401));
  await expect(refreshOfficer()).rejects.toMatchObject({status:401});
  expect(account()).toBeUndefined();
  expect(expired).toHaveBeenCalledTimes(1);
  unsubscribe();
});
test("a pending request cannot retry under a different officer", async () => {
  let finish;
  global.fetch.mockReturnValueOnce(new Promise(r => { finish=r; }));
  const request = api("/routes");
  global.fetch.mockResolvedValueOnce(credentials({...officer,id:"b"}));
  await login("b@example.invalid","fixture");
  finish(response({},401));
  await expect(request).rejects.toMatchObject({status:401});
  expect(account().id).toBe("b");
  expect(global.fetch).toHaveBeenCalledTimes(3);
});

const path = "/api/v2/inspections/record/evidence/front";
const picture = () => ({
  ok: true,
  headers: { get: () => "image/jpeg" },
  arrayBuffer: async () => new Uint8Array([255, 216, 255, 217]).buffer,
});

test("evidence uses a renewed session after a 401 and keeps bytes out of URLs", async () => {
  global.fetch.mockResolvedValueOnce(response({}, 401))
    .mockResolvedValueOnce(credentials({ ...officer, id: "renewed" }))
    .mockResolvedValueOnce(picture());
  expect(await loadEvidence(path)).toBe("data:image/jpeg;base64,/9j/2Q==");
  const [, first, refresh, retry] = global.fetch.mock.calls;
  expect(first[0].endsWith(path)).toBe(true);
  expect(first[1].headers.Authorization).toBe("Bearer a");
  expect(refresh[0]).toMatch(/\/auth\/mobile\/refresh$/);
  expect(retry[0]).toBe(first[0]);
  expect(retry[1].headers.Authorization).toBe("Bearer renewed");
  expect(retry[1].cache).toBe("no-store");
});

test("an officer change invalidates an in-flight photo", async () => {
  let finish;
  global.fetch.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const pending = loadEvidence(path);
  global.fetch.mockResolvedValueOnce(credentials({ ...officer, id: "other" }));
  await login("other@example.invalid", "fixture");
  finish(picture());
  await expect(pending).rejects.toMatchObject({ status: 401 });
});

test("rejects foreign photo URLs and non-image responses", async () => {
  await expect(loadEvidence("https://example.invalid" + path)).rejects.toMatchObject({ status: 400 });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  global.fetch.mockResolvedValueOnce({ ...picture(), headers: { get: () => "text/html" } });
  await expect(loadEvidence("/uploads/old.jpg")).rejects.toMatchObject({ status: 415 });
});

import { account, api, login, logout, onSessionExpired, refreshOfficer } from "../services/rounds-api";

jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));
const officer = { id: "a", teamId: "team", name: "Name", email: "a@example.invalid", role: "inspector" };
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

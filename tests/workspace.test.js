import { workspaceOrigin } from "../services/workspace";

test("the preview and release use HTTPS domains or canonical public IPv4", () => {
  expect(workspaceOrigin("Rounds.myserver.org/", true)).toBe("https://rounds.myserver.org");
  expect(workspaceOrigin("129.154.25.16", true)).toBe("https://129.154.25.16");
  for (const preview of [true, false]) {
    expect(workspaceOrigin("https://rounds-test.onrender.com", preview)).toBe("https://rounds-test.onrender.com");
    expect(workspaceOrigin("https://rounds.myserver.org", preview)).toBe("https://rounds.myserver.org");
    expect(workspaceOrigin("https://129.154.25.16/", preview)).toBe("https://129.154.25.16");
  }
  expect(workspaceOrigin("http://127.0.0.1:4321", true)).toBe("http://127.0.0.1:4321");
});

test.each(["", "http://rounds.myserver.org", "https://host.org/api", "https://user@host.org",
  "https://host.org?key=a", "https://host.org#test", "https://x.y.onrender.com", "http://test.onrender.com", "https://a..org", "https://foo.local",
  "https://127.0.0.1", "https://host.org:8443", "http://10.0.0.3:3000", "https://192.168.0.5",
  "https://169.254.169.254", "https://100.64.0.1", "https://10.1.2.3", "https://172.16.0.8",
  "https://0x7f000001", "https://127.1", "https://012.0.0.1", "https://999.0.0.8", "https://[::1]"])(
  "rejects an unsafe or malformed remote address %s", address => {
    for (const preview of [false, true]) expect(() => workspaceOrigin(address, preview)).toThrow();
  });

test("a release never falls back to local or missing configuration", () => {
  for (const input of ["", "http://127.0.0.1:3000", "http://localhost:3000", "https://onrender.com"]) {
    expect(() => workspaceOrigin(input,false)).toThrow();
  }
});

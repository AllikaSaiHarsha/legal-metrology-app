import { workspaceOrigin } from "../services/workspace";

test("a preview accepts the Tailscale device name with or without HTTPS", () => {
  for (const address of ["rounds.blue.ts.net", "https://rounds.blue.ts.net/", "ROUNDS.blue.ts.net"]) {
    expect(workspaceOrigin(address, true)).toBe("https://rounds.blue.ts.net");
  }
  expect(workspaceOrigin("http://127.0.0.1:4321", true)).toBe("http://127.0.0.1:4321");
  expect(workspaceOrigin("https://web.example.org", false)).toBe("https://web.example.org");
});

test.each(["", "http://host.tail.ts.net", "https://host.tail.ts.net/api", "https://host.tail.ts.net@other.tail.ts.net",
  "https://host.tail.ts.net?key=a", "https://host.tail.ts.net.bad.org", "https://foo.vercel.app",
  "https://127.0.0.1", "https://host.tail.ts.net:8443", "http://10.0.0.3:3000"])(
  "preview rejects a non-workspace address %s", address => {
    expect(() => workspaceOrigin(address,true)).toThrow();
  });

test("a release never falls back to local or missing configuration", () => {
  for (const input of ["", "http://127.0.0.1:3000", "http://localhost:3000", "https://old.onrender.com"]) {
    expect(() => workspaceOrigin(input,false)).toThrow();
  }
});

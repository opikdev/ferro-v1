import { describe, expect, it } from "vite-plus/test";

import { isSameOrigin } from "./renderer-origin.ts";

describe("isSameOrigin", () => {
  it("matches the app scheme, which Node gives a null origin", () => {
    expect(isSameOrigin("app://ferro/index.html", "app://ferro")).toBe(true);
    expect(isSameOrigin("app://ferro/", "app://ferro")).toBe(true);
  });

  it("matches the dev server with its port", () => {
    expect(isSameOrigin("http://localhost:5733/", "http://localhost:5733")).toBe(true);
    expect(isSameOrigin("http://localhost:5734/", "http://localhost:5733")).toBe(false);
  });

  it("refuses other hosts, schemes and missing or malformed urls", () => {
    expect(isSameOrigin("app://evil/index.html", "app://ferro")).toBe(false);
    expect(isSameOrigin("file:///index.html", "app://ferro")).toBe(false);
    expect(isSameOrigin("https://ferro/", "app://ferro")).toBe(false);
    expect(isSameOrigin(undefined, "app://ferro")).toBe(false);
    expect(isSameOrigin("not a url", "app://ferro")).toBe(false);
  });
});

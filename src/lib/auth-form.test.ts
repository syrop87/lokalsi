import { describe, it, expect } from "vitest";

import { readCredentials } from "@/lib/auth-form";

const ENDPOINT = "http://localhost/api/auth/signin";

function post(body: BodyInit, headers?: HeadersInit): Request {
  return new Request(ENDPOINT, { method: "POST", body, headers });
}

describe("readCredentials", () => {
  it("returns email and password from a URL-encoded form body", async () => {
    const body = new URLSearchParams({ email: "jan@example.com", password: "sekret123" });

    await expect(readCredentials(post(body))).resolves.toEqual({
      email: "jan@example.com",
      password: "sekret123",
    });
  });

  it("returns email and password from a multipart FormData body", async () => {
    const body = new FormData();
    body.set("email", "jan@example.com");
    body.set("password", "sekret123");

    await expect(readCredentials(post(body))).resolves.toEqual({
      email: "jan@example.com",
      password: "sekret123",
    });
  });

  it("returns null when the body is JSON, not a form", async () => {
    const body = JSON.stringify({ email: "jan@example.com", password: "sekret123" });

    await expect(readCredentials(post(body, { "Content-Type": "application/json" }))).resolves.toBeNull();
  });

  it("returns null when the password field is missing", async () => {
    const body = new URLSearchParams({ email: "jan@example.com" });

    await expect(readCredentials(post(body))).resolves.toBeNull();
  });

  it("returns null when the password is a file entry, not a string", async () => {
    const body = new FormData();
    body.set("email", "jan@example.com");
    body.set("password", new Blob(["sekret123"], { type: "text/plain" }), "password.txt");

    await expect(readCredentials(post(body))).resolves.toBeNull();
  });

  it("returns null when the password is empty", async () => {
    const body = new URLSearchParams({ email: "jan@example.com", password: "" });

    await expect(readCredentials(post(body))).resolves.toBeNull();
  });

  // Pinning current behaviour (auth-form.ts:20,24), not an external spec.
  it("pins current behaviour: trims a space-padded email and leaves the password unchanged", async () => {
    const body = new URLSearchParams({ email: "  jan@example.com  ", password: "  sekret123  " });

    await expect(readCredentials(post(body))).resolves.toEqual({
      email: "jan@example.com",
      password: "  sekret123  ",
    });
  });

  // Pinning current behaviour (auth-form.ts:20), not an external spec.
  it("pins current behaviour: returns null for a whitespace-only email", async () => {
    const body = new URLSearchParams({ email: "   ", password: "sekret123" });

    await expect(readCredentials(post(body))).resolves.toBeNull();
  });
});

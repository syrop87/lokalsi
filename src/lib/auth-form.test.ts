import { describe, it, expect } from "vitest";

import { readCredentials, readSignIn, readSignUp } from "@/lib/auth-form";
import { DISPLAY_NAME_MAX } from "@/lib/display-name";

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

const SIGNUP_ENDPOINT = "http://localhost/api/auth/signup";

function postSignUp(fields: Record<string, string>): Request {
  return new Request(SIGNUP_ENDPOINT, { method: "POST", body: new URLSearchParams(fields) });
}

describe("readSignUp", () => {
  const credentials = { email: "jan@example.com", password: "sekret123" };

  it("returns credentials and the trimmed display name", async () => {
    await expect(readSignUp(postSignUp({ ...credentials, display_name: "  Ania  " }))).resolves.toEqual({
      ...credentials,
      displayName: "Ania",
    });
  });

  it("returns null when the display name is missing", async () => {
    await expect(readSignUp(postSignUp(credentials))).resolves.toBeNull();
  });

  it("returns null when the display name is blank", async () => {
    await expect(readSignUp(postSignUp({ ...credentials, display_name: "   " }))).resolves.toBeNull();
  });

  it("returns null when the display name contains @", async () => {
    await expect(readSignUp(postSignUp({ ...credentials, display_name: "ania@x.pl" }))).resolves.toBeNull();
  });

  it("returns null when the display name is too long", async () => {
    await expect(
      readSignUp(postSignUp({ ...credentials, display_name: "a".repeat(DISPLAY_NAME_MAX + 1) })),
    ).resolves.toBeNull();
  });

  it("returns null when a credential is missing even with a valid name", async () => {
    await expect(readSignUp(postSignUp({ email: "jan@example.com", display_name: "Ania" }))).resolves.toBeNull();
  });

  it("returns null when the body is JSON, not a form", async () => {
    const request = new Request(SIGNUP_ENDPOINT, {
      method: "POST",
      body: JSON.stringify({ ...credentials, display_name: "Ania" }),
      headers: { "Content-Type": "application/json" },
    });

    await expect(readSignUp(request)).resolves.toBeNull();
  });
});

describe("readSignIn", () => {
  const credentials = { email: "jan@example.com", password: "sekret123" };

  it("returns credentials and a safe next path", async () => {
    const body = new URLSearchParams({ ...credentials, next: "/wydarzenia/abc" });

    await expect(readSignIn(post(body))).resolves.toEqual({ credentials, next: "/wydarzenia/abc" });
  });

  it("falls back to / when next is missing", async () => {
    await expect(readSignIn(post(new URLSearchParams(credentials)))).resolves.toEqual({ credentials, next: "/" });
  });

  it("falls back to / when next points to another site", async () => {
    const body = new URLSearchParams({ ...credentials, next: "//evil.example" });

    await expect(readSignIn(post(body))).resolves.toEqual({ credentials, next: "/" });
  });

  it("keeps next when credentials are missing", async () => {
    const body = new URLSearchParams({ email: "jan@example.com", next: "/wydarzenia/abc" });

    await expect(readSignIn(post(body))).resolves.toEqual({ credentials: null, next: "/wydarzenia/abc" });
  });
});

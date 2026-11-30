import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  isPrivateOrReservedIp,
  maskPhoneNumber,
  normalizePhoneNumber,
  redactSensitiveData,
  safeEqual,
  signMetaHubSignature,
  signWebhookPayload,
  validateOutboundUrl,
} from "../src/utils/crypto.js";
import { validateMediaBuffer } from "../src/infrastructure/storage.js";

describe("Cryptography, SSRF Protection, and Hygiene Utilities", () => {
  it("encrypts and decrypts secrets with AES-256-GCM and rejects tampering", () => {
    const plaintext = JSON.stringify({ accessToken: "EAA_top_secret_token", wabaId: "12345" });
    const encrypted = encryptSecret(plaintext);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain("EAA_top_secret_token");
    expect(decryptSecret(encrypted)).toBe(plaintext);

    // Flip last hex char of ciphertext -> GCM authTag check must fail
    const tampered =
      encrypted.slice(0, -1) + (encrypted.endsWith("a") ? "b" : "a");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("generates HMAC-SHA256 webhook signatures and compares in constant time", () => {
    const sig1 = signWebhookPayload("whsec_abc", 1700000000, '{"hello":"world"}');
    const sig2 = signWebhookPayload("whsec_abc", 1700000000, '{"hello":"world"}');
    const metaSig = signMetaHubSignature("whsec_abc", '{"hello":"world"}');

    expect(sig1).toMatch(/^t=1700000000,v1=[a-f0-9]{64}$/);
    expect(metaSig).toMatch(/^sha256=[a-f0-9]{64}$/);
    expect(safeEqual(sig1, sig2)).toBe(true);
    expect(safeEqual(sig1, sig1 + "x")).toBe(false);
  });

  it("identifies private, loopback, link-local metadata, and reserved IPs", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.12.4")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true); // Cloud metadata
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
  });

  it("blocks SSRF target URLs including localhost, cloud metadata, and embedded creds", async () => {
    const blocked = [
      "http://127.0.0.1:4000/hook",
      "http://localhost:3000/hook",
      "http://169.254.169.254/latest/meta-data",
      "http://10.20.30.40/internal",
      "https://user:pass@example.com/hook",
      "file:///etc/passwd",
      "ftp://example.com/file",
    ];

    for (const url of blocked) {
      const res = await validateOutboundUrl(url, { allowLocalhost: false, requireHttpsInProd: false });
      expect(res.valid, `Expected ${url} to be blocked`).toBe(false);
    }

    const ok = await validateOutboundUrl("https://93.184.216.34/webhook", {
      allowLocalhost: false,
      requireHttpsInProd: true,
    });
    expect(ok.valid).toBe(true);
  });

  it("normalizes E.164 phone numbers and masks numbers safely", () => {
    expect(normalizePhoneNumber("+91 98765-43210")).toBe("919876543210");
    expect(normalizePhoneNumber("919876543210:12@s.whatsapp.net")).toBe("919876543210");
    expect(normalizePhoneNumber("12345")).toBeNull();
    expect(normalizePhoneNumber("not-a-phone")).toBeNull();
    expect(maskPhoneNumber("919876543210")).toBe("91********10");
  });

  it("redacts sensitive headers, keys, and tokens recursively", () => {
    const sanitized = redactSensitiveData({
      authorization: "Bearer hl_live_secret_12345",
      apiKey: "hl_live_secret_67890",
      nested: {
        token: "eyJhbGciOi...",
        safeField: "keep-me",
      },
    }) as Record<string, unknown>;

    expect(sanitized.authorization).toBe("[REDACTED]");
    expect(sanitized.apiKey).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).token).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).safeField).toBe("keep-me");
  });

  it("validates media MIME types and binary file signatures", () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const info = validateMediaBuffer(validPng, "image/png; charset=binary");
    expect(info.mimeType).toBe("image/png");
    expect(info.category).toBe("image");
    expect(info.sha256).toHaveLength(64);

    // Spoofed PNG payload should fail signature validation
    expect(() => validateMediaBuffer(Buffer.from("<html>xss</html>"), "image/png")).toThrow(
      /signature/i
    );
    expect(() => validateMediaBuffer(Buffer.from("abc"), "application/x-executable")).toThrow(
      /Unsupported media MIME/i
    );
  });
});

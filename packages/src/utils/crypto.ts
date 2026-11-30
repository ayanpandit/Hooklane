import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { config } from "../config/env.js";

const AES_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getDerivedAesKey(): Buffer {
  return crypto.createHash("sha256").update(config.encryptionKey).digest();
}

/**
 * Encrypts sensitive payloads (Baileys session keys, Meta tokens, webhook secrets)
 * using AES-256-GCM authenticated encryption.
 */
export function encryptSecret(plaintext: string): string {
  const key = getDerivedAesKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM encrypted strings produced by encryptSecret.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted payload format.");
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const key = getDerivedAesKey();
  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs a webhook payload using HMAC-SHA256.
 * Format: t=<unixTimestampSeconds>,v1=<hexSignature>
 */
export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  const signedPayload = `${timestampSec}.${rawBody}`;
  const hmac = crypto.createHmac("sha256", secret).update(signedPayload).digest("hex");
  return `t=${timestampSec},v1=${hmac}`;
}

export function signMetaHubSignature(secret: string, rawBody: string): string {
  const hmac = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${hmac}`;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback, link-local,
 * unspecified, multicast, or cloud metadata range (SSRF prevention).
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.startsWith("::ffff:") ? ip.slice(7) : ip;

  if (net.isIPv4(normalized)) {
    const octets = normalized.split(".").map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8 (this network)
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / AWS/GCP metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // Unique local fc00::/7
    if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
      return true; // Link-local fe80::/10
    }
    if (lower.startsWith("ff")) return true; // Multicast
    return false;
  }

  return true;
}

export interface SsrfValidationResult {
  valid: boolean;
  url?: URL;
  resolvedIps?: string[];
  error?: string;
}

/**
 * Validates outbound URLs (webhooks and media links) against SSRF attacks.
 * Blocks internal networks, loopback addresses, metadata endpoints, embedded credentials,
 * and non-HTTP(S) schemes. Resolves DNS to mitigate DNS-rebinding attacks.
 */
export async function validateOutboundUrl(
  rawUrl: string,
  options: { allowLocalhost?: boolean; requireHttpsInProd?: boolean } = {}
): Promise<SsrfValidationResult> {
  const allowLocalhost = options.allowLocalhost ?? config.allowLocalhostWebhooks;
  const requireHttps = options.requireHttpsInProd ?? config.isProduction;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: "Invalid URL syntax." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, error: "Only HTTP and HTTPS protocols are permitted." };
  }

  if (requireHttps && parsed.protocol !== "https:") {
    return { valid: false, error: "HTTPS is required in production." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "Embedded URL credentials are not allowed." };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    return { valid: false, error: "URL must contain a valid hostname." };
  }

  if (
    !allowLocalhost &&
    (hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal"))
  ) {
    return { valid: false, error: "Internal or localhost URLs are blocked by SSRF policy." };
  }

  if (net.isIP(hostname)) {
    if (!allowLocalhost && isPrivateOrReservedIp(hostname)) {
      return { valid: false, error: "Private, loopback, or metadata IP addresses are blocked by SSRF policy." };
    }
    return { valid: true, url: parsed, resolvedIps: [hostname] };
  }

  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!records.length) {
      return { valid: false, error: "Hostname did not resolve to any IP address." };
    }
    const resolvedIps = records.map((r) => r.address);
    if (!allowLocalhost) {
      for (const ip of resolvedIps) {
        if (isPrivateOrReservedIp(ip)) {
          return {
            valid: false,
            error: "Target hostname resolves to a restricted private or loopback IP address.",
          };
        }
      }
    }
    return { valid: true, url: parsed, resolvedIps };
  } catch {
    return { valid: false, error: "Unable to resolve target hostname DNS." };
  }
}

const SENSITIVE_KEY_PATTERN = /^(authorization|cookie|set-cookie|token|access_token|secret|password|api_?key|x-api-key|encryptedConfig|encryptedSecret|encryptedValue)$/i;

/**
 * Recursively strips/redacts sensitive credentials and secrets before persisting audit logs.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    if (value.startsWith("hl_live_") || value.startsWith("whsec_") || value.startsWith("Bearer ")) {
      return `${value.slice(0, 12)}...[REDACTED]`;
    }
    return value.length > 500 ? `${value.slice(0, 500)}...[TRUNCATED]` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Normalizes a WhatsApp recipient / sender phone string into digits-only E.164 format (without leading +).
 * Returns null if the number fails E.164 bounds (7-15 digits).
 */
export function normalizePhoneNumber(input: string): string | null {
  if (!input || typeof input !== "string") return null;
  // Strip WhatsApp JID suffix if passed (e.g. "919876543210:12@s.whatsapp.net" -> "919876543210")
  const beforeAt = input.split("@")[0];
  const beforeColon = beforeAt.split(":")[0];
  const digits = beforeColon.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return digits;
}

export function maskPhoneNumber(waId: string): string {
  if (waId.length <= 4) return "****";
  return `${waId.slice(0, 2)}${"*".repeat(waId.length - 4)}${waId.slice(-2)}`;
}

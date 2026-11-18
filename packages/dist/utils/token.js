import jwt from "jsonwebtoken";
import crypto from "crypto";
import { config } from "../config/env.js";
export function generateSecureToken() {
    return crypto.randomBytes(32).toString("hex");
}
export function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}
export function parseExpiryToMs(expiry) {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match)
        return 7 * 24 * 60 * 60 * 1000;
    const val = parseInt(match[1], 10);
    const unit = match[2];
    switch (unit) {
        case "s": return val * 1000;
        case "m": return val * 60 * 1000;
        case "h": return val * 60 * 60 * 1000;
        case "d": return val * 24 * 60 * 60 * 1000;
        default: return 7 * 24 * 60 * 60 * 1000;
    }
}
export function signSessionToken(payload) {
    return jwt.sign(payload, config.jwtSecret, {
        expiresIn: config.sessionExpiry,
    });
}
export function verifySessionToken(token) {
    try {
        return jwt.verify(token, config.jwtSecret);
    }
    catch {
        return null;
    }
}

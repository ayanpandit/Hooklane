import "dotenv/config";
import path from "node:path";
const isProduction = process.env.NODE_ENV === "production";
if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET === "hooklane_jwt_secret_default_key")) {
    throw new Error("CRITICAL SECURITY ERROR: JWT_SECRET must be set to a strong random value in production.");
}
if (isProduction && !process.env.ENCRYPTION_KEY) {
    console.warn("[Hooklane Config Warning] ENCRYPTION_KEY is not explicitly set; deriving encryption key from JWT_SECRET. Set a dedicated ENCRYPTION_KEY in production.");
}
export const config = {
    nodeEnv: process.env.NODE_ENV || "development",
    isProduction,
    port: Number(process.env.PORT) || 4000,
    databaseUrl: process.env.DATABASE_URL || "",
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
    jwtSecret: process.env.JWT_SECRET || "hooklane_jwt_secret_default_key",
    encryptionKey: process.env.ENCRYPTION_KEY ||
        process.env.JWT_SECRET ||
        "hooklane_dev_encryption_key_change_in_prod",
    sessionExpiry: process.env.SESSION_EXPIRY || "7d",
    emailVerificationExpiryHours: Number(process.env.EMAIL_VERIFICATION_EXPIRY_HOURS) || 24,
    passwordResetExpiryHours: Number(process.env.PASSWORD_RESET_EXPIRY_HOURS) || 1,
    brevoApiKey: process.env.BREVO_API_KEY || "your_brevo_api_key",
    brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || "your_brevo_sender_email",
    // Redis & Queue Infrastructure
    redisUrl: process.env.REDIS_URL || "redis://127.0.0.1:6379",
    // Media Object Storage Infrastructure
    mediaStorageDir: process.env.MEDIA_STORAGE_DIR
        ? path.resolve(process.env.MEDIA_STORAGE_DIR)
        : path.resolve(process.cwd(), "storage", "media"),
    maxMediaSizeBytes: Number(process.env.MAX_MEDIA_SIZE_BYTES) || 16 * 1024 * 1024, // 16 MB
    // Webhook Delivery Configuration
    webhookTimeoutMs: Number(process.env.WEBHOOK_TIMEOUT_MS) || 10_000,
    webhookMaxAttempts: Number(process.env.WEBHOOK_MAX_ATTEMPTS) || 5,
    allowLocalhostWebhooks: !isProduction && process.env.ALLOW_LOCALHOST_WEBHOOKS === "true",
    // WhatsApp Provider Configuration
    baileysEnabled: process.env.BAILEYS_ENABLED !== "false",
    metaGraphVersion: process.env.META_GRAPH_VERSION || "v21.0",
};

import "dotenv/config";
export const config = {
    port: Number(process.env.PORT) || 4000,
    databaseUrl: process.env.DATABASE_URL || "",
    corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
    jwtSecret: process.env.JWT_SECRET || "hooklane_jwt_secret_default_key",
    sessionExpiry: process.env.SESSION_EXPIRY || "7d",
    emailVerificationExpiryHours: Number(process.env.EMAIL_VERIFICATION_EXPIRY_HOURS) || 24,
    passwordResetExpiryHours: Number(process.env.PASSWORD_RESET_EXPIRY_HOURS) || 1,
    brevoApiKey: process.env.BREVO_API_KEY || "your_brevo_api_key",
    brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || "your_brevo_verified_sender_email",
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
};

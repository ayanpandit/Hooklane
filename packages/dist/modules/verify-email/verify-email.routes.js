import { verifyEmailHandler } from "./verify-email.controller.js";
export async function verifyEmailRoutes(fastify) {
    fastify.post("/verify-email", verifyEmailHandler);
    fastify.get("/verify-email", verifyEmailHandler);
}

import { resetPasswordHandler } from "./reset-password.controller.js";
export async function resetPasswordRoutes(fastify) {
    fastify.post("/reset-password", resetPasswordHandler);
}

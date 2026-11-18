import { forgotPasswordHandler } from "./forgot-password.controller.js";
export async function forgotPasswordRoutes(fastify) {
    fastify.post("/forgot-password", forgotPasswordHandler);
}

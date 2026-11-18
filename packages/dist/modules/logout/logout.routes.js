import { logoutHandler } from "./logout.controller.js";
export async function logoutRoutes(fastify) {
    fastify.post("/logout", logoutHandler);
}

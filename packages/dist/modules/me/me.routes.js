import { meHandler } from "./me.controller.js";
import { authenticate } from "../../middleware/auth.js";
export async function meRoutes(fastify) {
    fastify.get("/me", { preHandler: [authenticate] }, meHandler);
}

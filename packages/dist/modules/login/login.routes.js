import { loginHandler } from "./login.controller.js";
export async function loginRoutes(fastify) {
    fastify.post("/login", loginHandler);
}

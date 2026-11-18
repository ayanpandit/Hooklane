import { signupHandler } from "./signup.controller.js";
export async function signupRoutes(fastify) {
    fastify.post("/signup", signupHandler);
}

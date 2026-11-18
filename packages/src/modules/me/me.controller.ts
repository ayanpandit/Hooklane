import { FastifyRequest, FastifyReply } from "fastify";

export async function meHandler(request: FastifyRequest, reply: FastifyReply) {
  return reply.status(200).send({
    success: true,
    data: {
      user: request.user,
    },
  });
}

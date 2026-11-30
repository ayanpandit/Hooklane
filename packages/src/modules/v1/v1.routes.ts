import { FastifyInstance } from "fastify";
import { authenticateApiKey } from "../../middleware/apiKeyAuth.js";
import { WhatsAppCompatSendPayload } from "../../services/simulator/simulator.service.js";
import {
  getCompatMediaHandler,
  getCompatMessageStatusHandler,
  getPhoneProfileHandler,
  sendCompatMessageHandler,
  uploadCompatMediaHandler,
} from "./v1.controller.js";

export async function v1CompatRoutes(fastify: FastifyInstance) {
  fastify.get<{ Params: { phoneNumberId: string } }>(
    "/:phoneNumberId",
    { preHandler: [authenticateApiKey("messages:read")] },
    getPhoneProfileHandler
  );

  fastify.post<{ Params: { phoneNumberId: string }; Body: WhatsAppCompatSendPayload }>(
    "/:phoneNumberId/messages",
    { preHandler: [authenticateApiKey("messages:send")] },
    sendCompatMessageHandler
  );

  fastify.get<{ Params: { phoneNumberId: string; messageId: string } }>(
    "/:phoneNumberId/messages/:messageId",
    { preHandler: [authenticateApiKey("messages:read")] },
    getCompatMessageStatusHandler
  );

  fastify.post<{ Params: { phoneNumberId: string } }>(
    "/:phoneNumberId/media",
    { preHandler: [authenticateApiKey("media:write")] },
    uploadCompatMediaHandler
  );

  fastify.get<{ Params: { mediaId: string } }>(
    "/media/:mediaId",
    { preHandler: [authenticateApiKey("media:read")] },
    getCompatMediaHandler
  );
}

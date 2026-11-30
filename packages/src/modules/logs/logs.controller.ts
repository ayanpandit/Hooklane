import { FastifyRequest, FastifyReply } from "fastify";
import { formatDashboardError } from "../../utils/errors.js";
import { loggingService } from "../../services/logs/logging.service.js";

interface ProjectParams {
  projectId: string;
}

export async function listApiLogsHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Querystring: { page?: string; limit?: string; statusCode?: string; method?: string };
  }>,
  reply: FastifyReply
) {
  try {
    const q = request.query || {};
    const result = await loggingService.listApiLogs(request.params.projectId, {
      page: q.page ? Number(q.page) : undefined,
      limit: q.limit ? Number(q.limit) : undefined,
      statusCode: q.statusCode ? Number(q.statusCode) : undefined,
      method: q.method,
    });
    return reply.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function listEventLogsHandler(
  request: FastifyRequest<{
    Params: ProjectParams;
    Querystring: { page?: string; limit?: string; eventType?: string };
  }>,
  reply: FastifyReply
) {
  try {
    const q = request.query || {};
    const result = await loggingService.listDomainEvents(request.params.projectId, {
      page: q.page ? Number(q.page) : undefined,
      limit: q.limit ? Number(q.limit) : undefined,
      eventType: q.eventType,
    });
    return reply.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

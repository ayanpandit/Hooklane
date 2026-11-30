import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../config/prisma.js";
import { formatDashboardError } from "../../utils/errors.js";
import { policyService, PolicyUpdateInput } from "../../services/policy/policy.service.js";

interface ProjectParams {
  projectId: string;
}

export async function getPolicyHandler(
  request: FastifyRequest<{ Params: ProjectParams }>,
  reply: FastifyReply
) {
  try {
    const projectId = request.params.projectId;
    const policy = await policyService.ensurePolicy(projectId);

    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);

    const [todayOutboundCount, totalMessagesCount] = await Promise.all([
      prisma.message.count({
        where: { projectId, direction: "OUTBOUND", createdAt: { gte: startOfUtcDay } },
      }),
      prisma.message.count({ where: { projectId } }),
    ]);

    return reply.status(200).send({
      success: true,
      data: {
        policy,
        usage: {
          todayOutboundCount,
          totalMessagesCount,
          dailyQuotaRemaining: Math.max(0, policy.dailyMessageQuota - todayOutboundCount),
        },
      },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function updatePolicyHandler(
  request: FastifyRequest<{ Params: ProjectParams; Body: PolicyUpdateInput }>,
  reply: FastifyReply
) {
  try {
    const policy = await policyService.updatePolicy(
      request.params.projectId,
      request.body || {}
    );
    return reply.status(200).send({
      success: true,
      message: "Messaging policy updated.",
      data: { policy },
    });
  } catch (err) {
    const formatted = formatDashboardError(err);
    return reply.status(formatted.statusCode).send(formatted.body);
  }
}

export async function meHandler(request, reply) {
    return reply.status(200).send({
        success: true,
        data: {
            user: request.user,
        },
    });
}

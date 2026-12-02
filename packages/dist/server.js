import { config } from "./config/env.js";
import { closeRedis } from "./config/redis.js";
import { prisma } from "./config/prisma.js";
import { queueManager } from "./infrastructure/queue.js";
import { connectionService } from "./services/connection/connection.service.js";
import { createApp } from "./app.js";
async function start() {
    const app = await createApp({ logger: true, startBackground: true });
    const shutdown = async (signal) => {
        app.log.info(`Received ${signal}. Gracefully shutting down Hooklane backend...`);
        try {
            await connectionService.shutdownAll();
            await queueManager.shutdown();
            await closeRedis();
            await app.close();
            await prisma.$disconnect();
            process.exit(0);
        }
        catch (err) {
            app.log.error(err, "Error during shutdown");
            process.exit(1);
        }
    };
    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
    try {
        await app.listen({ port: config.port, host: "0.0.0.0" });
        await connectionService.startMaintenance();
        console.log(`Hooklane Backend running on http://localhost:${config.port}`);
        console.log(`CORS allowlist origin: ${config.frontendUrl}`);
        console.log(`Queue mode: ${queueManager.getStatus().mode}`);
    }
    catch (err) {
        app.log.error(err);
        process.exit(1);
    }
}
start();

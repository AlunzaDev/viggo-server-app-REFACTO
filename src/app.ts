import { envs } from "./config";
import { AppRoutes } from "./presentation/routes/routes";
import { Server } from "./presentation/server";
import { logger } from "./config/plugins/logger.plugin";

process.on("unhandledRejection", (reason) => {
    logger.error("[UNHANDLED REJECTION]", reason);
    process.exit(1);
});

process.on("uncaughtException", (error) => {
    logger.error("[UNCAUGHT EXCEPTION]", error);
    process.exit(1);
});

const bootstrap = async () => {
const server = new Server({
  host: envs.HOST,
  port: envs.PORT,
  publicPath: envs.PUBLIC_PATH,
  routes: AppRoutes.routes,
});

    await server.start();
};

bootstrap().catch((error) => {
    logger.error("[STARTUP ERROR]", error);
    process.exit(1);
});

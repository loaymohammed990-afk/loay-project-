import { createApp } from "./app";
void createApp()
  .then((app) => {
    app.enableShutdownHooks();
    return app.listen(Number(process.env.PORT || 3000), "0.0.0.0");
  })
  .catch(() => {
    console.error(
      "API startup failed. Verify server configuration and MongoDB connectivity.",
    );
    process.exitCode = 1;
  });

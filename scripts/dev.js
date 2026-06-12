import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";

const isWindows = process.platform === "win32";
const children = [];

function findFreePort(preferred) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        resolve(findFreePort(preferred + 1));
      } else {
        reject(error);
      }
    });
    server.listen(preferred, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function getLanAddress() {
  const interfaces = os.networkInterfaces();
  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses || []) {
      if (address.family === "IPv4" && !address.internal) {
        return address.address;
      }
    }
  }
  return "localhost";
}

const apiPort = await findFreePort(Number(process.env.PORT) || 3000);
const clientPort = await findFreePort(5173);
const lanHost = process.env.DEV_HOST || getLanAddress();
const socketUrl = `http://${lanHost}:${apiPort}`;

console.log(`Dev API local: http://localhost:${apiPort}`);
console.log(`Dev API network: ${socketUrl}`);
console.log(`Dev client local: http://localhost:${clientPort}`);
console.log(`Dev client network: http://${lanHost}:${clientPort}`);

children.push(
  spawn("npm run dev:server", {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, PORT: String(apiPort), HOST: "0.0.0.0" },
  }),
);

children.push(
  spawn(`npm run dev:client -- --port ${clientPort} --strictPort`, {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, VITE_SOCKET_URL: socketUrl },
  }),
);

function shutdown(signal) {
  for (const child of children) {
    if (child.killed) continue;
    if (isWindows) {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill(signal);
    }
  }
  process.exit(signal === "SIGINT" ? 0 : 1);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

for (const child of children) {
  child.on("exit", (code) => {
    if (code && code !== 0) shutdown("SIGTERM");
  });
}

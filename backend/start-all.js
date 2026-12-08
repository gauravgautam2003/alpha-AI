import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.dirname(fileURLToPath(import.meta.url));
const gatewayPort = process.env.PORT || "8000";
const authPort = process.env.AUTH_PORT || "8001";
const chatPort = process.env.CHAT_PORT || "8002";
const agentPort = process.env.AGENT_PORT || "8003";
const billingPort = process.env.BILLING_PORT || "8004";
const services = [
    { name: "auth", directory: "services/auth", port: authPort },
    { name: "chat", directory: "services/chat", port: chatPort },
    {
        name: "agent",
        directory: "services/agent",
        port: agentPort,
        env: {
            AUTH_SERVICE: `127.0.0.1:${authPort}`,
            CHAT_SERVICE: `127.0.0.1:${chatPort}`,
        },
    },
    {
        name: "billing",
        directory: "services/billing",
        port: billingPort,
        env: { AUTH_SERVICE: `127.0.0.1:${authPort}` },
    },
    {
        name: "gateway",
        directory: "gateway",
        port: gatewayPort,
        env: {
            AUTH_SERVICE: `127.0.0.1:${authPort}`,
            CHAT_SERVICE: `127.0.0.1:${chatPort}`,
            AGENT_SERVICE: `127.0.0.1:${agentPort}`,
            BILLING_SERVICE: `127.0.0.1:${billingPort}`,
        },
    },
];

const children = new Set();
let shuttingDown = false;
let exitCode = 0;

function shutdown(code) {
    if (shuttingDown) {
        if (code !== 0) {
            exitCode = code;
        }
        return;
    }

    shuttingDown = true;
    exitCode = code;

    for (const child of children) {
        child.kill("SIGTERM");
    }

    const forceExit = setTimeout(() => {
        for (const child of children) {
            child.kill("SIGKILL");
        }
        process.exit(exitCode);
    }, 10_000);
    forceExit.unref();

    if (children.size === 0) {
        process.exit(exitCode);
    }
}

for (const service of services) {
    const child = spawn(process.execPath, ["index.js"], {
        cwd: path.join(backendRoot, service.directory),
        env: {
            ...process.env,
            PORT: service.port,
            ...service.env,
        },
        stdio: "inherit",
    });

    children.add(child);

    child.on("error", (error) => {
        console.error(`Failed to start ${service.name}:`, error);
        shutdown(1);
    });

    child.on("exit", (code, signal) => {
        children.delete(child);

        if (!shuttingDown) {
            console.error(
                `${service.name} exited unexpectedly (code=${code}, signal=${signal}).`
            );
            shutdown(code || 1);
        } else if (children.size === 0) {
            process.exit(exitCode);
        }
    });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

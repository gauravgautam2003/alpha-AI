import axios from "axios";
import mongoose from "mongoose";
import redis from "../../../shared/redis/redis.js";
import cloudinary from "../config/cloudinary.js";
import { searchTool } from "../config/tavilySearch.js";
import { getModel } from "../config/llmModels.js";
import { embeddings } from "../config/embeddings.js";

const CHECK_TIMEOUT_MS = 10_000;

function redactSecrets(message) {
    let safeMessage = String(message || "Unknown error");
    for (const [name, secret] of Object.entries(process.env)) {
        if (/(KEY|SECRET|PASSWORD|TOKEN|URI)$/i.test(name) && secret) {
            safeMessage = safeMessage.replaceAll(secret, "[redacted]");
        }
    }
    return safeMessage.slice(0, 240);
}

function getErrorMessage(error) {
    return error?.message || error?.error?.message || error?.response?.data?.message || "Provider returned an error";
}

async function runCheck(name, check, configured = true) {
    if (!configured) return { status: "not_configured" };

    const startedAt = Date.now();
    let timeoutId;
    try {
        await Promise.race([
            check(),
            new Promise((_, reject) => {
                timeoutId = setTimeout(() => reject(new Error("Check timed out")), CHECK_TIMEOUT_MS);
            }),
        ]);
        return { status: "active", latencyMs: Date.now() - startedAt };
    } catch (error) {
        const status = error?.status === 429 || error?.status === 503 || error?.status >= 500
            ? "degraded"
            : "inactive";
        return {
            status,
            latencyMs: Date.now() - startedAt,
            error: redactSecrets(getErrorMessage(error)),
        };
    } finally {
        clearTimeout(timeoutId);
    }
}

const hasEnv = (...names) => names.every((name) => Boolean(process.env[name]?.trim()));

async function checkGoogleGeneration() {
    const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
        {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-goog-api-key": process.env.GOOGLE_API_KEY,
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: "Reply OK." }] }],
                generationConfig: { maxOutputTokens: 8 },
            }),
            signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        }
    );

    if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details?.error?.message || `Google AI HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
}

export const integrationHealth = async (_req, res) => {
    const qdrantUrl = process.env.QDRANT_URL?.trim().replace(/\/+$/, "");
    const checks = await Promise.all([
        runCheck("groq", async () => {
            const response = await getModel("router").invoke("Reply with OK.");
            if (!response) throw new Error("Provider returned an empty response");
        }, hasEnv("GROQ_API_KEY")),
        runCheck("google_ai", async () => {
            await checkGoogleGeneration();
        }, hasEnv("GOOGLE_API_KEY")),
        runCheck("google_embeddings", async () => {
            const vector = await embeddings.embedQuery("health check");
            if (!Array.isArray(vector) || vector.length === 0) throw new Error("Provider returned an empty embedding");
        }, hasEnv("GOOGLE_API_KEY")),
        runCheck("tavily", async () => {
            const result = await searchTool.invoke({ query: "Alpha AI health check" });
            if (result?.error) throw new Error(result.error);
        }, hasEnv("TAVILY_API_KEY")),
        runCheck("cloudinary", async () => {
            const result = await cloudinary.api.ping();
            if (result?.status !== "ok") throw new Error("Cloudinary ping did not return ok");
        }, hasEnv("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")),
        runCheck("qdrant", async () => {
            const response = await axios.get(`${qdrantUrl}/healthz`, {
                timeout: CHECK_TIMEOUT_MS,
                headers: process.env.QDRANT_API_KEY ? { "api-key": process.env.QDRANT_API_KEY } : {},
            });
            if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
        }, Boolean(qdrantUrl)),
        runCheck("mongodb", async () => {
            if (mongoose.connection.readyState === 2) {
                await mongoose.connection.asPromise();
            } else if (mongoose.connection.readyState !== 1) {
                throw new Error("MongoDB is not connected");
            }
            await mongoose.connection.db.admin().ping();
        }, hasEnv("MONGODB_URI")),
        runCheck("redis", async () => {
            const result = await redis.ping();
            if (result !== "PONG") throw new Error("Redis did not return PONG");
        }, true),
        runCheck("auth_service", async () => {
            const response = await axios.get(`${process.env.AUTH_SERVICE}/`, { timeout: CHECK_TIMEOUT_MS });
            if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
        }, Boolean(process.env.AUTH_SERVICE)),
        runCheck("chat_service", async () => {
            const response = await axios.get(`${process.env.CHAT_SERVICE}/`, { timeout: CHECK_TIMEOUT_MS });
            if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
        }, Boolean(process.env.CHAT_SERVICE)),
    ]);

    const integrations = Object.fromEntries([
        "groq", "google_ai", "google_embeddings", "tavily", "cloudinary",
        "qdrant", "mongodb", "redis", "auth_service", "chat_service",
    ].map((name, index) => [name, checks[index]]));

    const inactiveCount = Object.values(integrations).filter((item) => item.status === "inactive").length;
    const degradedCount = Object.values(integrations).filter((item) => item.status === "degraded").length;
    const notConfiguredCount = Object.values(integrations).filter((item) => item.status === "not_configured").length;
    const status = inactiveCount || degradedCount ? "degraded" : notConfiguredCount ? "partial" : "active";

    return res.status(inactiveCount || degradedCount ? 503 : 200).json({
        service: "agent-integrations",
        status,
        checkedAt: new Date().toISOString(),
        integrations,
    });
};

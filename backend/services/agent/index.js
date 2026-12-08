import "dotenv/config";
import express from "express";
import connectDB from "./config/db.js";
import agentRouter from "./routes/agent.route.js";
import { normalizeServiceUrl } from "../../shared/serviceUrl.js";

process.env.AUTH_SERVICE = normalizeServiceUrl(process.env.AUTH_SERVICE, "AUTH_SERVICE");
process.env.CHAT_SERVICE = normalizeServiceUrl(process.env.CHAT_SERVICE, "CHAT_SERVICE");

const port = process.env.PORT || 5003;
const app = express();

app.use(express.json());
app.use("/", agentRouter);
app.get("/", (_req, res) => {
    return res.json({ message: "welcome to agent" });
});
app.use((err, _req, res, _next) => {
    console.error(err);
    if (err.status) {
        return res.status(err.status).json(err.data);
    }

    return res.status(500).json({ message: `Agent error: ${err.message || err}` });
});

app.listen(port, () => {
    console.log(`agent server is running on port: ${port}`);
    connectDB().catch((error) => console.error(`agent database unavailable: ${error.message}`));
});

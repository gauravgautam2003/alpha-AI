import express from "express";
import { agent, selectWorkspace } from "../controllers/agent.controller.js";
import { integrationHealth } from "../controllers/integrationHealth.controller.js";
import multer from "../config/multer.js";

const agentRouter = express.Router();


agentRouter.get("/workspace-picker", selectWorkspace);
agentRouter.get("/health/integrations", integrationHealth);
agentRouter.post("/chat", multer.single("file"), agent);

export default agentRouter;

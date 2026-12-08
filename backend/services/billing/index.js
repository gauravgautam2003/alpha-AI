import "dotenv/config";
import express from "express";
import connectDB from "./config/db.js";
import router from "./routes/billing.route.js";
import { normalizeServiceUrl } from "../../shared/serviceUrl.js";

process.env.AUTH_SERVICE = normalizeServiceUrl(process.env.AUTH_SERVICE, "AUTH_SERVICE");

const PORT = process.env.PORT || 5004;
const app = express();

app.use(express.json());
app.use("/", router);

app.get("/", (_req, res) => {
    return res.status(200).json({ message: "welcome to billing service" });
});

app.listen(PORT, () => {
    console.log(`billing server is running on port: ${PORT}`);
    connectDB().catch((error) => console.error(`billing database unavailable: ${error.message}`));
});

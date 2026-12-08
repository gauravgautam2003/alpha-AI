import "dotenv/config";
import express from "express";
import connectDB from "./config/db.js";
import chatRouter from "./routes/chat.route.js";

const PORT = process.env.PORT || 5002;
const app = express();

app.use(express.json());
app.use("/", chatRouter);

app.get("/", (_req, res) => {
    return res.status(200).json({ message: "welcome to chat service" });
});

app.listen(PORT, () => {
    console.log(`chat server is running on port: ${PORT}`);
    connectDB().catch((error) => console.error(`chat database unavailable: ${error.message}`));
});

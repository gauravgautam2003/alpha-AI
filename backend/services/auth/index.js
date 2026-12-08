import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import connectDB from "./config/db.js";
import router from "./routes/auth.route.js";

const PORT = process.env.PORT || 5001;
const app = express();

app.use(express.json());
app.use(cookieParser());
app.use("/", router);

app.get("/", (_req, res) => {
    return res.status(200).json({ message: "welcome to authentication service" });
});

app.listen(PORT, () => {
    console.log(`auth server is running on port: ${PORT}`);
    connectDB().catch((error) => console.error(`auth database unavailable: ${error.message}`));
});

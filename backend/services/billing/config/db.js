import mongoose from "mongoose";
import { connectMongo } from "../../../shared/connectMongo.js";

export default function connectDB() {
    return connectMongo(mongoose, "billing");
}

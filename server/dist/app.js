import express from "express";
import cors from "cors";
import { router } from "./src/routes/api.routes.js";
export default function createApp() {
    const app = express();
    app.use(cors({
        origin: process.env.ALLOWED_ORIGIN || "http://localhost:5173",
    }));
    app.use(express.json());
    app.use("/api", router);
    return app;
}

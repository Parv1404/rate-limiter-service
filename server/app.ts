import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import { router } from "./src/routes/api.routes.js";

export default function createApp(): Express {
	const app: Express = express();
	app.use(cors({
		origin: process.env.ALLOWED_ORIGIN || "http://localhost:5173",
	}));
	app.use(express.json());
	app.use("/api", router);

	return app;
}


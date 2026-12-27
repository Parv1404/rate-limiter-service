import bcrypt from "bcrypt";
import { client } from "../config/db.js";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();
const myDB = client.db("rate-limiter-service");
const myColl = myDB.collection("clients");
export default async function signInHandler(req, res) {
    try {
        const body = req.body ?? {};
        const { email, password } = body;
        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).send({ message: "Email and password are required" });
        }
        const user = await myColl.findOne({ email: email.trim().toLowerCase() });
        if (!user || typeof user.password !== "string" || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).send({ message: "Invalid email or password, make sure that you are previously registered user" });
        }
        if (user.isVerified !== true) {
            return res.status(403).send({
                message: "Email is not verified. Please verify your email first.",
                requiresVerification: true,
                email: user.email,
            });
        }
        const orgName = typeof user.org_name === "string"
            ? user.org_name
            : user.orgName;
        if (typeof orgName !== "string" || !orgName) {
            return res.status(500).send({ message: "Organisation context is missing" });
        }
        const jwtSecret = process.env.JWT_SECRET; // already asserted at startup
        const token = jwt.sign({ email: user.email, org_name: orgName }, jwtSecret, { expiresIn: "1d" });
        return res.status(200).send({
            message: "Signed in successfully",
            token,
            org_name: orgName,
        });
    }
    catch (error) {
        console.error("Sign-in failed", error);
        return res.status(500).send({ message: "Internal server error" });
    }
}

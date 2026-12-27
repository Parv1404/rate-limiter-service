import crypto from "crypto";
import { client } from "../config/db.js";
import { tierUpsertSchema } from "../validation/schemas.js";
const myDB = client.db("rate-limiter-service");
const tierColl = myDB.collection("bucket_config");
const clientsColl = myDB.collection("clients");
// GET /api/admin/tiers
// Returns every tier belonging to the authenticated org.
export async function getTiers(req, res) {
    const org_name = req.user?.org_name;
    if (!org_name) {
        return res.status(401).json({ message: "Unauthorized: missing org context" });
    }
    try {
        const tiers = await tierColl
            .find({ org_name }, { projection: { _id: 0, org_name: 1, user_tier: 1, refill_rate: 1, burst_size: 1 } })
            .toArray();
        return res.status(200).json(tiers);
    }
    catch {
        return res.status(500).json({ message: "Could not fetch tiers" });
    }
}
// POST /api/admin/tiers
// Body: { user_tier, refill_rate, burst_size } — org_name always comes from JWT.
export async function upsertTier(req, res) {
    const org_name = req.user?.org_name;
    if (!org_name) {
        return res.status(401).json({ message: "Unauthorized: missing org context" });
    }
    const body = req.body ?? {};
    if (typeof body.user_tier === "string") {
        body.user_tier = body.user_tier.trim();
    }
    const parsed = tierUpsertSchema.safeParse(body);
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message });
    }
    const { user_tier, refill_rate, burst_size } = parsed.data;
    try {
        await tierColl.updateOne({ org_name, user_tier }, {
            $set: {
                org_name,
                user_tier,
                refill_rate,
                burst_size,
            },
        }, { upsert: true });
        return res.status(200).json({ message: "Tier saved successfully" });
    }
    catch {
        return res.status(500).json({ message: "Could not save tier" });
    }
}
// DELETE /api/admin/tiers/:user_tier
export async function deleteTier(req, res) {
    const org_name = req.user?.org_name;
    if (!org_name) {
        return res.status(401).json({ message: "Unauthorized: missing org context" });
    }
    const { user_tier } = req.params;
    try {
        const result = await tierColl.deleteOne({ org_name, user_tier });
        if (result.deletedCount === 0) {
            return res.status(404).json({ message: "Tier not found" });
        }
        return res.status(200).json({ message: "Tier deleted" });
    }
    catch {
        return res.status(500).json({ message: "Could not delete tier" });
    }
}
// POST /api/admin/api-key
// Regenerates the API key for the authenticated org and returns the plaintext once.
export async function regenerateApiKey(req, res) {
    const org_name = req.user?.org_name;
    if (!org_name) {
        return res.status(401).json({ message: "Unauthorized: missing org context" });
    }
    try {
        const plaintext = crypto.randomBytes(32).toString("hex");
        const hash = crypto.createHash("sha256").update(plaintext).digest("hex");
        const result = await clientsColl.updateOne({ org_name }, { $set: { api_key_hash: hash } });
        if (result.matchedCount === 0) {
            return res.status(404).json({ message: "Organisation not found" });
        }
        return res.status(200).json({ api_key: plaintext });
    }
    catch {
        return res.status(500).json({ message: "Could not regenerate API key" });
    }
}

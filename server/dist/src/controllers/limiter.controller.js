import { client } from "../config/db.js";
import { recordMetric } from "../metrics.js";
import { limiterBodySchema } from "../validation/schemas.js";
const myDB = client.db("rate-limiter-service");
const mytierColl = myDB.collection("bucket_config");
const bucketColl = myDB.collection("client_buckets");
const MAX_RETRIES = 3;
async function consumeToken(org_name, client_key, refill_rate, burst_size) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const doc = await bucketColl.findOneAndUpdate({ org_name, client_key }, [
                {
                    // 1. refilled = min(burst_size, tokens + elapsedSeconds * refill_rate)
                    $set: {
                        _refilled: {
                            $min: [
                                burst_size,
                                {
                                    $add: [
                                        { $ifNull: ["$tokens", burst_size] },
                                        {
                                            $multiply: [
                                                {
                                                    $divide: [
                                                        {
                                                            $subtract: [
                                                                "$$NOW",
                                                                { $ifNull: [{ $toDate: "$timestamp" }, "$$NOW"] },
                                                            ],
                                                        },
                                                        1000,
                                                    ],
                                                },
                                                refill_rate,
                                            ],
                                        },
                                    ],
                                },
                            ],
                        },
                    },
                },
                {
                    // 2. decide, deduct if allowed, save new state
                    $set: {
                        org_name,
                        client_key,
                        allowed: { $gte: ["$_refilled", 1] },
                        tokens: {
                            $cond: [
                                { $gte: ["$_refilled", 1] },
                                { $subtract: ["$_refilled", 1] },
                                "$_refilled",
                            ],
                        },
                        timestamp: "$$NOW",
                    },
                },
                // 3. remove temp field
                { $unset: "_refilled" },
            ], { upsert: true, returnDocument: "after" });
            const allowed = doc?.allowed === true;
            const remaining = typeof doc?.tokens === "number" ? Math.floor(doc.tokens) : 0;
            if (!allowed) {
                const tokensAfterUpdate = typeof doc?.tokens === "number" ? doc.tokens : 0;
                const retryAfterSeconds = refill_rate > 0 ? Math.ceil((1 - tokensAfterUpdate) / refill_rate) : 1;
                return { allowed, remaining, retryAfterSeconds };
            }
            return { allowed, remaining };
        }
        catch (error) {
            // Two first-ever requests collided on the unique index: retry.
            if (error.code === 11000 && attempt < MAX_RETRIES)
                continue;
            throw error;
        }
    }
    throw new Error("Unreachable");
}
export default async function checkLimit(req, res) {
    // org_name always comes from the API key middleware (req.org_name), never from the body.
    const org_name = req.org_name;
    if (!org_name) {
        return res.status(401).send({ message: "Missing org context (invalid API key?)" });
    }
    const parsed = limiterBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message });
    }
    const { client_key, client_tier } = parsed.data;
    try {
        const config = await mytierColl.findOne({ org_name, user_tier: client_tier });
        if (!config) {
            return res
                .status(404)
                .send({ message: `No config found for tier "${client_tier}" in org "${org_name}"` });
        }
        const { refill_rate, burst_size: configuredBurstSize } = config;
        if (typeof refill_rate !== "number" ||
            !Number.isFinite(refill_rate) ||
            refill_rate <= 0 ||
            typeof configuredBurstSize !== "number" ||
            !Number.isFinite(configuredBurstSize) ||
            configuredBurstSize < 0) {
            return res.status(500).send({
                message: `Invalid limiter configuration for tier "${client_tier}"`,
            });
        }
        // Repair legacy/zero capacity configs in memory: 0 must never block every request.
        const burst_size = configuredBurstSize === 0 ? 1 : Math.floor(configuredBurstSize);
        const result = await consumeToken(org_name, client_key, refill_rate, burst_size);
        recordMetric(org_name, client_key, result.allowed);
        res.setHeader("X-RateLimit-Limit", burst_size);
        res.setHeader("X-RateLimit-Remaining", result.remaining);
        if (result.allowed) {
            return res.status(200).send("ALLOW");
        }
        else {
            res.setHeader("Retry-After", result.retryAfterSeconds ?? 1);
            return res.status(429).send("DENY");
        }
    }
    catch (error) {
        console.error("checkLimit failed:", error);
        return res.status(500).send({ message: "Could not process the request" });
    }
}

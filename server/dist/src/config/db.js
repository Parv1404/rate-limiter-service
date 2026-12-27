import "dotenv/config";
import { MongoClient } from "mongodb";
// ── Fail fast if critical env vars are missing ──────────────────────────────
const requiredEnv = ["DB_URI", "PORT", "JWT_SECRET"];
for (const key of requiredEnv) {
    if (!process.env[key]) {
        console.error(`FATAL: environment variable ${key} is not set. Aborting.`);
        process.exit(1);
    }
}
const uri = process.env.DB_URI;
export const client = new MongoClient(uri);
export default async function connectDb() {
    try {
        await client.connect();
        console.log("Pinged database deployment. Successfully connected to MongoDB!");
        const db = client.db("rate-limiter-service");
        // // Drop old single-field unique index on { user: 1 } if it exists
        try {
            await db.collection("client_buckets").dropIndex("user_1");
        }
        catch {
            // Index didn't exist — that's fine
        }
        const bucketColl = db.collection("client_buckets");
        const existingBucketIndex = await bucketColl
            .listIndexes()
            .toArray()
            .then((indexes) => indexes.find((index) => index.name === "org_name_1_client_key_1"));
        if (existingBucketIndex && !existingBucketIndex.partialFilterExpression) {
            await bucketColl.dropIndex("org_name_1_client_key_1");
        }
        const duplicateBuckets = await bucketColl.aggregate([
            { $match: { org_name: { $type: "string" }, client_key: { $type: "string" } } },
            { $group: { _id: { org_name: "$org_name", client_key: "$client_key" }, count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $limit: 1 },
        ]).toArray();
        if (duplicateBuckets.length) {
            throw new Error("Cannot create the client bucket unique index: duplicate (org_name, client_key) records exist. Resolve those records in MongoDB, then restart.");
        }
        // Compound unique index scoping buckets by org. Exclude legacy malformed
        // documents that do not have string org_name/client_key fields.
        await bucketColl.createIndex({ org_name: 1, client_key: 1 }, {
            unique: true,
            partialFilterExpression: {
                org_name: { $type: "string" },
                client_key: { $type: "string" },
            },
        });
        const tierColl = db.collection("bucket_config");
        const existingTierIndex = await tierColl
            .listIndexes()
            .toArray()
            .then((indexes) => indexes.find((index) => index.name === "org_name_1_user_tier_1"));
        if (existingTierIndex && !existingTierIndex.partialFilterExpression) {
            await tierColl.dropIndex("org_name_1_user_tier_1");
        }
        const duplicateOrgs = await db.collection("clients").aggregate([
            { $match: { org_name: { $type: "string" } } },
            { $group: { _id: "$org_name", count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $limit: 1 },
        ], { collation: { locale: "en", strength: 2 } }).toArray();
        if (duplicateOrgs.length) {
            throw new Error("Cannot create the clients organization unique index: duplicate org_name records (case-insensitive) exist. Resolve those records in MongoDB, then restart.");
        }
        // // Unique index for tier config scoped by org.
        await tierColl.createIndex({ org_name: 1, user_tier: 1 }, {
            unique: true,
            partialFilterExpression: {
                org_name: { $type: "string" },
                user_tier: { $type: "string" },
            },
        });
        // Unique case-insensitive index for org names
        await db.collection("clients").createIndex({ org_name: 1 }, {
            unique: true,
            sparse: true, // allow docs without org_name (pre-verification)
            collation: { locale: "en", strength: 2 }, // case-insensitive
        });
    }
    catch (error) {
        console.error(error);
        throw error;
    }
}

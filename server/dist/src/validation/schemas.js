import { z } from "zod";
export const limiterBodySchema = z.object({
    client_key: z.string().min(1, "client_key must not be empty").max(128, "client_key max 128 chars"),
    client_tier: z.string().min(1, "client_tier must not be empty"),
});
export const tierUpsertSchema = z.object({
    user_tier: z.string().min(1, "user_tier must not be empty").max(50, "user_tier max 50 chars"),
    refill_rate: z
        .number({ error: "refill_rate must be a number" })
        .finite({ error: "refill_rate must be finite" })
        .gt(0, { error: "refill_rate must be > 0" }),
    burst_size: z
        .number({ error: "burst_size must be a number" })
        .finite({ error: "burst_size must be finite" })
        .int({ error: "burst_size must be a whole number" })
        .min(1, { error: "burst_size must be >= 1" }),
});

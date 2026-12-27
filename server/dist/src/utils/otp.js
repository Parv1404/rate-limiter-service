import bcrypt from "bcrypt";
import crypto from "crypto";
export async function generateOTP() {
    const otp = crypto.randomInt(100000, 1000000).toString();
    const hashedOTP = await bcrypt.hash(otp, 10);
    return {
        otp,
        hashedOTP
    };
}

import { type Request, type Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { client } from "../config/db.js";
import { generateOTP } from "../utils/otp.js";
import { transporter } from "../config/mailer.js";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

const myDB       = client.db("rate-limiter-service");
const clientsColl = myDB.collection("clients");
const otpColl     = myDB.collection("otp_verification");

export const verifyOTP = async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const { email, otp } = body;

    if (!email || !otp) {
      return res.status(400).json({ message: "Email and OTP are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const trimmedOTP      = String(otp).trim();

    // Check if user is already verified in clients collection
    const existingClient = await clientsColl.findOne({ email: normalizedEmail });
    if (existingClient && existingClient.isVerified) {
      return res.status(400).json({ message: "Email already verified. Please sign in." });
    }

    // Look for pending verification record
    const otpRecord = await otpColl.findOne({ email: normalizedEmail });
    if (!otpRecord) {
      return res.status(404).json({
        message: "No pending verification found for this email. Please sign up.",
      });
    }

    if (otpRecord.isVerified) {
      return res.status(400).json({ message: "Email already verified. Please sign in." });
    }

    if (!otpRecord.otp || !otpRecord.otpExpiresAt) {
      return res.status(400).json({ message: "No active OTP found. Please request a new code." });
    }

    if (new Date(otpRecord.otpExpiresAt) < new Date()) {
      return res.status(400).json({ message: "OTP expired. Please request a new code." });
    }

    if ((otpRecord.otpAttempts || 0) >= 5) {
      return res.status(429).json({ message: "Too many failed attempts. Please request a new code." });
    }

    const isValid = await bcrypt.compare(trimmedOTP, otpRecord.otp);

    if (!isValid) {
      await otpColl.updateOne({ _id: otpRecord._id }, { $inc: { otpAttempts: 1 } });
      const attemptsUsed = (otpRecord.otpAttempts || 0) + 1;
      const remaining    = Math.max(0, 5 - attemptsUsed);
      return res.status(400).json({
        message: remaining > 0
          ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
          : "Invalid OTP. Maximum attempts reached. Please request a new code.",
      });
    }

    // Generate API key for the new org
    const apiKeyPlaintext = crypto.randomBytes(32).toString("hex");
    const apiKeyHash      = crypto.createHash("sha256").update(apiKeyPlaintext).digest("hex");

    // Mark as verified and register user in clients collection
    await clientsColl.updateOne(
      { email: normalizedEmail },
      {
        $set: {
          orgName:      otpRecord.orgName,
          org_name:     otpRecord.orgName,
          email:        normalizedEmail,
          password:     otpRecord.password,
          isVerified:   true,
          api_key_hash: apiKeyHash,
          updatedAt:    new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true }
    );

    await otpColl.updateOne(
      { _id: otpRecord._id },
      {
        $set: {
          isVerified:   true,
          otp:          null,
          otpExpiresAt: null,
          otpAttempts:  0,
          verifiedAt:   new Date(),
        },
      }
    );

    const jwtSecret = process.env.JWT_SECRET as string;
    const token = jwt.sign(
      { email: normalizedEmail, org_name: otpRecord.orgName },
      jwtSecret,
      { expiresIn: "1d" }
    );

    return res.status(200).json({
      message:  "Email verified successfully",
      org_name: otpRecord.orgName,
      email:    normalizedEmail,
      token,
      api_key: apiKeyPlaintext,
    });
  } catch (error) {
    console.error("verifyOTP error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const resendOTP = async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const { email } = body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Check if user is already verified
    const existingClient = await clientsColl.findOne({ email: normalizedEmail });
    if (existingClient && existingClient.isVerified) {
      return res.status(400).json({ message: "Account already verified. Please sign in." });
    }

    const pendingRecord = await otpColl.findOne({ email: normalizedEmail });
    if (!pendingRecord) {
      return res.status(404).json({
        message: "No pending registration found for this email. Please sign up.",
      });
    }

    // Rate-limit resend: 30 seconds cooldown
    if (pendingRecord.otpLastSentAt) {
      const elapsed    = Date.now() - new Date(pendingRecord.otpLastSentAt).getTime();
      const cooldownMs = 30 * 1000;
      if (elapsed < cooldownMs) {
        const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
        return res.status(429).json({
          message: `Please wait ${waitSec}s before requesting a new code.`,
        });
      }
    }

    const { otp, hashedOTP } = await generateOTP();
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await otpColl.updateOne(
      { _id: pendingRecord._id },
      {
        $set: {
          otp:          hashedOTP,
          otpExpiresAt,
          otpAttempts:  0,
          otpLastSentAt: new Date(),
        },
      }
    );
    /*Comment this block for local development*/ 
    await transporter.transactionalEmails.sendTransacEmail({
      subject: "New Verification OTP - Pulse",
      sender: {
        name: "Pulse",
        email: process.env.EMAIL_USER!,
      },
      to: [{ email: normalizedEmail }],
      replyTo: { email: process.env.EMAIL_USER! },
      htmlContent: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #ddd9cf; border-radius: 8px; background: #fffdf8; color: #20231f;">
          <h2 style="margin-top: 0; color: #20231f;">Verify your Pulse account</h2>
          <p style="font-size: 14px; color: #7b8078; line-height: 1.5;">Welcome to Pulse. Use the verification code below to complete your organization setup.</p>
          <div style="margin: 24px 0; padding: 18px; text-align: center; background: #f4f0e7; border-radius: 6px; letter-spacing: 6px; font-size: 32px; font-weight: bold; font-family: monospace; color: #237b52;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #7b8078; line-height: 1.5;">This code will expire in <strong>5 minutes</strong>. If you did not create a Pulse account, you can safely ignore this email.</p>
        </div>
      `,
    });
    
    /*************Uncomment this block for local development ****************** */

    // await transporter.sendMail({
    //         from: process.env.EMAIL_USER,
    //         to: normalizedEmail,
    //         subject: "New Verification OTP - Pulse",
    //         text: `Your new OTP is ${otp}. It expires in 5 minutes.`,
    //         html: `
    //     <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #ddd9cf; border-radius: 8px; background: #fffdf8; color: #20231f;">
    //       <h2 style="margin-top: 0; color: #20231f;">New Verification Code</h2>
    //       <p style="font-size: 14px; color: #7b8078; line-height: 1.5;">Here is your new verification code for Pulse:</p>
    //       <div style="margin: 24px 0; padding: 18px; text-align: center; background: #f4f0e7; border-radius: 6px; letter-spacing: 6px; font-size: 32px; font-weight: bold; font-family: monospace; color: #237b52;">
    //         ${otp}
    //       </div>
    //       <p style="font-size: 13px; color: #7b8078; line-height: 1.5;">This code will expire in <strong>5 minutes</strong>.</p>
    //     </div>
    //   `,
    //     });

    return res.status(200).json({ message: "New verification code sent successfully" });
  } catch (error) {
    console.error("resendOTP error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export default verifyOTP;

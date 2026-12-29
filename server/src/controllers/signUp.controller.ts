import { type Request, type Response } from "express";
import bcrypt from "bcrypt";
import { client } from "../config/db.js";
import dns from "dns/promises";
import { generateOTP } from "../utils/otp.js";
import { transporter } from "../config/mailer.js";
import dotenv from "dotenv";
dotenv.config();

const myDB   = client.db("rate-limiter-service");
const myColl  = myDB.collection("clients");
const myColl2 = myDB.collection("otp_verification");

export const signUpHandler = async (req: Request, res: Response) => {
  try {
    // form validation
    const body = req.body ?? {};
    const { orgName, email, password } = body;
    if (!orgName || !email || !password) {
      return res.status(400).send({ message: "Missing required fields" });
    }

    const trimmedOrgName  = String(orgName).trim();
    const trimmedPassword = String(password).trim();
    const trimmedEmail    = String(email).trim().toLowerCase();

    if (!trimmedOrgName) {
      return res.status(400).send({ message: "Organization name must not be empty" });
    }

    // Email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).send({ message: "Invalid email format" });
    }

    // Domain format
    const domainRegex =
      /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;
    const domain = trimmedEmail.split("@")[1];
    if (!domainRegex.test(domain)) {
      return res.status(400).send({ message: "Invalid domain name" });
    }

    // ── Org-name uniqueness: check both clients and pending otp_verification ──
    const [existingClientByOrg, pendingByOrg] = await Promise.all([
      myColl.findOne(
        { org_name: trimmedOrgName },
        { collation: { locale: "en", strength: 2 } }
      ),
      myColl2.findOne(
        { orgName: trimmedOrgName },
        { collation: { locale: "en", strength: 2 } }
      ),
    ]);
    if (existingClientByOrg || pendingByOrg) {
      return res.status(409).send({ message: "Organisation name is already taken" });
    }

    // ── Email uniqueness (clients) ──
    const existingUser = await myColl.findOne({ email: trimmedEmail });
    if (existingUser) {
      return res.status(409).send({ message: "User already exists" });
    }

    // DNS lookup for the domain
    try {
      const records = await dns.resolveMx(domain);
      if (records.length === 0) {
        return res.status(400).send({ message: "Domain does not have valid MX records" });
      }
    } catch {
      return res.status(400).send({ message: "Domain does not exist or cannot be resolved" });
    }

    // Hash password and store with OTP verification record
    const salt          = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(trimmedPassword, salt);

    const { otp, hashedOTP } = await generateOTP();
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await myColl2.updateOne(
      { email: trimmedEmail },
      {
        $set: {
          orgName: trimmedOrgName,
          email:   trimmedEmail,
          password: hashedPassword,
          isVerified: false,
          otp:  hashedOTP,
          otpExpiresAt,
          otpAttempts:  0,
          otpLastSentAt: new Date(),
        },
      },
      { upsert: true }
    );

    /*************Uncomment this block for local development ****************** */

    // await transporter.sendMail({
    //   from: process.env.EMAIL_USER,
    //   to:   trimmedEmail,
    //   subject: "Email Verification OTP - Pulse",
    //   text: `Your verification OTP is ${otp}. It expires in 5 minutes.`,
      // html: `
      //   <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #ddd9cf; border-radius: 8px; background: #fffdf8; color: #20231f;">
      //     <h2 style="margin-top: 0; color: #20231f;">Verify your Pulse account</h2>
      //     <p style="font-size: 14px; color: #7b8078; line-height: 1.5;">Welcome to Pulse. Use the verification code below to complete your organization setup.</p>
      //     <div style="margin: 24px 0; padding: 18px; text-align: center; background: #f4f0e7; border-radius: 6px; letter-spacing: 6px; font-size: 32px; font-weight: bold; font-family: monospace; color: #237b52;">
      //       ${otp}
      //     </div>
      //     <p style="font-size: 13px; color: #7b8078; line-height: 1.5;">This code will expire in <strong>5 minutes</strong>. If you did not create a Pulse account, you can safely ignore this email.</p>
      //   </div>
      // `,
    // });

    /*** Comment this block for local development ***/
    
    await transporter.transactionalEmails.sendTransacEmail({
      subject: "Email Verification OTP - Pulse",
      sender: {
        name: "Pulse",
        email: process.env.EMAIL_USER!,
      },
      to: [{ email: trimmedEmail }],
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

    return res.status(200).json({
      message: "OTP sent successfully. Please check your email to verify your account.",
      email:   trimmedEmail,
      orgName: trimmedOrgName,
    });
  } catch (error) {
    console.error("signUpHandler error:", error);
    return res.status(500).send({ message: "Internal server error" });
  }
};

export default signUpHandler;

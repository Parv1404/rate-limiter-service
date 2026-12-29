
/*************Comment this block for local development ****************** */
import { BrevoClient } from '@getbrevo/brevo';

export const transporter = new BrevoClient({
        apiKey: process.env.BREVO_API_KEY || '',
});


/*************Uncomment this block for local development ****************** */

// import nodemailer from "nodemailer";
// export const transporter = nodemailer.createTransport({export const transporter = nodemailer.createTransport({
//     service: "gmail",
//     auth: {
//         user: process.env.EMAIL_USER,
//         pass: process.env.EMAIL_PASS
//     }
// });
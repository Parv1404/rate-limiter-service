import { BrevoClient } from '@getbrevo/brevo';

export const transporter = new BrevoClient({
        apiKey: process.env.BREVO_API_KEY || '',
});
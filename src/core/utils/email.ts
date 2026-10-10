import nodeMailer from "nodemailer";
import path from "path";
import hbs from "nodemailer-express-handlebars";
import { fileURLToPath } from "node:url";
import { ImapFlow } from "imapflow";
import type { Transporter } from "nodemailer";
import logger from "./logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const handlebarsOptions: any = {
    viewEngine: {
        extName: ".handlebars",
        partialsDir: path.resolve(__dirname, "../../views"),
        defaultLayout: false,
        helpers: {
            eq: (v1: any, v2: any) => v1 === v2,
        },
    },
    viewPath: path.resolve(__dirname, "../../views"),
    extName: ".handlebars",
};

// Fallback when the server does not advertise a \Sent special-use mailbox (Hostinger uses "INBOX.Sent").
const DEFAULT_SENT_FOLDER = "INBOX.Sent";
let sentFolderPath: string | undefined;

const createImapClient = () =>
    new ImapFlow({
        host: process.env.IMAP_HOST ?? "imap.hostinger.com",
        port: process.env.IMAP_PORT ? parseInt(process.env.IMAP_PORT) : 993,
        secure: true,
        auth: {
            user: process.env.EMAIL_USER!,
            pass: process.env.EMAIL_PASS!,
        },
        logger: false,
    });

// Resolve the Sent mailbox from the server's LIST response instead of guessing its name.
const resolveSentFolder = async (client: ImapFlow) => {
    if (sentFolderPath) return sentFolderPath;
    const mailboxes = await client.list();
    const sent =
        mailboxes.find((m) => m.specialUse === "\\Sent") ??
        mailboxes.find((m) => /^(INBOX[./])?Sent$/i.test(m.path));
    sentFolderPath = sent?.path ?? DEFAULT_SENT_FOLDER;
    return sentFolderPath;
};

const appendToSentFolder = async (raw: Buffer) => {
    const client = createImapClient();
    await client.connect();
    try {
        const folder = await resolveSentFolder(client);
        await client.append(folder, raw, ["\\Seen"]);
        return folder;
    } finally {
        await client.logout();
    }
};

// Render the message once so the exact bytes sent over SMTP are the ones stored in Sent.
const deliver = async (transporter: Transporter, mailOptions: any) => {
    const composer = nodeMailer.createTransport({ streamTransport: true, buffer: true });
    composer.use("compile", hbs(handlebarsOptions));
    const { message, envelope, messageId } = await composer.sendMail(mailOptions);
    const raw = message as Buffer;

    const info = await transporter.sendMail({ raw, envelope });

    try {
        const folder = await appendToSentFolder(raw);
        logger.info(`Saved copy of ${messageId} to ${folder}`);
    } catch (error) {
        // The email is already delivered; a failed copy must not surface as a send failure.
        logger.warn(`Failed to save copy of ${messageId} to Sent folder`, error);
    }

    return { ...info, messageId };
};

export const sendEmail = async (
    subject: string,
    send_to: string,
    send_from: string,
    reply_to: string,
    template: string,
    name: string,
    link: string
) => {
    const transporter = nodeMailer.createTransport({
        service: "gmail",
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const mailOptions = {
        from: send_from,
        to: send_to,
        replyTo: reply_to,
        subject: subject,
        template: template,
        context: {
            name: name,
            link: link,
        },
    };

    try {
        const info = await deliver(transporter, mailOptions);
        console.log("Message sent: %s", info.messageId);
        return info;
    } catch (error) {
        console.error("Error sending email: ", error);
        throw error;
    }
};

export const sendEmailWithTemplate = async (
    to: string,
    subject: string,
    template: string,
    context: any,
    attachments?: { filename: string; content: Buffer; contentType: string }[]
) => {
    const transporter = nodeMailer.createTransport({
        host: process.env.EMAIL_HOST ?? "smtp.hostinger.com",
        port: process.env.EMAIL_PORT ? parseInt(process.env.EMAIL_PORT) : 587,
        secure: false,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const mailOptions: any = {
        from: process.env.EMAIL_USER,
        to,
        subject,
        template,
        context,
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
    };

    try {
        const info = await deliver(transporter, mailOptions);
        console.log("Message sent to %s: %s", to, info.messageId);
        return info;
    } catch (error) {
        console.error("Error sending email: ", error);
        throw error;
    }
};

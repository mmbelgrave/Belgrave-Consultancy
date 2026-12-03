// POST /api/stripe-webhook/  (register this address in Stripe, with the trailing slash)
// On checkout.session.completed for the guide payment link, emails the buyer a download link.
const nodemailer = require("nodemailer");
const { stripe, checkSession, emailParts } = require("./_lib");

const rawBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});

async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; return res.end("POST only"); }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) { res.statusCode = 500; return res.end("webhook secret not set"); }

  let event;
  try {
    const body = await rawBody(req);
    event = stripe().webhooks.constructEvent(body, req.headers["stripe-signature"], secret);
  } catch (e) {
    res.statusCode = 400; return res.end("invalid signature");
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") { res.statusCode = 200; return res.end("ignored"); }

  const session = event.data.object;
  const check = checkSession(session);
  if (!check.ok && check.reason !== "expired") { res.statusCode = 200; return res.end("not the guide or not paid: " + check.reason); }

  const to = session.customer_details && session.customer_details.email;
  if (!to) { res.statusCode = 200; return res.end("no email on session"); }

  try {
    const { subject, text, html } = emailParts(session.id, session.customer_details.name);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transport.sendMail({
      from: process.env.MAIL_FROM || "Belgrave Consultancy <info@belgraveconsultancy.com>",
      to,
      bcc: process.env.MAIL_BCC || undefined,
      replyTo: "info@belgraveconsultancy.com",
      subject,
      text,
      html,
    });
    res.statusCode = 200; return res.end("sent");
  } catch (e) {
    console.error("mail error", e && e.message);
    res.statusCode = 500; return res.end("mail failed");   // Stripe will retry
  }
}

module.exports = handler;
module.exports.config = { api: { bodyParser: false } };

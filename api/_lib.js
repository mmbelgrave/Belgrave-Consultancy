// Shared helpers for the guide delivery functions. Files starting with "_" are not exposed as routes.
const Stripe = require("stripe");

const SITE = "https://www.belgraveconsultancy.com";
const LINK_DAYS = 7;
const PDF_PATH = "The-Software-Is-Not-the-Problem-Edition-2.pdf";
const PAYMENT_LINK_ID = process.env.STRIPE_PAYMENT_LINK_ID || "plink_1Uidq2GusSt4KxovrWYTOlt8";

function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

// A session may download the guide when it came from the guide payment link, is paid
// (or was a 100% discounted test order), and is not older than LINK_DAYS.
function checkSession(session) {
  if (!session) return { ok: false, code: 404, reason: "not-found" };
  if (session.payment_link !== PAYMENT_LINK_ID) return { ok: false, code: 403, reason: "wrong-product" };
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return { ok: false, code: 402, reason: "unpaid" };
  const ageDays = (Date.now() / 1000 - session.created) / 86400;
  if (ageDays > LINK_DAYS) return { ok: false, code: 410, reason: "expired" };
  return { ok: true };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function emailParts(sessionId, name) {
  const link = `${SITE}/thanks/?session_id=${encodeURIComponent(sessionId)}`;
  const hello = name ? `Hello ${esc(name.split(" ")[0])},` : "Hello,";
  const subject = "Your guide: The Software Is Not the Problem";
  const text = [
    name ? `Hello ${name.split(" ")[0]},` : "Hello,",
    "",
    "Thank you for buying The Software Is Not the Problem (Edition 2).",
    "",
    `Download your guide (PDF, about 95 pages): ${link}`,
    `The link works for ${LINK_DAYS} days. If it has expired, reply to this email and I will send you a new one.`,
    "",
    "A good place to start is the Implementation Readiness Scorecard in Appendix A. It takes about fifteen minutes.",
    "",
    "30-day full refund: if the guide is not useful to you, you can cancel within 30 days of buying and get the full price back. You do not need to give a reason. Reply to this email, or use: " + SITE + "/withdraw/",
    "",
    "Stripe processes the payment as seller of record and sends your receipt separately. If you have questions about the guide, reply to this email.",
    "",
    "Mwata Belgrave",
    "Belgrave Consultancy",
    "belgraveconsultancy.com",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#FAF7F2;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e4ddd0;">
<tr><td style="background:#1A2940;padding:26px 32px;"><img src="${SITE}/assets/img/belgrave-logo-paper.png" width="190" alt="Belgrave Consultancy" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Times New Roman',serif;color:#1A2940;">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;font-weight:600;">Your guide is ready</h1>
<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1A2940;">${hello}</p>
<p style="margin:0 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1A2940;">Thank you for buying <em>The Software Is Not the Problem</em> (Edition 2). Your PDF is one click away.</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#7A2E2E;border-radius:3px;"><a href="${link}" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#FAF7F2;text-decoration:none;">Download the guide</a></td></tr></table>
<p style="margin:14px 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#5a6577;">PDF, about 95 pages. The link works for ${LINK_DAYS} days. If it has expired, reply to this email and I will send you a new one.</p>
<p style="margin:0 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1A2940;">A good place to start is the <strong>Implementation Readiness Scorecard</strong> in Appendix A. It takes about fifteen minutes.</p>
</td></tr>
<tr><td style="padding:0 32px 8px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #1A2940;"><tr><td style="padding:18px 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1A2940;">
<strong>30-day full refund.</strong> If the guide is not useful to you, you can cancel within 30 days of buying and get the full price back. You do not need to give a reason. Reply to this email, or use <a href="${SITE}/withdraw/" style="color:#7A2E2E;">Withdraw from contract here</a>.
</td></tr></table></td></tr>
<tr><td style="padding:12px 32px 30px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#5a6577;">
Stripe processes the payment as seller of record and sends your receipt separately. If you have questions about the guide, reply to this email.<br><br>
<span style="color:#1A2940;">Mwata Belgrave<br>Belgrave Consultancy<br><a href="${SITE}/" style="color:#7A2E2E;">belgraveconsultancy.com</a></span>
</td></tr>
<tr><td style="background:#1A2940;padding:16px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#9aa6b8;">Belgrave Consultancy is a trading name of Belgrave Management, Unipessoal Lda, NIPC 518428338, Rua Doutora Maria Adelaide Moura Ferreira, s/n, Passarela, 6290-093 Lagarinhos, Gouveia, Portugal.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html, link };
}

module.exports = { SITE, LINK_DAYS, PDF_PATH, PAYMENT_LINK_ID, stripe, checkSession, emailParts, esc };

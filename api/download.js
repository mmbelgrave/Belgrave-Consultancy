// GET /api/download/?session_id=cs_...
// Streams the guide PDF from the private Blob store, but only for a paid Stripe Checkout session
// of the guide payment link that is not older than LINK_DAYS.
const { stripe, checkSession, PDF_PATH, SITE, LINK_DAYS } = require("./_lib");
const RETRY_MINUTES = 10;

const page = (res, code, title, body) => {
  res.statusCode = code;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title><body style="font-family:Arial,sans-serif;max-width:560px;margin:12vh auto;padding:0 20px;color:#1A2940;line-height:1.6"><h1 style="font-family:Georgia,serif">${title}</h1>${body}<p><a href="${SITE}/guide/" style="color:#7A2E2E">Back to the guide page</a></p></body>`);
};

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, SITE);
    const id = url.searchParams.get("session_id") || "";
    if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(id)) return page(res, 400, "This link is not valid", "<p>Please use the link from your confirmation email.</p>");

    let session = null;
    try { session = await stripe().checkout.sessions.retrieve(id); } catch (e) { if (e && e.statusCode === 404) session = null; else throw e; }
    const check = checkSession(session);
    if (!check.ok) {
      if (check.reason === "expired") return page(res, 410, "This link has expired", `<p>Download links work for ${LINK_DAYS} days. Email <a href="mailto:info@belgraveconsultancy.com?subject=New%20download%20link" style="color:#7A2E2E">info@belgraveconsultancy.com</a> and I will send you a new one.</p>`);
      if (check.reason === "unpaid") return page(res, 402, "Payment not completed yet", "<p>The payment for this order is not complete. If you have just paid, wait a minute and reload this page.</p>");
      return page(res, check.code, "This link is not valid", "<p>Please use the link from your confirmation email, or email <a href=\"mailto:info@belgraveconsultancy.com\" style=\"color:#7A2E2E\">info@belgraveconsultancy.com</a>.</p>");
    }

    const { get, put } = await import("@vercel/blob");

    // One download per order. The first request claims "used/<session>.json" (put fails if it exists).
    // A repeat within RETRY_MINUTES of the first is still served, so a dropped connection can be retried.
    const marker = `used/${id}.json`;
    try {
      await put(marker, JSON.stringify({ at: Date.now() }), { access: "private", contentType: "application/json", addRandomSuffix: false });
    } catch (e) {
      const prev = await get(marker, { access: "private" }).catch(() => null);
      let at = 0;
      if (prev && prev.stream) { try { at = JSON.parse(await new Response(prev.stream).text()).at || 0; } catch (_) {} }
      if (prev && (!at || Date.now() - at > RETRY_MINUTES * 60000)) {
        return page(res, 410, "This link has already been used", `<p>Each download link works once. Email <a href="mailto:info@belgraveconsultancy.com?subject=New%20download%20link" style="color:#7A2E2E">info@belgraveconsultancy.com</a> and I will send you a new one.</p>`);
      }
    }

    const file = await get(PDF_PATH, { access: "private" });
    if (!file || file.statusCode !== 200 || !file.stream) return page(res, 500, "The file is not available right now", "<p>Please email <a href=\"mailto:info@belgraveconsultancy.com\" style=\"color:#7A2E2E\">info@belgraveconsultancy.com</a> and I will send it to you directly.</p>");

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="The-Software-Is-Not-the-Problem-Edition-2.pdf"');
    res.setHeader("Cache-Control", "private, no-store");
    const reader = file.stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (e) {
    console.error("download error", e && e.message);
    if (!res.headersSent) page(res, 500, "Something went wrong", "<p>Please email <a href=\"mailto:info@belgraveconsultancy.com\" style=\"color:#7A2E2E\">info@belgraveconsultancy.com</a> and I will send you the guide directly.</p>");
    else res.end();
  }
};

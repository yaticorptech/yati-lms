// WhatsApp order updates, sent through Gallabox (https://gallabox.com).
//
// One approved WhatsApp template per order status. A message goes out when an order reaches that status:
//   accepted   — the payment is confirmed and the order is placed
//   packed, dispatched, delivered, returned — when an admin marks the order so in the console
//
// Settings (backend/.env — see .env.example). With the first three empty, nothing is ever sent.
//   GALLABOX_API_KEY, GALLABOX_API_SECRET   Gallabox → Settings → Developer → API Keys
//   GALLABOX_CHANNEL_ID                     the WhatsApp channel the messages are sent from
//   GALLABOX_TEMPLATE_<STATUS>              the template's name in Gallabox, to use another name than the default
//                                           below; set it to "off" to send nothing for that status
//
// The "x3" template (order placed) is filled with exactly its five variables:
//   Name          the customer's first name              e.g. Aarav
//   Product_Name  what was ordered                       e.g. Yaticorp X3 Kit, Yaticorp X3 Family Elite
//   tracking_id   the order number (used to track it)    e.g. X3-000123
//   date          the order date (India time)            e.g. 14 Dec 2026
//   link          the tracking page for this order       e.g. https://x3.yaticorp.com/track?q=X3-000123
// Any other template is filled with these three: name, order_id, track_link.

const {
  GALLABOX_API_KEY = '',
  GALLABOX_API_SECRET = '',
  GALLABOX_CHANNEL_ID = '',
  GALLABOX_API_URL = 'https://server.gallabox.com/devapi/messages/whatsapp',
  PUBLIC_SITE_URL = 'https://x3.yaticorp.com', // where the tracking link in the message points
} = process.env;

// status → template name. "returned" has no default: it is sent only when a template is named for it.
// Only "x3" (order placed) is approved in Gallabox so far; the other statuses send nothing until a template is named
// for them in .env (GALLABOX_TEMPLATE_PACKED=…).
const DEFAULT_TEMPLATES = {
  accepted: 'x3',
  packed: '',
  dispatched: '',
  delivered: '',
  returned: '',
};
const templateFor = (stage) => {
  if (!Object.hasOwn(DEFAULT_TEMPLATES, stage)) return '';
  const set = (process.env[`GALLABOX_TEMPLATE_${stage.toUpperCase()}`] ?? '').trim();
  if (/^(off|none|false|0)$/i.test(set)) return '';
  return set || DEFAULT_TEMPLATES[stage];
};

export const WHATSAPP_ON = Boolean(GALLABOX_API_KEY && GALLABOX_API_SECRET && GALLABOX_CHANNEL_ID);

const site = PUBLIC_SITE_URL.replace(/\/+$/, '');
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const istDate = (d) => new Date(d || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const productName = (o) => {
  // the offer as the cart named it ("Duo Pack (2 Students)", "Student Kit", "Duo Pack × 2 + Parent Kit"), after one
  // "Yaticorp X3" — the offer names start with "X3" themselves, which read "Yaticorp X3 X3 Student Kit"
  const offer = o?.pack?.name ? String(o.pack.name).replace(/\bX3\s+/g, '').trim() : '';
  const base = offer ? `Yaticorp X3 ${offer}` : o?.plan === 'kit' || o?.plan === 'kit-single' || !o?.item ? 'Yaticorp X3 Kit' : String(o.item);
  return o?.qty > 1 && !o?.pack ? `${base} × ${o.qty}` : base;
};
// the values for a template, by its variable names
function bodyValuesFor(template, order) {
  const link = `${site}/track?q=${encodeURIComponent(order.orderId)}`;
  if (template === 'x3') {
    return { Name: firstName(order.customer.name), Product_Name: productName(order), tracking_id: order.orderId, date: istDate(order.paidAt || order.createdAt), link };
  }
  return { name: firstName(order.customer.name), order_id: order.orderId, track_link: link };
}

/**
 * Sends the template for `stage` to the order's mobile number.
 * Never throws: the result says what happened, so an order is never held up by WhatsApp.
 *   { ok: true, template, messageId }        sent to Gallabox
 *   { ok: false, skipped: 'reason' }         nothing was sent (not set up, no template, no number)
 *   { ok: false, template, error: '…' }      Gallabox refused it or could not be reached
 */
export async function sendOrderUpdate(order, stage) {
  if (!WHATSAPP_ON) return { ok: false, skipped: 'not set up' };
  const template = templateFor(stage);
  if (!template) return { ok: false, skipped: 'no template for this status' };
  const phone = String(order?.customer?.phone || '').replace(/\D/g, ''); // country code + number, digits only
  if (phone.length < 10 || !order?.orderId) return { ok: false, skipped: 'no mobile number or order ID' };

  const body = {
    channelId: GALLABOX_CHANNEL_ID,
    channelType: 'whatsapp',
    recipient: { name: order.customer.name, phone },
    whatsapp: {
      type: 'template',
      template: {
        templateName: template,
        bodyValues: bodyValuesFor(template, order),
      },
    },
  };
  try {
    const res = await fetch(GALLABOX_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apiKey: GALLABOX_API_KEY, apiSecret: GALLABOX_API_SECRET },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    if (!res.ok) {
      const why = data?.message || data?.error?.message || data?.error || text.slice(0, 200) || `HTTP ${res.status}`;
      return { ok: false, template, error: `${res.status}: ${typeof why === 'string' ? why : JSON.stringify(why).slice(0, 200)}` };
    }
    return { ok: true, template, messageId: data?.id || data?.messageId || data?.message?.id || null };
  } catch (e) {
    return { ok: false, template, error: e?.name === 'TimeoutError' ? 'Gallabox did not answer in time' : String(e?.message || e).slice(0, 200) };
  }
}

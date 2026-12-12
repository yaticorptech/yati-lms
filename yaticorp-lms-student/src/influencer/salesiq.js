/* Zoho SalesIQ (2026-12-11): loaded on the influencer portal only, never on the students' pages.
   Its floating chat button stays hidden; SalesIQ only sees who is on the portal.
   Signing out of the portal loads /login afresh, which drops SalesIQ again. */
const SRC = 'https://salesiq.zohopublic.com/widget?wc=siq6425aee784f4da12e43d4ce3e768697e96c189145a512ade2ab619208260fc3c';

export function loadSalesIQ() {
    if (document.getElementById('zsiqscript')) return;
    window.$zoho = window.$zoho || {};
    const siq = (window.$zoho.salesiq = window.$zoho.salesiq || {});
    siq.ready = () => { try { window.$zoho.salesiq.floatbutton.visible('hide'); } catch { /* widget not there yet */ } };
    const script = document.createElement('script');
    script.id = 'zsiqscript';
    script.src = SRC;
    script.defer = true;
    document.body.appendChild(script);
}

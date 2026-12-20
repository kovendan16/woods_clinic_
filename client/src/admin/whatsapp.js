/**
 * After an appointment is confirmed the server tries to send the WhatsApp confirmation.
 * If it could not (API not set up, or the send failed), open WhatsApp with the message
 * already written so staff only press Send.
 */
export function afterWhatsapp(result, toast) {
  const w = result?.whatsapp;
  if (!w) return;
  if (w.sent) { toast('Confirmed. WhatsApp confirmation sent to the patient ✓'); return; }
  const win = w.link ? window.open(w.link, '_blank', 'noopener') : null;
  const why = w.configured ? `Automatic WhatsApp failed (${w.error || 'unknown error'}). ` : '';
  toast(win
    ? `${why}WhatsApp opened with the confirmation: press Send.`
    : `${why}Pop-up blocked: open Details → "Send on WhatsApp".`);
}

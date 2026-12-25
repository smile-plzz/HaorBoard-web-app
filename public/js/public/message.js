// The WhatsApp message a traveller starts with. The server and the browser both import this
// file, so the link reads the same with and without JavaScript. It must not import anything.

/** `date` is text already formatted for people. Missing details stay as [placeholders]. */
export function whatsappMessage({ boat, guests, date }) {
  const count = Number(guests);
  const party = Number.isInteger(count) && count > 0
    ? `${count} ${count === 1 ? 'guest' : 'guests'}`
    : '[number] guests';
  return `Hello, I found your boat on HaorBoard. I am interested in ${boat}. We are ${party} and are considering ${date || '[date]'}. ` +
    'Could you share the current availability and final price?';
}

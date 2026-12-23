// A link that finds this wine's own page on Vivino, for its crowd rating in a shop.
// It searches Google within vivino.com: Vivino's own search link opens the Vivino app
// on its home page, and lists only wines Vivino sells. The first Google result opens
// the exact wine, in the Vivino app when the phone has it.
// Built from the words we already have: no AI call and no Vivino data copied in.
export function vivinoUrl(wine: { producer?: string | null; name?: string | null; vintage?: number | null }): string | null {
  const name = (wine.name ?? '').trim()
  const producer = (wine.producer ?? '').trim()
  // Leave the producer out when the name already says it ("Quinta do Crasto Reserva").
  const words = [name.toLowerCase().includes(producer.toLowerCase()) ? '' : producer, name, wine.vintage ? String(wine.vintage) : '']
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
  if (!name && !producer) return null
  return `https://www.google.com/search?q=${encodeURIComponent('site:vivino.com ' + words)}`
}

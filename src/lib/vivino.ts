// A link to Vivino's search for a wine, for its crowd rating in a shop.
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
  return `https://www.vivino.com/search/wines?q=${encodeURIComponent(words)}`
}

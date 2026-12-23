import { describe, expect, it } from 'vitest'
import { vivinoUrl } from './vivino'

describe('vivinoUrl', () => {
  it('searches producer, name and vintage', () => {
    expect(vivinoUrl({ producer: 'Symington', name: 'Altano Reserva', vintage: 2019 })).toBe(
      'https://www.google.com/search?q=site%3Avivino.com%20Symington%20Altano%20Reserva%202019',
    )
  })
  it('does not repeat a producer already in the name', () => {
    expect(vivinoUrl({ producer: 'Quinta do Crasto', name: 'Quinta do Crasto Reserva', vintage: null })).toBe(
      'https://www.google.com/search?q=site%3Avivino.com%20Quinta%20do%20Crasto%20Reserva',
    )
  })
  it('works without a producer, and gives nothing without a name or producer', () => {
    expect(vivinoUrl({ name: 'Soalheiro Alvarinho' })).toBe('https://www.google.com/search?q=site%3Avivino.com%20Soalheiro%20Alvarinho')
    expect(vivinoUrl({ name: '  ', producer: '', vintage: 2020 })).toBeNull()
  })
})

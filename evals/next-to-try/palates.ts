import type { Region, Tasting, WineType } from '../../src/types'

// Sample palates for testing "Next to try" against the real AI. The first is modelled
// on what David has said about his own taste; the rest are made up to cover other shapes.
// Every wine is real; the ratings are invented.

type Row = [wine: string, type: WineType, region: Region, grapes: string, stars: number, tags?: string[], note?: string]

export interface Palate {
  id: string
  about: string
  rows: Row[]
}

export const PALATES: Palate[] = [
  {
    id: 'david-like',
    about: 'I like fresh, elegant reds without much oak.',
    rows: [
      ['Taboadela 2023', 'Red', 'Dão', 'Touriga Nacional, Jaen', 5, ['Fresh', 'Elegant'], 'unoaked, loved it'],
      ['Quinta dos Roques Encruzado 2022', 'White', 'Dão', 'Encruzado', 4, ['Fresh']],
      ['Luís Pato Vinha Pan 2017', 'Red', 'Bairrada', 'Baga', 4, ['Complex']],
      ['Filipa Pato Missão 2021', 'Red', 'Bairrada', 'Baga', 5, ['Elegant', 'Fresh']],
      ['Álvaro Castro Dão 2020', 'Red', 'Dão', 'Touriga Nacional, Alfrocheiro, Jaen', 4, ['Elegant']],
      ['Esporão Reserva 2019', 'Red', 'Alentejo', 'Aragonez, Trincadeira, Cabernet Sauvignon', 2, ['Too heavy', 'Too oaky']],
      ['Cartuxa Colheita 2019', 'Red', 'Alentejo', 'Aragonez, Trincadeira, Alicante Bouschet', 2, ['Too heavy']],
      ['Quinta do Crasto Reserva 2019', 'Red', 'Douro', 'Old vines field blend', 3, ['Powerful']],
      ['Soalheiro Alvarinho 2023', 'White', 'Vinho Verde', 'Alvarinho', 4, ['Fresh']],
    ],
  },
  {
    id: 'big-reds',
    about: 'I love big, powerful reds with steak.',
    rows: [
      ['Mouchão 2016', 'Red', 'Alentejo', 'Alicante Bouschet, Trincadeira', 5, ['Powerful', 'Complex']],
      ['Pêra-Manca Tinto 2015', 'Red', 'Alentejo', 'Aragonez, Trincadeira', 5, ['Powerful']],
      ['Quinta do Vale Meão 2018', 'Red', 'Douro', 'Touriga Nacional, Touriga Franca', 5, ['Complex']],
      ['Herdade do Esporão Private Selection 2017', 'Red', 'Alentejo', 'Aragonez, Alicante Bouschet, Syrah', 4, ['Powerful']],
      ['Muxagat Tinto 2020', 'Red', 'Douro', 'Touriga Franca, Tinta Roriz', 4],
      ['Aphros Loureiro 2022', 'White', 'Vinho Verde', 'Loureiro', 2, ['Thin', 'Too acidic']],
      ['Casa de Mouraz Encruzado 2022', 'White', 'Dão', 'Encruzado', 2, ['Thin']],
      ['Niepoort Redoma Tinto 2019', 'Red', 'Douro', 'Touriga Franca, Tinta Amarela', 4, ['Elegant']],
      ['Quinta da Bacalhôa 2017', 'Red', 'Península de Setúbal', 'Cabernet Sauvignon, Merlot', 4, ['Smooth']],
    ],
  },
  {
    id: 'whites-only',
    about: 'I mostly drink white wine with fish and seafood.',
    rows: [
      ['Anselmo Mendes Contacto 2023', 'White', 'Vinho Verde', 'Alvarinho', 5, ['Fresh']],
      ['Soalheiro Primeiras Vinhas 2022', 'White', 'Vinho Verde', 'Alvarinho', 5, ['Complex', 'Fresh']],
      ['Quinta de Saes Encruzado 2022', 'White', 'Dão', 'Encruzado', 4, ['Elegant']],
      ['Niepoort Redoma Branco 2021', 'White', 'Douro', 'Rabigato, Códega do Larinho, Viosinho', 4, ['Complex']],
      ['Herdade do Esporão Reserva Branco 2022', 'White', 'Alentejo', 'Antão Vaz, Roupeiro, Arinto', 2, ['Too oaky', 'Too heavy']],
      ['Monte Velho Branco 2023', 'White', 'Alentejo', 'Antão Vaz, Roupeiro', 2, ['Thin']],
      ['Quinta da Aveleda Loureiro 2023', 'White', 'Vinho Verde', 'Loureiro', 4, ['Fresh']],
      ['Casal Garcia Rosé', 'Rosé', 'Vinho Verde', 'Vinhão, Borraçal', 3],
      ['Quinta do Ameal Loureiro 2022', 'White', 'Vinho Verde', 'Loureiro', 5, ['Elegant']],
    ],
  },
  {
    id: 'no-sweet-rule',
    about: 'No sweet wines, ever. I like dry, mineral whites and light reds.',
    rows: [
      ['Quinta da Pellada Branco 2021', 'White', 'Dão', 'Encruzado, Bical, Cercial', 5, ['Complex']],
      ['Filipa Pato Nossa Calcário Bical 2021', 'White', 'Bairrada', 'Bical', 5, ['Fresh', 'Elegant']],
      ['Vale da Capucha Arinto 2021', 'White', 'Lisboa', 'Arinto', 4, ['Too acidic'], 'sharp but I liked it'],
      ['Graham\'s 10 Year Tawny', 'Tawny or other Port', 'Douro', '', 1, ['Too sweet']],
      ['Bacalhôa Moscatel de Setúbal 2018', 'Moscatel', 'Península de Setúbal', 'Moscatel de Setúbal', 1, ['Too sweet']],
      ['Luís Pato Baga 2020', 'Red', 'Bairrada', 'Baga', 4, ['Fresh']],
      ['Quinta da Serradinha Tinto 2018', 'Red', 'Lisboa', 'Baga, Castelão', 4, ['Elegant']],
      ['Mateus Rosé', 'Rosé', 'Douro', 'Baga, Touriga Nacional', 1, ['Too sweet']],
      ['Casa de Mouraz Branco 2022', 'White', 'Dão', 'Encruzado, Malvasia Fina', 4],
    ],
  },
  {
    id: 'port-lover',
    about: 'I enjoy Port and fortified wines after dinner, and Douro reds.',
    rows: [
      ['Taylor\'s 20 Year Old Tawny', 'Tawny or other Port', 'Douro', '', 5, ['Complex']],
      ['Graham\'s LBV 2018', 'LBV Port', 'Douro', '', 4, ['Fruity']],
      ['Niepoort Vintage 2017', 'Vintage Port', 'Douro', '', 5, ['Powerful', 'Complex']],
      ['Blandy\'s 10 Year Malmsey', 'Madeira', 'Madeira', 'Malvasia', 4, ['Complex']],
      ['Quinta do Noval Black', 'Tawny or other Port', 'Douro', '', 3, ['Too sweet']],
      ['Quinta do Crasto Superior 2020', 'Red', 'Douro', 'Touriga Nacional, Touriga Franca', 4],
      ['Casal Garcia Branco', 'White', 'Vinho Verde', 'Loureiro, Trajadura, Arinto', 2, ['Thin']],
      ['Quinta da Leda 2018', 'Red', 'Douro', 'Touriga Nacional, Touriga Franca', 5, ['Powerful']],
    ],
  },
  {
    id: 'mixed-unclear',
    about: '',
    rows: [
      ['Monte Velho Tinto 2022', 'Red', 'Alentejo', 'Aragonez, Trincadeira, Castelão', 3],
      ['Papa Figos 2022', 'Red', 'Douro', 'Tinta Roriz, Touriga Franca', 4],
      ['Casal Garcia Branco', 'White', 'Vinho Verde', 'Loureiro, Trajadura', 3],
      ['Periquita Original 2021', 'Red', 'Península de Setúbal', 'Castelão', 3],
      ['Cabriz Reserva 2019', 'Red', 'Dão', 'Touriga Nacional, Alfrocheiro', 4],
      ['Mateus Rosé', 'Rosé', 'Douro', 'Baga, Touriga Nacional', 2],
      ['Herdade do Peso Colheita 2020', 'Red', 'Alentejo', 'Aragonez, Alicante Bouschet', 3],
      ['Planalto Reserva Branco 2022', 'White', 'Douro', 'Viosinho, Malvasia Fina', 4],
    ],
  },
  {
    id: 'sparkling-fan',
    about: 'Bubbles for every occasion. I find most reds too heavy.',
    rows: [
      ['Luís Pato Maria Gomes Bruto', 'Sparkling', 'Bairrada', 'Maria Gomes', 5, ['Fresh']],
      ['Murganheira Bruto Reserva', 'Sparkling', 'Távora-Varosa', 'Malvasia Fina, Chardonnay, Pinot Noir', 5, ['Elegant']],
      ['Vértice Gouveio Bruto', 'Sparkling', 'Douro', 'Gouveio', 4, ['Fresh']],
      ['Aliança Bruto', 'Sparkling', 'Bairrada', 'Baga, Bical', 4],
      ['Esporão Reserva 2019', 'Red', 'Alentejo', 'Aragonez, Trincadeira, Cabernet Sauvignon', 2, ['Too heavy']],
      ['Quinta do Crasto Reserva 2019', 'Red', 'Douro', 'Old vines field blend', 2, ['Too tannic', 'Too heavy']],
      ['Soalheiro Alvarinho 2023', 'White', 'Vinho Verde', 'Alvarinho', 4, ['Fresh']],
      ['Quinta da Lixa Pouco Comum Alvarinho 2022', 'White', 'Vinho Verde', 'Alvarinho', 4],
    ],
  },
  {
    id: 'oak-lover',
    about: 'I like rich, oaked whites and smooth reds.',
    rows: [
      ['Herdade do Esporão Reserva Branco 2022', 'White', 'Alentejo', 'Antão Vaz, Roupeiro, Arinto', 5, ['Smooth', 'Complex']],
      ['Cartuxa Colheita Branco 2022', 'White', 'Alentejo', 'Antão Vaz, Arinto', 4, ['Smooth']],
      ['Quinta da Pacheca Reserva Branco 2021', 'White', 'Douro', 'Viosinho, Gouveio', 4],
      ['Anselmo Mendes Contacto 2023', 'White', 'Vinho Verde', 'Alvarinho', 2, ['Too acidic', 'Thin']],
      ['Vale da Capucha Arinto 2021', 'White', 'Lisboa', 'Arinto', 1, ['Too acidic']],
      ['Monte da Ravasqueira Reserva 2019', 'Red', 'Alentejo', 'Syrah, Touriga Nacional, Alicante Bouschet', 4, ['Smooth']],
      ['Herdade do Rocim Grande Rocim 2017', 'Red', 'Alentejo', 'Alicante Bouschet', 5, ['Powerful', 'Smooth']],
      ['Luís Pato Baga 2020', 'Red', 'Bairrada', 'Baga', 2, ['Too tannic', 'Too acidic']],
    ],
  },
  {
    id: 'alentejo-avoider',
    about: 'I prefer cooler regions. Douro and Dão reds are my favourites.',
    rows: [
      ['Quinta dos Carvalhais Colheita 2019', 'Red', 'Dão', 'Touriga Nacional, Alfrocheiro, Tinta Roriz', 4, ['Elegant']],
      ['Quinta da Pellada Tinto 2017', 'Red', 'Dão', 'Touriga Nacional, Jaen', 5, ['Complex', 'Fresh']],
      ['Niepoort Bioma Tinto 2019', 'Red', 'Douro', 'Touriga Franca, Tinta Amarela', 4],
      ['Wine & Soul Pintas Character 2019', 'Red', 'Douro', 'Old vines field blend', 5, ['Complex']],
      ['Monte Velho Tinto 2022', 'Red', 'Alentejo', 'Aragonez, Trincadeira', 2, ['Too heavy']],
      ['Herdade do Peso Colheita 2020', 'Red', 'Alentejo', 'Aragonez, Alicante Bouschet', 2, ['Too heavy']],
      ['João Portugal Ramos Vila Santa 2020', 'Red', 'Alentejo', 'Aragonez, Trincadeira, Alicante Bouschet', 1, ['Too heavy', 'Too oaky']],
      ['Quinta do Mouro 2015', 'Red', 'Alentejo', 'Aragonez, Alicante Bouschet, Touriga Nacional', 2],
      ['Quinta de Saes Reserva 2018', 'Red', 'Dão', 'Touriga Nacional, Alfrocheiro, Jaen', 4, ['Elegant']],
    ],
  },
  {
    id: 'few-ratings',
    about: 'I am new to wine.',
    rows: [
      ['Papa Figos 2022', 'Red', 'Douro', 'Tinta Roriz, Touriga Franca', 4],
      ['Casal Garcia Branco', 'White', 'Vinho Verde', 'Loureiro, Trajadura', 4, ['Fresh']],
      ['Monte Velho Tinto 2022', 'Red', 'Alentejo', 'Aragonez, Trincadeira', 3],
      ['Mateus Rosé', 'Rosé', 'Douro', 'Baga, Touriga Nacional', 4, ['Fruity']],
      ['Periquita Original 2021', 'Red', 'Península de Setúbal', 'Castelão', 2, ['Thin']],
      ['Cabriz Colheita 2021', 'Red', 'Dão', 'Touriga Nacional, Alfrocheiro', 4],
      ['Gazela Vinho Verde', 'White', 'Vinho Verde', 'Loureiro, Trajadura', 3],
      ['Planalto Branco 2023', 'White', 'Douro', 'Viosinho, Malvasia Fina', 4],
    ],
  },
]

export function journalOf(p: Palate): Tasting[] {
  return p.rows.map(([wine, type, region, grapes, stars, tags = [], note = ''], i) => ({
    id: `${p.id}-${i}`,
    date: `2026-${String(1 + i).padStart(2, '0')}-15`,
    wine,
    type,
    region,
    grapes,
    stars,
    tags,
    note,
  }))
}

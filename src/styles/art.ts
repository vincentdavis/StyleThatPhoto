// Public-domain artworks used as style references for arbitrary style transfer
// (the Prisma-style presets). Each is a famous painting the arbitrary-style
// model transfers onto the content photo. Users can also upload their own.
const B = import.meta.env.BASE_URL

export interface ArtStyle {
  id: string
  name: string
  artist: string
  url: string
}

export const ART_STYLES: ArtStyle[] = [
  { id: 'starry', name: 'Starry Night', artist: 'Van Gogh', url: `${B}art/starry.jpg` },
  { id: 'scream', name: 'The Scream', artist: 'Munch', url: `${B}art/scream.jpg` },
  { id: 'wave', name: 'Great Wave', artist: 'Hokusai', url: `${B}art/wave.jpg` },
  { id: 'udnie', name: 'Udnie', artist: 'Picabia', url: `${B}art/udnie.jpg` },
  { id: 'kandinsky', name: 'Composition VII', artist: 'Kandinsky', url: `${B}art/kandinsky.jpg` },
  { id: 'klimt', name: 'The Kiss', artist: 'Klimt', url: `${B}art/klimt.jpg` },
  { id: 'mucha', name: 'Zodiac', artist: 'Mucha', url: `${B}art/mucha.jpg` },
  { id: 'sunflowers', name: 'Sunflowers', artist: 'Van Gogh', url: `${B}art/sunflowers.jpg` },
  { id: 'lilies', name: 'Water Lilies', artist: 'Monet', url: `${B}art/lilies.jpg` },
  { id: 'seurat', name: 'La Grande Jatte', artist: 'Seurat', url: `${B}art/seurat.jpg` },
  { id: 'temeraire', name: 'The Téméraire', artist: 'Turner', url: `${B}art/temeraire.jpg` },
  { id: 'bluehorses', name: 'Blue Horses', artist: 'Franz Marc', url: `${B}art/bluehorses.jpg` },
  { id: 'hiroshige', name: 'Sudden Shower', artist: 'Hiroshige', url: `${B}art/hiroshige.jpg` },
]

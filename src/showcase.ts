/**
 * Home-page showcase: one before/after example per effect.
 *
 * Each composite image (public/samples/showcase/<slug>.jpg) is a left=before /
 * right=after split, precomputed by running the real pipeline on an open-access
 * sample photo (public/samples/sources/<src>.jpg). `sel` lets a tile load that
 * same photo and effect into the live tool so visitors can try it themselves.
 */
export type ShowcaseSel =
  | { kind: 'style'; id: string }
  | { kind: 'cartoon'; id: string }
  | { kind: 'painter'; id: string }
  | { kind: 'portrait'; id: 'blur' | 'bw' | 'spotlight' }
  | { kind: 'depth'; id: 'dof' | 'fog' | 'pop' }
  | { kind: 'colorize' }
  | { kind: 'upscale' }
  | { kind: 'filter'; id: string }
  | { kind: 'art'; id: string }

export interface ShowcaseItem {
  slug: string // composite file + key
  label: string // effect name
  category: string
  src: string // source photo basename
  gray?: boolean // feed a grayscale copy (colorize)
  sel: ShowcaseSel
}

export const SHOWCASE_CATEGORIES = [
  'Neural styles',
  'Cartoon & anime',
  'Painters',
  'Portrait',
  'Depth effects',
  'Restore',
  'Filters',
  'Art styles',
]

export const SHOWCASE: ShowcaseItem[] = [
  // Neural styles
  { slug: 'candy', label: 'Candy', category: 'Neural styles', src: 'girl', sel: { kind: 'style', id: 'candy' } },
  { slug: 'mosaic', label: 'Mosaic', category: 'Neural styles', src: 'lake', sel: { kind: 'style', id: 'mosaic' } },
  { slug: 'rain-princess', label: 'Rain Princess', category: 'Neural styles', src: 'falls', sel: { kind: 'style', id: 'rain-princess' } },
  { slug: 'udnie-neural', label: 'Udnie', category: 'Neural styles', src: 'valley', sel: { kind: 'style', id: 'udnie' } },
  { slug: 'pointilism', label: 'Pointilism', category: 'Neural styles', src: 'hiker', sel: { kind: 'style', id: 'pointilism' } },
  // Cartoon & anime
  { slug: 'hayao', label: 'Hayao', category: 'Cartoon & anime', src: 'lake', sel: { kind: 'cartoon', id: 'anime-hayao' } },
  { slug: 'shinkai', label: 'Shinkai', category: 'Cartoon & anime', src: 'valley', sel: { kind: 'cartoon', id: 'anime-shinkai' } },
  { slug: 'paprika', label: 'Paprika', category: 'Cartoon & anime', src: 'falls', sel: { kind: 'cartoon', id: 'anime-paprika' } },
  // Painters
  { slug: 'monet', label: 'Monet', category: 'Painters', src: 'falls', sel: { kind: 'painter', id: 'painter-monet' } },
  { slug: 'vangogh', label: 'Van Gogh', category: 'Painters', src: 'valley', sel: { kind: 'painter', id: 'painter-vangogh' } },
  { slug: 'cezanne', label: 'Cézanne', category: 'Painters', src: 'lake', sel: { kind: 'painter', id: 'painter-cezanne' } },
  { slug: 'ukiyoe', label: 'Ukiyo-e', category: 'Painters', src: 'hiker', sel: { kind: 'painter', id: 'painter-ukiyoe' } },
  // Portrait
  { slug: 'portrait-blur', label: 'Blur BG', category: 'Portrait', src: 'girl', sel: { kind: 'portrait', id: 'blur' } },
  { slug: 'portrait-bw', label: 'B&W BG', category: 'Portrait', src: 'girl', sel: { kind: 'portrait', id: 'bw' } },
  { slug: 'portrait-spotlight', label: 'Spotlight', category: 'Portrait', src: 'lioness', sel: { kind: 'portrait', id: 'spotlight' } },
  // Depth effects
  { slug: 'depth-blur', label: 'Depth blur', category: 'Depth effects', src: 'lioness', sel: { kind: 'depth', id: 'dof' } },
  { slug: 'depth-fog', label: 'Fog', category: 'Depth effects', src: 'hiker', sel: { kind: 'depth', id: 'fog' } },
  { slug: 'depth-pop', label: '3D pop', category: 'Depth effects', src: 'lake', sel: { kind: 'depth', id: 'pop' } },
  // Restore
  { slug: 'colorize', label: 'Colorize', category: 'Restore', src: 'valley', gray: true, sel: { kind: 'colorize' } },
  { slug: 'upscale', label: 'Upscale 4×', category: 'Restore', src: 'lioness', sel: { kind: 'upscale' } },
  // Filters
  { slug: 'filter-bw', label: 'B&W', category: 'Filters', src: 'girl', sel: { kind: 'filter', id: 'bw' } },
  { slug: 'filter-noir', label: 'Noir', category: 'Filters', src: 'coffee', sel: { kind: 'filter', id: 'noir' } },
  { slug: 'filter-sepia', label: 'Sepia', category: 'Filters', src: 'coffee', sel: { kind: 'filter', id: 'sepia' } },
  { slug: 'filter-vintage', label: 'Vintage', category: 'Filters', src: 'lake', sel: { kind: 'filter', id: 'vintage' } },
  { slug: 'filter-popart', label: 'Pop Art', category: 'Filters', src: 'girl', sel: { kind: 'filter', id: 'pop' } },
  { slug: 'filter-sketch', label: 'Sketch', category: 'Filters', src: 'lioness', sel: { kind: 'filter', id: 'sketch' } },
  { slug: 'filter-comic', label: 'Comic', category: 'Filters', src: 'girl', sel: { kind: 'filter', id: 'comic' } },
  { slug: 'filter-pixelate', label: 'Pixelate', category: 'Filters', src: 'lioness', sel: { kind: 'filter', id: 'pixelate' } },
  { slug: 'filter-teal-orange', label: 'Teal · Orange', category: 'Filters', src: 'lake', sel: { kind: 'filter', id: 'tealorange' } },
  { slug: 'filter-warm-film', label: 'Warm Film', category: 'Filters', src: 'coffee', sel: { kind: 'filter', id: 'warmfilm' } },
  { slug: 'filter-faded', label: 'Faded', category: 'Filters', src: 'hiker', sel: { kind: 'filter', id: 'faded' } },
  { slug: 'filter-cool', label: 'Cool', category: 'Filters', src: 'falls', sel: { kind: 'filter', id: 'cool' } },
  // Art styles
  { slug: 'art-starry-night', label: 'Starry Night', category: 'Art styles', src: 'valley', sel: { kind: 'art', id: 'starry' } },
  { slug: 'art-the-scream', label: 'The Scream', category: 'Art styles', src: 'girl', sel: { kind: 'art', id: 'scream' } },
  { slug: 'art-great-wave', label: 'Great Wave', category: 'Art styles', src: 'hiker', sel: { kind: 'art', id: 'wave' } },
  { slug: 'art-udnie', label: 'Udnie', category: 'Art styles', src: 'lake', sel: { kind: 'art', id: 'udnie' } },
  { slug: 'art-composition-vii', label: 'Composition VII', category: 'Art styles', src: 'falls', sel: { kind: 'art', id: 'kandinsky' } },
  { slug: 'art-the-kiss', label: 'The Kiss', category: 'Art styles', src: 'girl', sel: { kind: 'art', id: 'klimt' } },
  { slug: 'art-zodiac', label: 'Zodiac', category: 'Art styles', src: 'girl', sel: { kind: 'art', id: 'mucha' } },
  { slug: 'art-sunflowers', label: 'Sunflowers', category: 'Art styles', src: 'falls', sel: { kind: 'art', id: 'sunflowers' } },
  { slug: 'art-water-lilies', label: 'Water Lilies', category: 'Art styles', src: 'lake', sel: { kind: 'art', id: 'lilies' } },
  { slug: 'art-la-grande-jatte', label: 'La Grande Jatte', category: 'Art styles', src: 'valley', sel: { kind: 'art', id: 'seurat' } },
  { slug: 'art-the-temeraire', label: 'The Téméraire', category: 'Art styles', src: 'hiker', sel: { kind: 'art', id: 'temeraire' } },
  { slug: 'art-blue-horses', label: 'Blue Horses', category: 'Art styles', src: 'lioness', sel: { kind: 'art', id: 'bluehorses' } },
  { slug: 'art-sudden-shower', label: 'Sudden Shower', category: 'Art styles', src: 'valley', sel: { kind: 'art', id: 'hiroshige' } },
]

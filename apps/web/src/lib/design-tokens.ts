/**
 * Global Computer Institute ERP Design Tokens.
 * Palette: Deep Forest Green (#0f3b2e / #1b6b4f), Gold (#d9a521 / #f4d77a),
 * Lime (#9cc63b / #c9e27a), and Cream (#fbf8ef).
 */
export const ERP_DESIGN_TOKENS = {
  colors: {
    brand: {
      g900: '#0f3b2e',
      g800: '#14513d',
      g700: '#1b6b4f',
      g500: '#3f9a5c',
      lime: '#9cc63b',
      lime2: '#c9e27a',
      gold: '#d9a521',
      gold2: '#f4d77a',
      cream: '#fbf8ef',
    },
    surface: {
      canvas: '#fbf8ef',
      elevated: '#ffffff',
      recessed: '#f7f3e6',
      ink: '#0f3b2e',
      inkMuted: '#4b6359',
      borderSubtle: 'rgba(15, 59, 46, 0.1)',
      borderStrong: 'rgba(15, 59, 46, 0.2)',
    },
  },
  radii: {
    card: '1.25rem',
    control: '0.75rem',
    pill: '9999px',
  },
  spacing: {
    pageX: '1.5rem',
    pageY: '2rem',
    cardPadding: '1.35rem',
    sectionGap: '1.5rem',
  },
  shadows: {
    popOutCard:
      '0 10px 26px -12px rgba(15, 59, 46, 0.1), 0 2px 8px -2px rgba(15, 59, 46, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.98)',
    layeredInset:
      '0 4px 12px -4px rgba(15, 59, 46, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
    glossyGreen:
      '0 8px 18px -6px rgba(27, 107, 79, 0.36), 0 2px 0 #0f3b2e, inset 0 1px 1px rgba(255, 255, 255, 0.28)',
  },
  typography: {
    displayFont: 'var(--font-display)',
    bodyFont: 'var(--font-sans)',
  },
} as const;

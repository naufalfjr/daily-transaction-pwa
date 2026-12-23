/**
 * Arsip riset warna & Color Palette Switcher (branch: exp/taste-skill).
 *
 * File ini disimpan sebagai dokumentasi referensi saja dan TIDAK boleh
 * di-import oleh komponen aktif mana pun agar tidak ikut ter-bundle
 * dalam production build.
 *
 * Preset terpilih & dikunci sebagai default aplikasi: `mars-sparkling`
 * (Base & permukaan dari `mars`, kartu saldo MBank & Wallet dari `sparkling`).
 */

export type ArchivedThemeId = 'riviera' | 'qinzo' | 'sparkling' | 'mars' | 'mars-sparkling';

export interface ArchivedThemeTokens {
  bgApp: string;
  surfaceCard: string;
  inkPrimary: string;
  inkMuted: string;
  mbankBg: string;
  mbankText: string;
  walletBg: string;
  walletText: string;
  accent: string;
  danger: string;
}

export interface ArchivedThemePreset {
  id: ArchivedThemeId;
  name: string;
  swatches: [string, string, string];
  tokens: ArchivedThemeTokens;
}

export const ARCHIVED_THEME_PRESETS: ArchivedThemePreset[] = [
  {
    id: 'riviera',
    name: 'Riviera',
    swatches: ['#008D91', '#F6DF95', '#C45246'],
    tokens: {
      bgApp: '#F6F3E7',
      surfaceCard: '#FFFDF8',
      inkPrimary: '#172221',
      inkMuted: '#525C59',
      mbankBg: '#008D91',
      mbankText: '#FFFFFF',
      walletBg: '#F6DF95',
      walletText: '#2A2112',
      accent: '#008D91',
      danger: '#C45246',
    },
  },
  {
    id: 'qinzo',
    name: 'Qinzo',
    swatches: ['#FF9E00', '#F4EBCC', '#6FD2D9'],
    tokens: {
      bgApp: '#F7F1DE',
      surfaceCard: '#FFFDF7',
      inkPrimary: '#241D13',
      inkMuted: '#5E5445',
      mbankBg: '#6FD2D9',
      mbankText: '#0F2D30',
      walletBg: '#F4EBCC',
      walletText: '#261B0A',
      accent: '#D98200',
      danger: '#B83B2A',
    },
  },
  {
    id: 'sparkling',
    name: 'Sparkling',
    swatches: ['#005C47', '#FD550A', '#E0F354'],
    tokens: {
      bgApp: '#F4F3EE',
      surfaceCard: '#FFFFFF',
      inkPrimary: '#161E1B',
      inkMuted: '#4F5A55',
      mbankBg: '#005C47',
      mbankText: '#FFFFFF',
      walletBg: '#E0F354',
      walletText: '#1A2408',
      accent: '#005C47',
      danger: '#FD550A',
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    swatches: ['#008C8D', '#C0EBD7', '#FF8A00'],
    tokens: {
      bgApp: '#F1F6F5',
      surfaceCard: '#FFFFFF',
      inkPrimary: '#142323',
      inkMuted: '#4B5D5C',
      mbankBg: '#008C8D',
      mbankText: '#FFFFFF',
      walletBg: '#C0EBD7',
      walletText: '#113026',
      accent: '#008C8D',
      danger: '#D97400',
    },
  },
  {
    id: 'mars-sparkling',
    name: 'Mars Sparkling (Final)',
    swatches: ['#005C47', '#E0F354', '#008C8D'],
    tokens: {
      bgApp: '#F1F6F5',
      surfaceCard: '#FFFFFF',
      inkPrimary: '#142323',
      inkMuted: '#4B5D5C',
      mbankBg: '#005C47',
      mbankText: '#FFFFFF',
      walletBg: '#E0F354',
      walletText: '#142219',
      accent: '#008C8D',
      danger: '#D97400',
    },
  },
];

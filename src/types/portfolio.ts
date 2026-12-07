export type ProjectCategory = 'game' | 'fintech' | 'web' | 'media' | 'ai';

export type ProjectStatus = 'LIVE' | 'IN PROGRESS' | 'BETA' | 'COMING SOON';

export type ProjectTheme = 'navy' | 'blue' | 'emerald' | 'slate' | 'violet';

export interface ProjectMetric {
  label: string;
  value: string;
  accent?: 'blue' | 'red' | 'green' | 'neutral';
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  description: string;
  category: ProjectCategory;
  status: ProjectStatus;
  theme: ProjectTheme;
  featured?: boolean;
  year: string;
  version: string;
  highlights: string[];
  techStack: string[];
  metrics: ProjectMetric[];
  liveUrl?: string;
  githubUrl?: string;
  coverImage?: string;
  logoIcon?: string;
  iconLabel?: string;
}

export const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  game: '게임 · 시뮬레이션',
  fintech: '핀테크 · 자동매매',
  web: '웹 · 생산성',
  media: '미디어 · 콘텐츠',
  ai: 'AI · 실험실',
};

export const STATUS_CONFIG: Record<
  ProjectStatus,
  { label: string; dotColor: string; bgColor: string; textColor: string }
> = {
  LIVE: {
    label: 'LIVE 서비스 중',
    dotColor: '#00C471',
    bgColor: '#E8FAF0',
    textColor: '#008A4E',
  },
  'IN PROGRESS': {
    label: '개발 진행 중',
    dotColor: '#3182F6',
    bgColor: '#E8F3FF',
    textColor: '#1B64DA',
  },
  BETA: {
    label: 'BETA 테스트',
    dotColor: '#FF9500',
    bgColor: '#FFF4E5',
    textColor: '#B86600',
  },
  'COMING SOON': {
    label: '준비 중',
    dotColor: '#8B95A1',
    bgColor: '#F2F4F6',
    textColor: '#4E5968',
  },
};

export const THEME_STYLES: Record<
  ProjectTheme,
  { gradient: string; badgeBg: string; badgeText: string; accent: string }
> = {
  navy: {
    gradient: 'from-[#0B1F3A] via-[#102D52] to-[#173B6B]',
    badgeBg: 'bg-[#0B1F3A]',
    badgeText: 'text-white',
    accent: '#0B1F3A',
  },
  blue: {
    gradient: 'from-[#3182F6] via-[#2272EB] to-[#1B64DA]',
    badgeBg: 'bg-[#E8F3FF]',
    badgeText: 'text-[#1B64DA]',
    accent: '#3182F6',
  },
  emerald: {
    gradient: 'from-[#00A862] via-[#009958] to-[#007D48]',
    badgeBg: 'bg-[#E8FAF0]',
    badgeText: 'text-[#008A4E]',
    accent: '#00C471',
  },
  slate: {
    gradient: 'from-[#202632] via-[#2B3342] to-[#364054]',
    badgeBg: 'bg-[#F2F4F6]',
    badgeText: 'text-[#333D4B]',
    accent: '#333D4B',
  },
  violet: {
    gradient: 'from-[#5B4DF0] via-[#4D3EE0] to-[#3B2CC4]',
    badgeBg: 'bg-[#F0EEFF]',
    badgeText: 'text-[#4D3EE0]',
    accent: '#5B4DF0',
  },
};

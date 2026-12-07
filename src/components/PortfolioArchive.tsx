import { useState } from 'react';
import {
  Search,
  ExternalLink,
  ArrowUpRight,
  Gamepad2,
  TrendingUp,
  Globe,
  Cpu,
  Film,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  STATUS_CONFIG,
  THEME_STYLES,
  type Project,
  type ProjectCategory,
} from '../types/portfolio';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface PortfolioArchiveProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
}

const FILTER_TABS: { id: 'all' | ProjectCategory; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'game', label: '게임 · 시뮬레이션' },
  { id: 'fintech', label: '핀테크 · 자동매매' },
  { id: 'web', label: '웹 · 생산성' },
  { id: 'media', label: '미디어 · 콘텐츠' },
];

function CategoryIcon({ category }: { category: ProjectCategory }) {
  switch (category) {
    case 'game':
      return <Gamepad2 className="h-5 w-5" />;
    case 'fintech':
      return <TrendingUp className="h-5 w-5" />;
    case 'media':
      return <Film className="h-5 w-5" />;
    case 'ai':
      return <Cpu className="h-5 w-5" />;
    default:
      return <Globe className="h-5 w-5" />;
  }
}

export function PortfolioArchive({ projects, onSelectProject }: PortfolioArchiveProps) {
  const { ref, isVisible } = useScrollReveal();
  const [activeCategory, setActiveCategory] = useState<'all' | ProjectCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = projects.filter((project) => {
    const matchesCategory = activeCategory === 'all' || project.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      project.title.toLowerCase().includes(q) ||
      project.subtitle.toLowerCase().includes(q) ||
      project.tagline.toLowerCase().includes(q) ||
      project.techStack.some((t) => t.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <section id="archive" className="bg-white py-24 sm:py-32">
      <div
        ref={ref}
        className={`reveal-block ${isVisible ? 'is-visible' : ''} mx-auto max-w-6xl px-5 sm:px-8`}
      >
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <span className="inline-block rounded-full bg-[#F2F4F6] px-3.5 py-1.5 text-[12px] font-bold tracking-wide text-[#4E5968] mb-4">
              PORTFOLIO ARCHIVE
            </span>
            <h2 className="toss-section-title text-[#191F28]">
              hydro Labs가 만든
              <br />
              모든 프로덕트
            </h2>
          </div>

          {/* Search */}
          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A1]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="프로젝트·기술스택 검색"
              className="w-full rounded-2xl border border-[#E5E8EB] bg-[#F9FAFB] py-2.5 pl-10 pr-4 text-[14px] font-medium text-[#191F28] placeholder-[#8B95A1] outline-none transition-colors focus:border-[#3182F6] focus:bg-white"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mb-10">
          {FILTER_TABS.map((tab) => {
            const active = activeCategory === tab.id;
            const count =
              tab.id === 'all'
                ? projects.length
                : projects.filter((p) => p.category === tab.id).length;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#191F28] text-white shadow-sm'
                    : 'bg-[#F2F4F6] text-[#4E5968] hover:bg-[#E5E8EB]'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[12px] ${active ? 'text-white/75' : 'text-[#8B95A1]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean 2x2 Bento Grid */}
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((project, idx) => {
            const statusStyle = STATUS_CONFIG[project.status];
            const themeStyle = THEME_STYLES[project.theme] ?? THEME_STYLES.navy;
            const spanFull =
              filtered.length > 2 && filtered.length % 2 === 1 && idx === filtered.length - 1;

            return (
              <article
                key={project.id}
                onClick={() => onSelectProject(project)}
                className={`toss-card group flex flex-col overflow-hidden bg-white cursor-pointer ${
                  spanFull ? 'md:col-span-2' : ''
                }`}
              >
                {/* Visual Top Header */}
                {project.coverImage ? (
                  <div className="relative h-52 w-full overflow-hidden bg-[#F2F4F6]">
                    <img
                      src={project.coverImage}
                      alt={project.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/50 to-transparent" />
                    <div className="absolute top-4 left-4 flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold shadow-sm"
                        style={{
                          backgroundColor: statusStyle.bgColor,
                          color: statusStyle.textColor,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: statusStyle.dotColor }}
                        />
                        {statusStyle.label}
                      </span>
                    </div>
                    <span className="absolute top-4 right-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                      {project.version}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`relative flex h-44 flex-col justify-between overflow-hidden bg-gradient-to-tr ${themeStyle.gradient} p-6 text-white`}
                  >
                    {/* Subtle hydro Two-Wave gradient bands */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 600 180"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
                    >
                      <path
                        d="M0,78 C120,48 220,108 360,72 C470,44 540,68 600,56 L600,180 L0,180 Z"
                        fill="rgba(255,255,255,0.08)"
                      />
                      <path
                        d="M0,122 C130,96 240,148 390,114 C495,90 555,112 600,102 L600,180 L0,180 Z"
                        fill="rgba(255,255,255,0.07)"
                      />
                    </svg>

                    <div className="relative z-10 flex items-center justify-between">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: statusStyle.bgColor,
                          color: statusStyle.textColor,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: statusStyle.dotColor }}
                        />
                        {statusStyle.label}
                      </span>
                      <span className="rounded-full bg-[#0B1F3A]/25 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-white/20 backdrop-blur-sm">
                        {project.version}
                      </span>
                    </div>

                    <div className="relative z-10 flex items-end justify-between">
                      <div className="flex items-center gap-3">
                        {project.logoIcon ? (
                          <img
                            src={project.logoIcon}
                            alt={project.title}
                            className="h-12 w-12 rounded-2xl object-contain shadow-md ring-1 ring-white/25"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md ring-1 ring-white/25">
                            <CategoryIcon category={project.category} />
                          </div>
                        )}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                            {CATEGORY_LABELS[project.category]}
                          </p>
                          <p className="text-[18px] font-extrabold tracking-tight text-white">
                            {project.title}
                          </p>
                        </div>
                      </div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                        <ArrowUpRight className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        {project.coverImage && (
                          <h3 className="text-[20px] font-extrabold tracking-tight text-[#191F28] mb-1">
                            {project.title}
                          </h3>
                        )}
                        <p className="text-[14px] font-bold text-[#3182F6]">{project.subtitle}</p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-[15px] leading-[1.6] text-[#4E5968] line-clamp-2">
                      {project.tagline}
                    </p>

                    {/* Metrics */}
                    {project.metrics.length > 0 && (
                      <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-2xl bg-[#F9FAFB] p-3.5">
                        {project.metrics.slice(0, 3).map((m) => (
                          <div key={m.label}>
                            <p className="text-[11px] font-semibold text-[#8B95A1]">{m.label}</p>
                            <p
                              className={`text-[14px] font-extrabold mt-0.5 ${
                                m.accent === 'red'
                                  ? 'text-[#F04452]'
                                  : m.accent === 'blue'
                                    ? 'text-[#3182F6]'
                                    : m.accent === 'green'
                                      ? 'text-[#008A4E]'
                                      : 'text-[#191F28]'
                              }`}
                            >
                              {m.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tech Stack & Footer Link */}
                  <div className="mt-5 flex items-center justify-between gap-3 pt-4 border-t border-[#F2F4F6]">
                    <div className="flex flex-wrap gap-1.5">
                      {project.techStack.slice(0, 3).map((tech) => (
                        <span
                          key={tech}
                          className="rounded-lg bg-[#F2F4F6] px-2.5 py-1 text-[12px] font-semibold text-[#4E5968]"
                        >
                          {tech}
                        </span>
                      ))}
                      {project.techStack.length > 3 && (
                        <span className="rounded-lg bg-[#F2F4F6] px-2 py-1 text-[12px] font-semibold text-[#8B95A1]">
                          +{project.techStack.length - 3}
                        </span>
                      )}
                    </div>

                    {project.liveUrl && (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#E8F3FF] px-3 py-1.5 text-[12px] font-bold text-[#1B64DA] transition-colors hover:bg-[#D4E6FF]"
                      >
                        <span>{project.category === 'media' ? '방문' : '실행'}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <div className="mt-8 rounded-3xl bg-[#F9FAFB] p-10 text-center">
            <p className="text-[16px] font-bold text-[#4E5968]">
              검색 조건에 맞는 프로젝트가 없습니다.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setSearchQuery('');
              }}
              className="mt-3 rounded-xl bg-[#3182F6] px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
            >
              필터 초기화
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

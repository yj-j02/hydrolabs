import { useEffect } from 'react';
import { X, ExternalLink, Code2, CheckCircle2 } from 'lucide-react';
import {
  CATEGORY_LABELS,
  STATUS_CONFIG,
  THEME_STYLES,
  type Project,
} from '../types/portfolio';

interface ProjectDetailModalProps {
  project: Project | null;
  onClose: () => void;
}

export function ProjectDetailModal({ project, onClose }: ProjectDetailModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (project) {
      window.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [project, onClose]);

  if (!project) return null;

  const statusStyle = STATUS_CONFIG[project.status];
  const themeStyle = THEME_STYLES[project.theme] ?? THEME_STYLES.navy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#071426]/55 p-0 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${project.title} 상세 정보`}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-white shadow-[0_32px_80px_rgba(0,0,0,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Cover / Banner */}
        {project.coverImage ? (
          <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-[#0B1F3A]">
            <img
              src={project.coverImage}
              alt={project.title}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/20 to-transparent" />
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/60 cursor-pointer"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="absolute bottom-5 left-6 right-6 text-white">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: statusStyle.bgColor, color: statusStyle.textColor }}
                >
                  {statusStyle.label}
                </span>
                <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold backdrop-blur-md">
                  {CATEGORY_LABELS[project.category]}
                </span>
              </div>
              <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-tight">
                {project.title}
              </h2>
            </div>
          </div>
        ) : (
          <div
            className={`relative overflow-hidden bg-gradient-to-tr ${themeStyle.gradient} px-6 pt-7 pb-8 sm:px-8 text-white`}
          >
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
            <button
              type="button"
              onClick={onClose}
              className="absolute top-5 right-5 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-[#0B1F3A]/25 text-white ring-1 ring-white/20 transition-colors hover:bg-[#0B1F3A]/40 cursor-pointer"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative z-10 flex flex-wrap items-center gap-2 mb-4 pr-12">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                style={{ backgroundColor: statusStyle.bgColor, color: statusStyle.textColor }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: statusStyle.dotColor }}
                />
                {statusStyle.label}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white">
                {CATEGORY_LABELS[project.category]}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white/90">
                {project.year} · {project.version}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              {project.logoIcon && (
                <img
                  src={project.logoIcon}
                  alt={project.title}
                  className="h-12 w-12 rounded-2xl object-contain shadow-md ring-1 ring-white/25"
                />
              )}
              <div>
                <h2 className="text-[26px] sm:text-[32px] font-extrabold tracking-tight">
                  {project.title}
                </h2>
                <p className="mt-1 text-[15px] sm:text-[16px] font-medium text-white/80">
                  {project.subtitle}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 sm:p-8 space-y-7">
          {/* Metrics Grid */}
          {project.metrics.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F9FAFB] p-4 border border-[#F2F4F6]">
              {project.metrics.map((metric) => (
                <div key={metric.label}>
                  <p className="text-[11px] font-semibold text-[#8B95A1]">{metric.label}</p>
                  <p
                    className={`text-[17px] font-extrabold mt-0.5 ${
                      metric.accent === 'red'
                        ? 'text-[#F04452]'
                        : metric.accent === 'blue'
                          ? 'text-[#3182F6]'
                          : metric.accent === 'green'
                            ? 'text-[#008A4E]'
                            : 'text-[#191F28]'
                    }`}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Description */}
          <div>
            <h3 className="text-[13px] font-bold text-[#8B95A1] mb-2">프로젝트 개요</h3>
            <p className="text-[15px] sm:text-[16px] leading-[1.7] text-[#333D4B]">
              {project.description}
            </p>
          </div>

          {/* Highlights */}
          {project.highlights.length > 0 && (
            <div>
              <h3 className="text-[13px] font-bold text-[#8B95A1] mb-3">핵심 구현 기능</h3>
              <ul className="space-y-2.5">
                {project.highlights.map((item, idx) => (
                  <li
                    key={`${project.id}-hl-${idx}`}
                    className="flex items-start gap-2.5 rounded-2xl bg-[#F9FAFB] px-4 py-3 text-[14px] leading-relaxed text-[#333D4B]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3182F6]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Tech Stack */}
          <div>
            <h3 className="text-[13px] font-bold text-[#8B95A1] mb-2.5">기술 스택</h3>
            <div className="flex flex-wrap gap-2">
              {project.techStack.map((tech) => (
                <span
                  key={tech}
                  className="rounded-xl bg-[#F2F4F6] px-3.5 py-1.5 text-[13px] font-semibold text-[#333D4B]"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>

          {/* Footer Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[#E5E8EB]">
            <div className="flex flex-wrap items-center gap-2.5">
              {project.liveUrl && (
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-[#3182F6] px-5 py-3 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(49,130,246,0.28)] transition-colors hover:bg-[#1B64DA]"
                >
                  <span>{project.category === 'media' ? '인스타그램 채널 열기' : '라이브 서비스 열기'}</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              {project.githubUrl && (
                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F4F6] px-4 py-3 text-[14px] font-semibold text-[#333D4B] transition-colors hover:bg-[#E5E8EB]"
                >
                  <Code2 className="h-4 w-4" />
                  <span>GitHub</span>
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl bg-[#F2F4F6] px-5 py-3 text-[14px] font-semibold text-[#4E5968] transition-colors hover:bg-[#E5E8EB] hover:text-[#191F28] cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

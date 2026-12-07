import { ArrowDownRight, LayoutGrid, Sparkles } from 'lucide-react';

interface HeroSectionProps {
  totalProjects: number;
  liveCount: number;
}

export function HeroSection({ totalProjects, liveCount }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden bg-white pt-28 pb-20 sm:pt-36 sm:pb-28">
      {/* Subtle Toss-style ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-[540px] w-[880px] -translate-x-1/2 rounded-full opacity-70 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 35% 35%, rgba(49, 130, 246, 0.12), rgba(11, 31, 58, 0.04) 55%, transparent 75%)',
        }}
      />

      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Editorial Copy */}
          <div className="lg:col-span-7 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E8EB] bg-[#F9FAFB] px-3.5 py-1.5 text-[13px] font-semibold text-[#4E5968] mb-7">
              <img
                src="./logos/hydro_symbol_navy.svg?v=20261206-layered"
                alt=""
                className="h-4 w-4 object-contain"
              />
              <span>hydro LABS · PRODUCT PORTFOLIO</span>
            </div>

            <h1 className="toss-hero-title text-[#191F28] mb-6">
              복잡한 기술을
              <br />
              <span className="text-[#3182F6]">가장 직관적인 경험</span>으로
            </h1>

            <p className="mx-auto lg:mx-0 max-w-xl text-[17px] sm:text-[19px] font-medium leading-[1.65] text-[#4E5968] mb-9">
              장교 커리어와 국방 경영을 담은 <strong className="text-[#191F28] font-bold">THE GENERAL</strong>부터
              감정을 비운 <strong className="text-[#191F28] font-bold">주식 자동매매 엔진</strong>까지.
              hydro Labs가 직접 기획하고 코드로 구현한 프로덕트들을 한곳에 모았습니다.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <a
                href="#general"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#191F28] px-7 py-4 text-[16px] font-semibold text-white shadow-[0_10px_28px_rgba(25,31,40,0.18)] transition-all hover:bg-[#0B1F3A] active:scale-[0.98]"
              >
                <span>대표 프로덕트 보기</span>
                <ArrowDownRight className="h-5 w-5" />
              </a>
              <a
                href="#archive"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F2F4F6] px-7 py-4 text-[16px] font-semibold text-[#333D4B] transition-all hover:bg-[#E5E8EB] active:scale-[0.98]"
              >
                <LayoutGrid className="h-5 w-5 text-[#3182F6]" />
                <span>전체 아카이브 보기</span>
              </a>
            </div>
          </div>

          {/* Right Brand Squircle Visual Cluster */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="relative flex h-[320px] sm:h-[360px] w-full max-w-[380px] items-center justify-center">
              {/* Soft Orbit Ring */}
              <div className="absolute h-64 w-64 sm:h-72 sm:w-72 rounded-full border border-[#3182F6]/15 bg-gradient-to-br from-[#E8F3FF]/60 to-transparent" />

              {/* Main hydro App Icon Squircle */}
              <div className="relative z-10 flex h-36 w-36 sm:h-40 sm:w-40 items-center justify-center rounded-[36px] bg-[#0B1F3A] p-2 shadow-[0_24px_60px_rgba(11,31,58,0.28)] ring-1 ring-white/20">
                <img
                  src="./logos/hydro_app_icon.svg?v=20261206-layered"
                  alt="hydro Labs 앱 아이콘"
                  className="h-full w-full rounded-[28px] object-contain"
                />
              </div>

              {/* Floating Card 1: THE GENERAL */}
              <a
                href="#general"
                className="animate-float absolute -left-2 sm:-left-6 top-6 z-20 flex items-center gap-3 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-4 py-3 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
              >
                <img
                  src="./logos/thegeneral_app_icon.svg?v=20261207-star"
                  alt="THE GENERAL 로고"
                  className="h-10 w-10 rounded-xl object-contain shadow-sm"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-[#191F28]">THE GENERAL</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#00C471]" />
                  </div>
                  <p className="text-[12px] font-medium text-[#6B7684]">장교 커리어 · 국방 경영</p>
                </div>
              </a>

              {/* Floating Card 2: Stock Auto-Trader */}
              <a
                href="#trading"
                className="animate-float-delay absolute -right-2 sm:-right-5 bottom-6 z-20 flex items-center gap-3 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-4 py-3 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
              >
                <img
                  src="./logos/quant_app_icon.svg?v=20261206-layered"
                  alt=""
                  className="h-10 w-10 rounded-xl object-contain shadow-sm"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <img src="./logos/quant_wordmark.svg?v=20261206-layered" alt="hydro Quant" className="h-3 w-auto" />
                    <span className="text-[12px] font-extrabold text-[#F04452]">+38.4%</span>
                  </div>
                  <p className="text-[12px] font-medium text-[#6B7684]">24H 주식 자동매매</p>
                </div>
              </a>

              {/* Floating Pill */}
              <div className="absolute top-3 right-4 z-10 hidden sm:inline-flex items-center gap-1 rounded-full bg-[#E8F3FF] px-3 py-1 text-[11px] font-bold text-[#1B64DA] shadow-sm">
                <Sparkles className="h-3 w-3" />
                <span>IN-HOUSE LAB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Studio Metrics Bar */}
        <div className="mt-16 sm:mt-20 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 rounded-[28px] border border-[#E5E8EB]/80 bg-[#F9FAFB] p-5 sm:p-6">
          <div className="px-3 py-1">
            <p className="text-[12px] font-semibold text-[#8B95A1] mb-1">아카이브 프로덕트</p>
            <p className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-[#191F28]">
              {totalProjects}개
            </p>
          </div>
          <div className="px-3 py-1 md:border-l md:border-[#E5E8EB]">
            <p className="text-[12px] font-semibold text-[#8B95A1] mb-1">실서비스 · 라이브</p>
            <p className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-[#3182F6]">
              {liveCount} Live
            </p>
          </div>
          <div className="px-3 py-1 md:border-l md:border-[#E5E8EB]">
            <p className="text-[12px] font-semibold text-[#8B95A1] mb-1">핵심 빌드 영역</p>
            <p className="text-[18px] sm:text-[22px] font-extrabold tracking-tight text-[#191F28]">
              게임 · 퀀트 · 미디어
            </p>
          </div>
          <div className="px-3 py-1 md:border-l md:border-[#E5E8EB]">
            <p className="text-[12px] font-semibold text-[#8B95A1] mb-1">스튜디오 아이덴티티</p>
            <p className="text-[18px] sm:text-[22px] font-extrabold tracking-tight text-[#0B1F3A]">
              hydro labs
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

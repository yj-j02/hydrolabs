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

          {/* Right Brand Squircle Visual Cluster — All 4 Services Orbiting Hydro */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="relative flex flex-col items-center gap-4 sm:block sm:h-[400px] w-full max-w-[430px]">
              {/* Soft Orbit Ring */}
              <div className="hidden sm:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full border border-[#3182F6]/15 bg-gradient-to-br from-[#E8F3FF]/65 to-transparent" />

              {/* Floating Pill */}
              <div className="sm:absolute sm:-top-1 sm:left-1/2 sm:-translate-x-1/2 z-20 inline-flex items-center gap-1 rounded-full bg-[#E8F3FF] px-3 py-1 text-[11px] font-bold text-[#1B64DA] shadow-sm whitespace-nowrap">
                <Sparkles className="h-3 w-3" />
                <span>IN-HOUSE LAB · {totalProjects} SERVICES</span>
              </div>

              {/* Main hydro App Icon Squircle */}
              <div className="relative sm:absolute sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-10 flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-[30px] sm:rounded-[34px] bg-[#0B1F3A] p-1.5 shadow-[0_24px_60px_rgba(11,31,58,0.28)] ring-1 ring-white/20">
                <img
                  src="./logos/hydro_app_icon.svg?v=20261206-layered"
                  alt="hydro Labs 앱 아이콘"
                  className="h-full w-full rounded-[24px] sm:rounded-[26px] object-contain"
                />
              </div>

              {/* 4 Service Cards: clean 2x2 grid on <640px mobile, floating orbit on >=640px */}
              <div className="grid grid-cols-2 gap-2.5 w-full sm:contents">
                {/* Card 1 (Top-Left): THE GENERAL */}
                <a
                  href="#general"
                  className="sm:animate-float sm:absolute sm:-left-6 sm:top-8 z-20 flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
                >
                  <img
                    src="./logos/thegeneral_app_icon.svg?v=20261207-star"
                    alt="THE GENERAL 로고"
                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-contain shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11.5px] sm:text-[12.5px] font-bold text-[#191F28] truncate">
                        THE GENERAL
                      </span>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00C471]" />
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#6B7684] truncate">
                      장교 커리어 · 국방
                    </p>
                  </div>
                </a>

                {/* Card 2 (Top-Right): Nagi Clips */}
                <a
                  href="#archive"
                  className="sm:animate-float-delay sm:absolute sm:-right-6 sm:top-10 z-20 flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
                >
                  <img
                    src="./logos/nagiclips_app_icon.svg?v=20261207-nagi"
                    alt="나기 클립 로고"
                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-contain shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11.5px] sm:text-[12.5px] font-bold text-[#191F28] truncate">
                        나기 클립
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-[#3182F6] whitespace-nowrap">
                        2,500만+
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#6B7684] truncate">
                      숏폼 번역 · 1.7만+
                    </p>
                  </div>
                </a>

                {/* Card 3 (Bottom-Left): Overload */}
                <a
                  href="./overload/"
                  className="sm:animate-float-delay sm:absolute sm:-left-6 sm:bottom-16 z-20 flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
                >
                  <img
                    src="./logos/overload_app_icon.svg"
                    alt="Overload 로고"
                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-contain shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11.5px] sm:text-[12.5px] font-bold text-[#191F28] truncate">
                        Overload
                      </span>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00C471]" />
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#6B7684] truncate">
                      맨몸 · 중량 풀업 트래커
                    </p>
                  </div>
                </a>

                {/* Card 4 (Bottom-Right): hydro Quant */}
                <a
                  href="#trading"
                  className="sm:animate-float sm:absolute sm:-right-5 sm:bottom-16 z-20 flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
                >
                  <img
                    src="./logos/quant_app_icon.svg?v=20261206-layered"
                    alt="hydro Quant 로고"
                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-contain shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <img
                        src="./logos/quant_wordmark.svg?v=20261206-layered"
                        alt="hydro Quant"
                        className="h-2.5 sm:h-3 w-auto"
                      />
                      <span className="text-[10.5px] sm:text-[11.5px] font-extrabold text-[#F04452] whitespace-nowrap">
                        +38.4%
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#6B7684] truncate">
                      24H 주식 자동매매
                    </p>
                  </div>
                </a>

                {/* Card 5 (Bottom-Center): flow */}
                <a
                  href="./flow/"
                  className="col-span-2 mx-auto w-full max-w-[230px] sm:w-auto sm:max-w-none sm:animate-float-delay sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:-bottom-4 z-20 flex items-center gap-2 sm:gap-2.5 rounded-2xl border border-[#E5E8EB]/90 bg-white/95 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_14px_34px_rgba(0,27,55,0.1)] backdrop-blur-md transition-transform hover:scale-105"
                >
                  <img
                    src="./logos/flow_app_icon.svg?v=20261208-flow"
                    alt="flow 로고"
                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl object-contain shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <img
                        src="./logos/flow_wordmark.svg?v=20261208-flow"
                        alt="hydro flow"
                        className="h-2.5 sm:h-3 w-auto"
                      />
                      <span className="rounded-full bg-[#E8F3FF] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#1B64DA] whitespace-nowrap">
                        BETA
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#6B7684] truncate">
                      마감·일정 통합 대시보드
                    </p>
                  </div>
                </a>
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

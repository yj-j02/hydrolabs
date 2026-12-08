import { Waves, Layers, Rocket, ArrowUpRight } from 'lucide-react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { InstagramIcon } from './InstagramIcon';

const PILLARS = [
  {
    icon: Waves,
    number: '01',
    title: 'Fluid Architecture',
    subtitle: '유연하게 흐르되 본질이 단단한 기술',
    desc: '게임 엔진부터 금융 자동매매 봇까지, 도메인 경계 없이 가장 적합한 기술 스택을 조합해 빠르게 프로덕트로 구현합니다.',
  },
  {
    icon: Layers,
    number: '02',
    title: 'Frictionless UX',
    subtitle: '복잡함은 감추고 직관만 남기는 설계',
    desc: '방대한 전장 데이터와 금융 퀀트 지표도 누구나 첫 화면에서 즉시 이해하고 조작할 수 있도록 명쾌한 인터페이스를 추구합니다.',
  },
  {
    icon: Rocket,
    number: '03',
    title: 'Ship & Iterate',
    subtitle: '상상을 실행 가능한 결과물로 증명',
    desc: '기획서에 머무르지 않고 직접 플레이하고 투자하며 매일 개선해 나가는 살아있는 실험실, 그것이 hydro Labs입니다.',
  },
];

export function BrandPhilosophy() {
  const { ref, isVisible } = useScrollReveal();

  return (
    <section id="brand" className="relative overflow-hidden bg-[#0B1F3A] py-24 sm:py-32 text-white">
      {/* Subtle Navy Radial Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-[480px] w-[560px] rounded-full opacity-40 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(49, 130, 246, 0.35), transparent 70%)',
        }}
      />

      <div
        ref={ref}
        className={`reveal-block ${isVisible ? 'is-visible' : ''} relative mx-auto max-w-6xl px-5 sm:px-8`}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <img
                src="./logos/hydro_logo_white.svg?v=20261206-layered"
                alt="hydro"
                className="h-8 sm:h-10 w-auto object-contain"
              />
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-bold tracking-[0.14em] text-white/90">
                LABS
              </span>
              <a
                href="https://www.instagram.com/team_hydro_labs/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[12px] font-semibold text-white/90 transition-colors hover:bg-white/20 hover:text-white"
              >
                <InstagramIcon className="h-3.5 w-3.5 text-[#F472B6]" />
                <span>@team_hydro_labs</span>
                <ArrowUpRight className="h-3 w-3 opacity-75" />
              </a>
            </div>

            <h2 className="toss-section-title text-white">
              물처럼 스며들고,
              <br />
              엔진처럼 움직이는 프로덕트
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-3xl border border-white/15 bg-white/6 p-4 backdrop-blur-md">
            <div className="flex shrink-0 items-center -space-x-2">
              <img
                src="./logos/hydro_app_icon.svg?v=20261206-layered"
                alt="hydro Labs"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
              <img
                src="./logos/thegeneral_app_icon.svg?v=20261207-star"
                alt="THE GENERAL"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
              <img
                src="./logos/quant_app_icon.svg?v=20261206-layered"
                alt="hydro Quant"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
              <img
                src="./logos/nagiclips_app_icon.svg?v=20261207-nagi"
                alt="나기 클립 (Nagi Clips)"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
              <img
                src="./logos/overload_app_icon.svg"
                alt="Overload"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
              <img
                src="./logos/flow_app_icon.svg?v=20261208-flow"
                alt="flow"
                className="h-12 w-12 shrink-0 rounded-2xl object-contain shadow-lg ring-2 ring-[#0B1F3A]"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-[#60A5FA]">hydro BRAND FAMILY</p>
              <p className="text-[15px] font-semibold text-white">Two-Wave Identity</p>
              <p className="text-[12px] text-white/60">hydro labs · THE GENERAL · hydro Quant · Nagi Clips · Overload · flow</p>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.number}
                className="rounded-[28px] border border-white/12 bg-white/[0.04] p-7 transition-all duration-300 hover:bg-white/[0.08] hover:border-white/25"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3182F6]/20 text-[#60A5FA]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="text-[13px] font-extrabold tracking-widest text-white/35">
                    {pillar.number}
                  </span>
                </div>
                <p className="text-[12px] font-bold tracking-wide text-[#60A5FA] mb-1">
                  {pillar.title}
                </p>
                <h3 className="text-[20px] font-bold text-white mb-3">{pillar.subtitle}</h3>
                <p className="text-[14px] sm:text-[15px] leading-relaxed text-white/70">
                  {pillar.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

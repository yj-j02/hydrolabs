import { useState } from 'react';
import { ExternalLink, Shield, Radio, Anchor, Award, ChevronRight } from 'lucide-react';
import type { Project } from '../types/portfolio';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface FlagshipGeneralProps {
  project?: Project;
  onSelectProject: (project: Project) => void;
}

interface CareerStage {
  id: string;
  tabLabel: string;
  krRank: string;
  usRank: string;
  role: string;
  mission: string;
  readiness: number;
  combatRating: string;
  commandFocus: string;
}

const CAREER_STAGES: CareerStage[] = [
  {
    id: 'o1',
    tabLabel: '01 소위 임관',
    krRank: '육·해·공군 소위 (O-1)',
    usRank: '2nd Lieutenant / Ensign',
    role: '초임 야전 지휘관 · 정기 진급심사 트랙',
    mission: '임관 직후 병과별 실무 보직 수행 및 위기 대응 안건 결재를 통해 장기복무·진급 평점을 확보하세요.',
    readiness: 76,
    combatRating: 'A-',
    commandFocus: '사관학교 · ROTC · 3사관 루트',
  },
  {
    id: 'fleet',
    tabLabel: '02 3D 해전 지휘',
    krRank: '함대 사령관 · 제독',
    usRank: 'Strike Group Commander',
    role: 'Three.js r170 현대전 · 서해 72시간 캠페인',
    mission: '이지스 방공망, 함대공 미사일 요격, 함재기 출격을 브라우저 3D 전장에서 직접 지휘합니다.',
    readiness: 92,
    combatRating: 'S',
    commandFocus: '실시간 3D 미사일 · 이지스 방공',
  },
  {
    id: 'general',
    tabLabel: '03 5성 원수',
    krRank: '대한민국 원수 (5성)',
    usRank: 'General of the Army (O-11)',
    role: '합동 워룸 · 전시 총력전 최고사령관',
    mission: '육·해·공 3군 합동 전력을 조율하고 글로벌 랭킹 하드코어 모드에서 최단 연차 기록에 도전하세요.',
    readiness: 98,
    combatRating: 'SS',
    commandFocus: '합동 워룸 · Supabase 글로벌 랭킹',
  },
  {
    id: 'minister',
    tabLabel: '04 장관·대통령',
    krRank: '국방부장관 · 대통령',
    usRank: 'SecDef · Commander-in-Chief',
    role: '국정 운영 · 청문회 · 자필 서명 결재',
    mission: '청문회 통과 후 직접 그리는 투명 서명 패드와 65종 풀 보이스 나레이션으로 국방·국정을 통수합니다.',
    readiness: 100,
    combatRating: 'MAX',
    commandFocus: '65종 보이스 · 자필 서명 시스템',
  },
];

export function FlagshipGeneral({ project, onSelectProject }: FlagshipGeneralProps) {
  const { ref, isVisible } = useScrollReveal();
  const [selectedStageId, setSelectedStageId] = useState<string>('fleet');
  const [faction, setFaction] = useState<'KR' | 'US'>('KR');

  const stage = CAREER_STAGES.find((s) => s.id === selectedStageId) ?? CAREER_STAGES[1];
  const liveUrl = project?.liveUrl ?? 'https://yj-j02.github.io/the-general/';

  return (
    <section id="general" className="bg-white py-24 sm:py-32">
      <div
        ref={ref}
        className={`reveal-block ${isVisible ? 'is-visible' : ''} mx-auto max-w-6xl px-5 sm:px-8`}
      >
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3FF] px-3.5 py-1.5 text-[12px] font-bold tracking-wide text-[#1B64DA] mb-5">
              <span>FLAGSHIP 01</span>
              <span className="text-[#3182F6]/40">•</span>
              <span>GAME &amp; 3D SIMULATION</span>
            </div>

            <h2 className="toss-section-title text-[#191F28] mb-5">
              소위에서 대통령까지,
              <br />
              브라우저에서 펼쳐지는
              <br />
              <span className="text-[#0B1F3A]">거대한 전략 지휘</span>
            </h2>

            <p className="text-[16px] sm:text-[17px] leading-[1.7] text-[#4E5968] mb-7">
              <strong className="text-[#191F28] font-bold">THE GENERAL (Steel Tide)</strong>는
              한·미 3군 장교 커리어 시뮬레이션과 Three.js 기반 3D 해전을 결합한 웹 게임입니다.
              설치 없이 브라우저 하나로 임관부터 진급심사, 3D 방공 전투, 대통령 국정운영까지
              이어지는 방대한 서사를 경험할 수 있습니다.
            </p>

            {/* Key Chips */}
            <div className="flex flex-wrap gap-2 mb-8">
              {['65종 풀 보이스 나레이션', 'Three.js 3D 해전', '라이브 SVG 캐릭터', 'Supabase 글로벌 랭킹'].map(
                (feature) => (
                  <span
                    key={feature}
                    className="rounded-xl bg-[#F2F4F6] px-3.5 py-2 text-[13px] font-semibold text-[#333D4B]"
                  >
                    {feature}
                  </span>
                )
              )}
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#3182F6] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_22px_rgba(49,130,246,0.28)] transition-all hover:bg-[#1B64DA] active:scale-[0.98]"
              >
                <span>브라우저에서 바로 플레이</span>
                <ExternalLink className="h-4 w-4" />
              </a>

              {project && (
                <button
                  type="button"
                  onClick={() => onSelectProject(project)}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F2F4F6] px-5 py-3.5 text-[15px] font-semibold text-[#333D4B] transition-colors hover:bg-[#E5E8EB] cursor-pointer"
                >
                  <span>상세 아키텍처</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Right Interactive Command Console Preview */}
          <div className="lg:col-span-7">
            <div className="rounded-[32px] bg-[#0B1F3A] p-5 sm:p-7 text-white shadow-[0_28px_64px_rgba(11,31,58,0.24)] ring-1 ring-white/10">
              {/* Console Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 mb-5">
                <div className="flex items-center gap-3">
                  <img
                    src="./logos/thegeneral_logo_bar.svg?v=20261207-star"
                    alt="THE GENERAL"
                    className="h-7 sm:h-8 w-auto object-contain"
                  />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-bold text-white/75">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#00C471]" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00C471]" />
                    </span>
                    LIVE
                  </span>
                </div>

                {/* KR / US Faction Switcher */}
                <div className="inline-flex rounded-xl bg-white/10 p-1">
                  <button
                    type="button"
                    onClick={() => setFaction('KR')}
                    className={`rounded-lg px-3 py-1 text-[12px] font-bold transition-all cursor-pointer ${
                      faction === 'KR'
                        ? 'bg-white text-[#0B1F3A] shadow-sm'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    🇰🇷 대한민국 국군
                  </button>
                  <button
                    type="button"
                    onClick={() => setFaction('US')}
                    className={`rounded-lg px-3 py-1 text-[12px] font-bold transition-all cursor-pointer ${
                      faction === 'US'
                        ? 'bg-white text-[#0B1F3A] shadow-sm'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    🇺🇸 미합중국군
                  </button>
                </div>
              </div>

              {/* Career Stage Selector Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
                {CAREER_STAGES.map((item) => {
                  const active = item.id === stage.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedStageId(item.id)}
                      className={`rounded-xl px-3 py-2.5 text-left text-[12px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#3182F6] text-white shadow-[0_6px_18px_rgba(49,130,246,0.4)]'
                          : 'bg-white/5 text-white/65 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {item.tabLabel}
                    </button>
                  );
                })}
              </div>

              {/* Active Stage Tactical Card */}
              <div className="rounded-2xl bg-[#071426]/85 p-5 sm:p-6 border border-white/10 mb-5">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div>
                    <p className="text-[12px] font-bold text-[#60A5FA] mb-1">
                      {faction === 'KR' ? 'ROK ARMED FORCES TRACK' : 'US ARMED FORCES TRACK'}
                    </p>
                    <h3 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-white">
                      {faction === 'KR' ? stage.krRank : stage.usRank}
                    </h3>
                    <p className="text-[13px] font-medium text-white/65 mt-0.5">{stage.role}</p>
                  </div>

                  <div className="rounded-2xl bg-white/8 px-4 py-2.5 text-right border border-white/10">
                    <p className="text-[11px] font-semibold text-white/55">작전 지휘 등급</p>
                    <p className="text-[20px] font-extrabold text-[#00E58B]">{stage.combatRating}</p>
                  </div>
                </div>

                <p className="text-[14px] leading-relaxed text-white/80 mb-5">{stage.mission}</p>

                {/* Readiness Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-[12px] font-semibold mb-2">
                    <span className="text-white/65">전투 준비태세 · 커리어 성취도</span>
                    <span className="text-[#60A5FA] font-bold">{stage.readiness}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3182F6] to-[#00E58B] transition-all duration-500"
                      style={{ width: `${stage.readiness}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Telemetry Row */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                <div className="rounded-2xl bg-white/6 p-3.5 border border-white/8">
                  <div className="flex items-center gap-1.5 text-[#60A5FA] mb-1">
                    <Anchor className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-bold">핵심 시스템</span>
                  </div>
                  <p className="text-[12px] sm:text-[13px] font-semibold text-white/90 truncate">
                    {stage.commandFocus}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/6 p-3.5 border border-white/8">
                  <div className="flex items-center gap-1.5 text-[#00E58B] mb-1">
                    <Radio className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-bold">보이스 · SFX</span>
                  </div>
                  <p className="text-[12px] sm:text-[13px] font-semibold text-white/90">
                    65종 나레이션
                  </p>
                </div>
                <div className="rounded-2xl bg-white/6 p-3.5 border border-white/8">
                  <div className="flex items-center gap-1.5 text-[#FBBF24] mb-1">
                    <Shield className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-bold">명예의 전당</span>
                  </div>
                  <p className="text-[12px] sm:text-[13px] font-semibold text-white/90 flex items-center gap-1">
                    <Award className="h-3.5 w-3.5 text-[#FBBF24]" />
                    <span>실시간 랭킹</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

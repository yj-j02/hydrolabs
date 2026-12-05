import { useState } from 'react';
import { ChevronRight, ShieldCheck, Zap, Activity } from 'lucide-react';
import type { Project } from '../types/portfolio';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface FlagshipTradingProps {
  project?: Project;
  onSelectProject: (project: Project) => void;
}

interface StrategyPreset {
  id: string;
  name: string;
  market: string;
  returnRate: string;
  winRate: string;
  sharpe: string;
  mdd: string;
  pathD: string;
  areaD: string;
  endY: number;
  logs: { ticker: string; action: string; detail: string; isProfit?: boolean }[];
}

const STRATEGIES: StrategyPreset[] = [
  {
    id: 'volatility',
    name: '변동성 돌파 v2',
    market: 'KRX · 코스닥 대형주',
    returnRate: '+38.4%',
    winRate: '68.4%',
    sharpe: '2.14',
    mdd: '-6.8%',
    pathD: 'M 0 116 C 36 112, 64 98, 92 102 C 122 106, 150 78, 182 82 C 214 86, 240 54, 274 56 C 306 58, 332 30, 360 22',
    areaD:
      'M 0 116 C 36 112, 64 98, 92 102 C 122 106, 150 78, 182 82 C 214 86, 240 54, 274 56 C 306 58, 332 30, 360 22 L 360 140 L 0 140 Z',
    endY: 22,
    logs: [
      { ticker: '005930 삼성전자', action: '변동성 돌파 매수', detail: '체결 완료 · 목표가 도달', isProfit: true },
      { ticker: '000660 SK하이닉스', action: '트레일링 익절', detail: '+4.82% 실현', isProfit: true },
      { ticker: 'RISK GUARD', action: '일일 손실한도 감시', detail: '정상 가동 (0.0% 초과)' },
    ],
  },
  {
    id: 'momentum',
    name: '미국 기술주 모멘텀',
    market: 'NASDAQ 100 자동 리밸런싱',
    returnRate: '+52.1%',
    winRate: '64.2%',
    sharpe: '2.41',
    mdd: '-9.4%',
    pathD: 'M 0 122 C 35 118, 65 106, 95 92 C 130 76, 152 94, 184 72 C 218 48, 244 60, 276 38 C 308 18, 334 22, 360 12',
    areaD:
      'M 0 122 C 35 118, 65 106, 95 92 C 130 76, 152 94, 184 72 C 218 48, 244 60, 276 38 C 308 18, 334 22, 360 12 L 360 140 L 0 140 Z',
    endY: 12,
    logs: [
      { ticker: 'NVDA', action: '트레일링 스탑 익절', detail: '+6.40% 분할 청산', isProfit: true },
      { ticker: 'AAPL', action: '지정가 분할 매수', detail: '20MA 지지 반등 포착', isProfit: true },
      { ticker: 'FX MACRO', action: 'USD/KRW 환율 연동', detail: '헤지 비율 자동 조정' },
    ],
  },
  {
    id: 'allweather',
    name: '방어형 올웨더 퀀트',
    market: '미국 ETF · 국채 · 금 분산',
    returnRate: '+21.7%',
    winRate: '74.8%',
    sharpe: '2.65',
    mdd: '-3.9%',
    pathD: 'M 0 112 C 45 108, 75 96, 110 92 C 145 88, 175 78, 210 74 C 245 70, 275 56, 310 50 C 332 46, 348 40, 360 36',
    areaD:
      'M 0 112 C 45 108, 75 96, 110 92 C 145 88, 175 78, 210 74 C 245 70, 275 56, 310 50 C 332 46, 348 40, 360 36 L 360 140 L 0 140 Z',
    endY: 36,
    logs: [
      { ticker: 'QQQ / TLT', action: '월간 리밸런싱', detail: '목표 비중 오차 0.2% 이내', isProfit: true },
      { ticker: 'GLD', action: '변동성 헷지 편입', detail: '포트폴리오 MDD 방어', isProfit: true },
      { ticker: 'CIRCUIT BREAKER', action: '변동성 경보 체크', detail: '안정 구간 유지 중' },
    ],
  },
];

export function FlagshipTrading({ project, onSelectProject }: FlagshipTradingProps) {
  const { ref, isVisible } = useScrollReveal();
  const [selectedId, setSelectedId] = useState<string>('momentum');
  const [engineRunning, setEngineRunning] = useState<boolean>(true);

  const strategy = STRATEGIES.find((s) => s.id === selectedId) ?? STRATEGIES[1];

  return (
    <section id="trading" className="bg-[#F9FAFB] py-24 sm:py-32">
      <div
        ref={ref}
        className={`reveal-block ${isVisible ? 'is-visible' : ''} mx-auto max-w-6xl px-5 sm:px-8`}
      >
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Interactive Toss-Securities-Style Widget */}
          <div className="order-2 lg:order-1 lg:col-span-7">
            <div className="rounded-[32px] border border-[#E5E8EB] bg-white p-6 sm:p-8 shadow-[0_20px_54px_rgba(0,27,55,0.06)]">
              {/* Top Engine Header & Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[17px] font-extrabold text-[#191F28]">
                      Hydro Quant Engine
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        engineRunning
                          ? 'bg-[#E8FAF0] text-[#008A4E]'
                          : 'bg-[#F2F4F6] text-[#6B7684]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          engineRunning ? 'bg-[#00C471]' : 'bg-[#8B95A1]'
                        }`}
                      />
                      {engineRunning ? '자동매매 가동 중' : '시뮬레이션 대기'}
                    </span>
                  </div>
                  <p className="text-[13px] font-medium text-[#8B95A1] mt-0.5">{strategy.market}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setEngineRunning((prev) => !prev)}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full p-1 transition-colors cursor-pointer ${
                    engineRunning ? 'bg-[#3182F6]' : 'bg-[#D1D6DB]'
                  }`}
                  aria-label="자동매매 엔진 상태 전환"
                >
                  <span
                    className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-300 ${
                      engineRunning ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Strategy Selector Pills */}
              <div className="flex flex-wrap gap-2 mb-6">
                {STRATEGIES.map((item) => {
                  const active = item.id === strategy.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`rounded-full px-4 py-2 text-[13px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#191F28] text-white shadow-sm'
                          : 'bg-[#F2F4F6] text-[#4E5968] hover:bg-[#E5E8EB]'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>

              {/* Return Highlight + Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-[#F9FAFB] p-4 mb-5">
                <div>
                  <p className="text-[11px] font-semibold text-[#8B95A1] mb-0.5">누적 백테스트 수익</p>
                  <p className="text-[22px] font-extrabold tracking-tight text-[#F04452]">
                    {strategy.returnRate}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#8B95A1] mb-0.5">전략 승률</p>
                  <p className="text-[20px] font-extrabold tracking-tight text-[#191F28]">
                    {strategy.winRate}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#8B95A1] mb-0.5">Sharpe Ratio</p>
                  <p className="text-[20px] font-extrabold tracking-tight text-[#3182F6]">
                    {strategy.sharpe}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#8B95A1] mb-0.5">최대 낙폭 (MDD)</p>
                  <p className="text-[20px] font-extrabold tracking-tight text-[#4E5968]">
                    {strategy.mdd}
                  </p>
                </div>
              </div>

              {/* Toss-Securities-Style Smooth Equity Curve SVG */}
              <div className="relative mb-6 rounded-2xl border border-[#F2F4F6] bg-gradient-to-b from-[#FFF9FA] to-white px-4 pt-4 pb-2">
                <div className="flex items-center justify-between text-[12px] font-semibold text-[#8B95A1] mb-2">
                  <span>시뮬레이션 누적 자산 곡선 (12M)</span>
                  <span className="text-[#F04452] font-bold">목표 수익 트랙 정상</span>
                </div>
                <svg
                  viewBox="0 0 360 140"
                  className="h-36 w-full overflow-visible"
                  role="img"
                  aria-label="전략 백테스트 수익률 곡선"
                >
                  <defs>
                    <linearGradient id="quantAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F04452" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#F04452" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  {/* Subtle guide lines */}
                  <line x1="0" y1="35" x2="360" y2="35" stroke="#E5E8EB" strokeDasharray="4 4" />
                  <line x1="0" y1="75" x2="360" y2="75" stroke="#E5E8EB" strokeDasharray="4 4" />
                  <line x1="0" y1="115" x2="360" y2="115" stroke="#E5E8EB" strokeDasharray="4 4" />

                  <path d={strategy.areaD} fill="url(#quantAreaGrad)" className="transition-all duration-500" />
                  <path
                    d={strategy.pathD}
                    fill="none"
                    stroke="#F04452"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  <circle cx="360" cy={strategy.endY} r="5.5" fill="#F04452" />
                  <circle cx="360" cy={strategy.endY} r="11" fill="#F04452" opacity="0.2" />
                </svg>
              </div>

              {/* Execution Log */}
              <div className="space-y-2.5">
                <p className="text-[12px] font-bold text-[#8B95A1]">실시간 엔진 체결 &amp; 리스크 로그</p>
                {strategy.logs.map((log) => (
                  <div
                    key={log.ticker}
                    className="flex items-center justify-between rounded-2xl bg-[#F9FAFB] px-4 py-3 transition-colors hover:bg-[#F2F4F6]"
                  >
                    <div>
                      <p className="text-[14px] font-bold text-[#191F28]">{log.ticker}</p>
                      <p className="text-[12px] font-medium text-[#6B7684]">{log.action}</p>
                    </div>
                    <span
                      className={`rounded-xl px-3 py-1 text-[12px] font-bold ${
                        log.isProfit
                          ? 'bg-[#FEECEE] text-[#F04452]'
                          : 'bg-[#E8F3FF] text-[#1B64DA]'
                      }`}
                    >
                      {log.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Editorial Copy */}
          <div className="order-1 lg:order-2 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FEECEE] px-3.5 py-1.5 text-[12px] font-bold tracking-wide text-[#F04452] mb-5">
              <span>FLAGSHIP 02</span>
              <span className="text-[#F04452]/40">•</span>
              <span>FINTECH &amp; AUTO-TRADING</span>
            </div>

            <h2 className="toss-section-title text-[#191F28] mb-5">
              감정을 비우고
              <br />
              원칙으로 수익을 지키는
              <br />
              <span className="text-[#3182F6]">주식 자동매매 앱</span>
            </h2>

            <p className="text-[16px] sm:text-[17px] leading-[1.7] text-[#4E5968] mb-8">
              <strong className="text-[#191F28] font-bold">Hydro Quant (Nexus)</strong>는
              국내·미국 증시의 변동성과 매크로 지표를 실시간으로 추적해 사전에 검증된 퀀트
              규칙대로 자동 매수·분할 익절·손절을 집행합니다.
            </p>

            {/* 3 Clean Feature Rows */}
            <div className="space-y-4 mb-8">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#3182F6]">
                  <Zap className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">24시간 무인 시그널 체결</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    변동성 돌파와 모멘텀 지표를 감지해 한국·미국 장 시간대에 맞춰 주문을 실행합니다.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8FAF0] text-[#008A4E]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">자동 리스크 가드 &amp; 서킷 브레이커</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    트레일링 스탑과 일일 최대 손실 제한으로 예기치 못한 급락장에서도 계좌를 방어합니다.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F2F4F6] text-[#333D4B]">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">투명한 백테스트 &amp; 매크로 통합</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    환율·금리·지수 선물과 전략별 과거 성과를 한눈에 검증한 뒤 실전 투입합니다.
                  </p>
                </div>
              </div>
            </div>

            {project && (
              <button
                type="button"
                onClick={() => onSelectProject(project)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#191F28] px-6 py-3.5 text-[15px] font-semibold text-white transition-all hover:bg-[#0B1F3A] active:scale-[0.98] cursor-pointer"
              >
                <span>자동매매 아키텍처 보기</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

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
    id: 'soxl-dip',
    name: 'SOXL 급락 -10% · 지정가',
    market: '레버리지 ETF 급락 반등 · NH 모의 자동매매',
    returnRate: '+38.4%',
    winRate: '68.4%',
    sharpe: '2.14',
    mdd: '-6.8%',
    pathD: 'M 0 116 C 36 112, 64 98, 92 102 C 122 106, 150 78, 182 82 C 214 86, 240 54, 274 56 C 306 58, 332 30, 360 22',
    areaD:
      'M 0 116 C 36 112, 64 98, 92 102 C 122 106, 150 78, 182 82 C 214 86, 240 54, 274 56 C 306 58, 332 30, 360 22 L 360 140 L 0 140 Z',
    endY: 22,
    logs: [
      { ticker: 'SOXL', action: '지정가 -5% 매수 체결', detail: '전날 종가 -10% 조건 충족', isProfit: true },
      { ticker: 'NH PLUG', action: '실시간 WebSocket 수신', detail: '체결 · 잔고 동기화 정상' },
      { ticker: 'TELEGRAM BOT', action: '/정지 안전장치 대기 중', detail: '1회·일일 매수 한도 감시' },
    ],
  },
  {
    id: 'soxl-rsi',
    name: 'SOXL RSI 30 과매도',
    market: 'RSI(14) ≤ 30 + 익절/손절 · 20년 백테스트',
    returnRate: '+52.1%',
    winRate: '64.2%',
    sharpe: '2.41',
    mdd: '-9.4%',
    pathD: 'M 0 122 C 35 118, 65 106, 95 92 C 130 76, 152 94, 184 72 C 218 48, 244 60, 276 38 C 308 18, 334 22, 360 12',
    areaD:
      'M 0 122 C 35 118, 65 106, 95 92 C 130 76, 152 94, 184 72 C 218 48, 244 60, 276 38 C 308 18, 334 22, 360 12 L 360 140 L 0 140 Z',
    endY: 12,
    logs: [
      { ticker: 'SOXL', action: '장중 익절 +15% 도달', detail: '목표가 시장가 청산', isProfit: true },
      { ticker: 'STB ENGINE', action: '60%/40% 기간 분리 검증', detail: '과최적화 방지 통과', isProfit: true },
      { ticker: 'RISK GUARD', action: '연속 실패 자동 정지 감시', detail: '정상 가동 (0회 연속 실패)' },
    ],
  },
  {
    id: 'trend-200',
    name: '200일선 추세 · 터틀 돌파',
    market: 'SPY/QQQ 추세 추종 · 60%/40% 검증',
    returnRate: '+21.7%',
    winRate: '74.8%',
    sharpe: '2.65',
    mdd: '-3.9%',
    pathD: 'M 0 112 C 45 108, 75 96, 110 92 C 145 88, 175 78, 210 74 C 245 70, 275 56, 310 50 C 332 46, 348 40, 360 36',
    areaD:
      'M 0 112 C 45 108, 75 96, 110 92 C 145 88, 175 78, 210 74 C 245 70, 275 56, 310 50 C 332 46, 348 40, 360 36 L 360 140 L 0 140 Z',
    endY: 36,
    logs: [
      { ticker: 'QQQ / SPY', action: '20일 최고 종가 돌파', detail: '다음 날 시가 진입 대기', isProfit: true },
      { ticker: 'RISK VaR', action: '폭락 시나리오 시뮬레이션', detail: 'S&P 베타 · VaR 95% 정상' },
      { ticker: 'TELEGRAM BOT', action: '장 마감 일일 리포트 전송', detail: '연결 완료' },
    ],
  },
];

export function FlagshipTrading({ project, onSelectProject }: FlagshipTradingProps) {
  const { ref, isVisible } = useScrollReveal();
  const [selectedId, setSelectedId] = useState<string>('soxl-dip');
  const [engineRunning, setEngineRunning] = useState<boolean>(true);

  const strategy = STRATEGIES.find((s) => s.id === selectedId) ?? STRATEGIES[0];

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
                <div className="flex items-center gap-3">
                  <img
                    src="./logos/quant_app_icon.svg?v=20261206-layered"
                    alt=""
                    className="h-10 w-10 rounded-xl object-contain shadow-sm"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <img src="./logos/quant_wordmark.svg?v=20261206-layered" alt="hydro Quant" className="h-4 w-auto" />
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
              <strong className="text-[#191F28] font-bold">hydro Quant</strong>는 NH투자증권
              나무증권 PLUG Open API와 Python FastAPI 로컬 엔진을 연동해, 20년 백테스트로
              검증한 퀀트 전략을 실제 HTS 매매와 자동매매로 이어주는 데스크톱 플랫폼입니다.
            </p>

            {/* 3 Clean Feature Rows */}
            <div className="space-y-4 mb-8">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#3182F6]">
                  <Zap className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">NH 나무증권 API · 실전 HTS</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    실시간 WebSocket 시세와 10단계 호가, 2단계 확인 안전 주문 및 잔고 동기화를 한 화면에 통합했습니다.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8FAF0] text-[#008A4E]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">다중 안전장치 &amp; 텔레그램 /정지</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    1회·일일 매수 한도, 연속 실패 자동 정지, 텔레그램 실시간 체결 보고와 원격 비상 정지를 지원합니다.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F2F4F6] text-[#333D4B]">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#191F28]">20년 MTM 백테스트 전략 빌더</h3>
                  <p className="text-[14px] text-[#6B7684] mt-0.5">
                    급락 매수 DIP 엔진과 60%/40% 기간 분리 검증으로 과최적화를 걸러낸 뒤 자동매매에 투입합니다.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <a
                href="./quant/"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#3182F6] px-6 py-3.5 text-[15px] font-semibold text-white transition-all hover:bg-[#1B64DA] active:scale-[0.98]"
              >
                <span>시장 화면 열어보기</span>
                <ChevronRight className="h-4 w-4" />
              </a>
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
      </div>
    </section>
  );
}

import { ArrowUpRight, Code2, Sparkles } from 'lucide-react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { InstagramIcon } from './InstagramIcon';

interface MakerSectionProps {
  totalProjects: number;
}

const BUILD_LOG = [
  {
    title: 'flow · 마감·일정 통합 대시보드 출시',
    date: '2026.12',
    desc: '학업·취활(28卒)·근로·일상을 마감 물통과 주간 부하 수위로 통합 시각화하고 Two-Wave 물방울 패밀리 로고를 적용했습니다.',
  },
  {
    title: 'THE GENERAL · Liquid Glass v2 전면 개편',
    date: '2026.12',
    desc: '결재 중심 UX와 데이터 차트를 전면에 세우고 Soft Star 패밀리 브랜드로 리뉴얼했습니다.',
  },
  {
    title: 'hydro Quant · 개인용 HTS v3 & 자동매매',
    date: '2026 Q4',
    desc: '초기 Stock In U를 디벨롭해 복잡한 40여 개 메뉴를 덜어내고, 내가 매일 쓰는 4개 핵심 화면과 안전 제어를 담았습니다.',
  },
  {
    title: 'Overload & Stock In U 개발',
    date: '2026 Q2–Q4',
    desc: '근력·볼륨 트래커 Overload와 한·미 증시 대시보드 Stock In U를 직접 쓰기 위해 개발했습니다.',
  },
  {
    title: '나기 클립 (@nagi.clips_kr) 채널 운영',
    date: '2025–2026',
    desc: '일본 숏폼 드라마·크리에이터 번역 큐레이션으로 팔로워 1.7만+ · 누적 2~3천만 뷰를 기록했습니다.',
  },
];

export function MakerSection({ totalProjects }: MakerSectionProps) {
  const { ref, isVisible } = useScrollReveal();

  return (
    <section id="maker" className="scroll-mt-16 bg-white py-24 sm:py-28">
      <div
        ref={ref}
        className={`reveal-block ${isVisible ? 'is-visible' : ''} mx-auto max-w-6xl px-5 sm:px-8`}
      >
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-[12px] font-extrabold tracking-[0.14em] text-[#3182F6] uppercase">
              MAKER ARCHIVE · DEVELOPER
            </p>
            <h2 className="toss-section-title text-[#191F28]">
              일상의 필요와 소소한 재미를 만듭니다
            </h2>
          </div>
          <p className="text-[14px] font-medium text-[#6B7684]">
            hydro Labs 개인 포트폴리오 · 제작 기록
          </p>
        </div>

        {/* Top Row: Maker Profile Hero + 4 Bento Metrics */}
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] mb-6">
          <div className="rounded-[28px] border border-[#E5E8EB] bg-gradient-to-br from-[#F9FAFB] to-[#F2F6FC] p-7 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#0B1F3A] to-[#1B4D89] text-white font-black text-[20px] tracking-tight shadow-[0_12px_24px_rgba(11,31,58,0.22)]">
                YJ
              </div>
              <div>
                <p className="text-[12px] font-extrabold tracking-[0.08em] text-[#3182F6] uppercase mb-1">
                  SOLO MAKER · @YJ-J02
                </p>
                <h3 className="text-[22px] sm:text-[25px] font-extrabold tracking-[-0.03em] text-[#191F28] mb-2">
                  필요하면 직접 만들고 즐기는 기록 공간
                </h3>
                <p className="text-[14.5px] leading-[1.65] text-[#4E5968]">
                  거창한 기술 스택보다 당장 일상에 필요한 도구와 직접 플레이해 보고 싶은 소소한
                  재미를 위해 만듭니다. AI 바이브 코딩을 활용해 아이디어를 빠르게 화면으로 꺼내
                  놓고 직접 쓰면서 조금씩 다듬고 있습니다.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {['일상의 작은 도구', '소소한 웹 게임', '개인 퀀트 실험', '숏폼 미디어 운영'].map(
                (tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#E5E8EB] bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-[#333D4B]"
                  >
                    {tag}
                  </span>
                ),
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            <div className="rounded-[24px] bg-[#0B1F3A] p-5 sm:p-6 text-white flex flex-col justify-between shadow-[0_12px_32px_rgba(11,31,58,0.16)]">
              <span className="text-[12px] font-semibold text-[#93C5FD]">LIVE PRODUCTS</span>
              <div>
                <b className="mt-2 block text-[26px] sm:text-[28px] font-extrabold tracking-[-0.03em]">
                  {totalProjects}개 프로젝트
                </b>
                <small className="mt-1 block text-[12px] text-white/70">
                  웹 게임 · HTS · 피트니스 · 미디어 · flow
                </small>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#E5E8EB] bg-white p-5 sm:p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(0,27,55,0.03)]">
              <span className="text-[12px] font-semibold text-[#8B95A1]">MEDIA REACH</span>
              <div>
                <b className="mt-2 block text-[26px] sm:text-[28px] font-extrabold tracking-[-0.03em] text-[#191F28]">
                  2,500만+ 뷰
                </b>
                <small className="mt-1 block text-[12px] text-[#4E5968]">
                  @nagi.clips_kr · 팔로워 1.7만+
                </small>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#E5E8EB] bg-white p-5 sm:p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(0,27,55,0.03)]">
              <span className="text-[12px] font-semibold text-[#8B95A1]">HOW I BUILD</span>
              <div>
                <b className="mt-2 flex items-center gap-1.5 text-[22px] sm:text-[24px] font-extrabold tracking-[-0.03em] text-[#191F28]">
                  <Sparkles className="h-5 w-5 text-[#3182F6] shrink-0" />
                  <span>바이브 코딩</span>
                </b>
                <small className="mt-1 block text-[12px] text-[#4E5968]">
                  상상을 바로 구현하고 써보는 과정
                </small>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#E5E8EB] bg-white p-5 sm:p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(0,27,55,0.03)]">
              <span className="text-[12px] font-semibold text-[#8B95A1]">FOCUS AREA</span>
              <div>
                <b className="mt-2 block text-[22px] sm:text-[24px] font-extrabold tracking-[-0.03em] text-[#191F28]">
                  일상 · 재미 · 기록
                </b>
                <small className="mt-1 block text-[12px] text-[#4E5968]">
                  만들고 쓰면서 남기는 작업 로그
                </small>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Row: Build Log Timeline + Personal Contact & Links */}
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="rounded-[28px] border border-[#E5E8EB] bg-white p-7 sm:p-8 shadow-[0_10px_30px_rgba(0,27,55,0.03)]">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#191F28]">
                Build Log · 제작 연대기
              </h3>
              <span className="text-[12.5px] font-semibold text-[#8B95A1]">최근 활동 기록</span>
            </div>

            <div className="ml-1.5 border-l-2 border-[#E5E8EB] pl-5 flex flex-col gap-5">
              {BUILD_LOG.map((item) => (
                <div key={item.title} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[27px] top-[5px] h-2.5 w-2.5 rounded-full bg-[#3182F6] ring-4 ring-[#DBEAFE]"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <b className="text-[15px] font-bold text-[#191F28]">{item.title}</b>
                    <small className="text-[12px] font-bold text-[#3182F6]">{item.date}</small>
                  </div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#4E5968]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[28px] border border-[#E5E8EB] bg-white p-7 sm:p-8 shadow-[0_10px_30px_rgba(0,27,55,0.03)] flex flex-col justify-between gap-5">
            <div>
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#191F28]">
                  Contact · 개인 채널
                </h3>
                <span className="text-[12.5px] font-semibold text-[#8B95A1]">소통 & 아카이브</span>
              </div>

              <div className="flex flex-col gap-2.5">
                <a
                  href="https://www.instagram.com/yeioutd/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between rounded-2xl border border-[#3182F6]/25 bg-[#E8F3FF]/55 px-4 py-3.5 transition-all hover:border-[#3182F6]/50 hover:bg-[#E8F3FF]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white shadow-sm">
                      <InstagramIcon className="h-4 w-4 text-[#E1306C]" />
                    </div>
                    <div>
                      <b className="block text-[14px] font-bold text-[#191F28]">개인 Instagram</b>
                      <small className="text-[12px] font-semibold text-[#1B64DA]">@yeioutd</small>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#1B64DA] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>

                <a
                  href="https://www.instagram.com/team_hydro_labs/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between rounded-2xl border border-[#E5E8EB] bg-[#F9FAFB] px-4 py-3 transition-colors hover:border-[#D1D6DB] hover:bg-[#F2F4F6]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#E5E8EB]">
                      <InstagramIcon className="h-4 w-4 text-[#E1306C]" />
                    </div>
                    <div>
                      <b className="block text-[13.5px] font-bold text-[#191F28]">
                        hydro Labs 공식 계정
                      </b>
                      <small className="text-[12px] text-[#4E5968]">@team_hydro_labs</small>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#8B95A1] group-hover:text-[#191F28]" />
                </a>

                <a
                  href="https://github.com/yj-j02"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between rounded-2xl border border-[#E5E8EB] bg-[#F9FAFB] px-4 py-3 transition-colors hover:border-[#D1D6DB] hover:bg-[#F2F4F6]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#E5E8EB] text-[#191F28]">
                      <Code2 className="h-4 w-4" />
                    </div>
                    <div>
                      <b className="block text-[13.5px] font-bold text-[#191F28]">GitHub 저장소</b>
                      <small className="text-[12px] text-[#4E5968]">github.com/yj-j02</small>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#8B95A1] group-hover:text-[#191F28]" />
                </a>

                <a
                  href="https://www.instagram.com/nagi.clips_kr/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between rounded-2xl border border-[#E5E8EB] bg-[#F9FAFB] px-4 py-3 transition-colors hover:border-[#D1D6DB] hover:bg-[#F2F4F6]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#E5E8EB]">
                      <InstagramIcon className="h-4 w-4 text-[#E1306C]" />
                    </div>
                    <div>
                      <b className="block text-[13.5px] font-bold text-[#191F28]">나기 클립</b>
                      <small className="text-[12px] text-[#4E5968]">@nagi.clips_kr</small>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#8B95A1] group-hover:text-[#191F28]" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E8EB] bg-[#F9FAFB] px-4 py-3.5">
              <p className="text-[11.5px] font-extrabold tracking-[0.06em] text-[#3182F6] uppercase mb-1">
                Why hydro? · 이름의 의미
              </p>
              <p className="text-[12.5px] leading-relaxed text-[#4E5968]">
                다한증(<b className="font-semibold text-[#191F28]">Hyperhidrosis</b>)이 있어
                이름의 &lsquo;Hydro&rsquo;에서 따온 브랜드입니다. 일상의 작은 특징도 유쾌하게
                풀어내어 물처럼 자연스럽게 흐르는 제품을 만들자는 뜻을 담았습니다.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

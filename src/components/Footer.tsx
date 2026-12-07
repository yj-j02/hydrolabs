import { Download, Code2, ArrowUpRight } from 'lucide-react';
import { InstagramIcon } from './InstagramIcon';

export function Footer() {
  return (
    <footer className="border-t border-[#E5E8EB] bg-[#F9FAFB] py-14 sm:py-16">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-10 pb-10 border-b border-[#E5E8EB]">
          {/* Brand Info */}
          <div className="max-w-sm">
            <div className="flex items-center gap-2.5 mb-4">
              <img
                src="./logos/hydro_logo_navy.svg?v=20261206-layered"
                alt="hydro labs"
                className="h-6 w-auto object-contain"
              />
              <span className="rounded-full bg-[#E5E8EB] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#4E5968]">
                LABS
              </span>
            </div>
            <p className="text-[14px] leading-relaxed text-[#6B7684]">
              장교 커리어 시뮬레이션부터 퀀트 자동매매 시스템까지, 아이디어를 단단한 소프트웨어로
              구현하는 인디 프로덕트 스튜디오입니다.
            </p>
          </div>

          {/* Navigation & Brand Kit Links */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 text-[14px]">
            <div>
              <p className="font-bold text-[#191F28] mb-3">프로덕트</p>
              <ul className="space-y-2 text-[#6B7684]">
                <li>
                  <a href="#general" className="hover:text-[#191F28] transition-colors">
                    THE GENERAL
                  </a>
                </li>
                <li>
                  <a href="#trading" className="hover:text-[#191F28] transition-colors">
                    hydro Quant 자동매매
                  </a>
                </li>
                <li>
                  <a href="#archive" className="hover:text-[#191F28] transition-colors">
                    전체 아카이브
                  </a>
                </li>
                <li>
                  <a href="#maker" className="hover:text-[#191F28] transition-colors">
                    개발자 · Maker
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-[#191F28] mb-3">브랜드 키트</p>
              <ul className="space-y-2 text-[#6B7684]">
                <li>
                  <a
                    href="./logos/hydro_logo_navy.svg?v=20261206-layered"
                    download="hydro_logo_navy.svg"
                    className="inline-flex items-center gap-1 hover:text-[#3182F6] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Navy 로고 SVG</span>
                  </a>
                </li>
                <li>
                  <a
                    href="./logos/hydro_logo_white.svg?v=20261206-layered"
                    download="hydro_logo_white.svg"
                    className="inline-flex items-center gap-1 hover:text-[#3182F6] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>White 로고 SVG</span>
                  </a>
                </li>
                <li>
                  <a
                    href="./logos/hydro_app_icon.png?v=20261206-layered"
                    download="hydro_app_icon.png"
                    className="inline-flex items-center gap-1 hover:text-[#3182F6] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>앱 아이콘 PNG</span>
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-[#191F28] mb-3">커넥트</p>
              <ul className="space-y-2 text-[#6B7684]">
                <li>
                  <a
                    href="https://www.instagram.com/yeioutd/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[#E1306C] transition-colors"
                  >
                    <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />
                    <span>개인 Instagram (@yeioutd)</span>
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.instagram.com/team_hydro_labs/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[#E1306C] transition-colors"
                  >
                    <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />
                    <span>Instagram (@team_hydro_labs)</span>
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.instagram.com/nagi.clips_kr/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[#E1306C] transition-colors"
                  >
                    <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />
                    <span>나기 클립 (@nagi.clips_kr)</span>
                  </a>
                </li>
                <li>
                  <a
                    href="https://yj-j02.github.io/the-general/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[#3182F6] transition-colors"
                  >
                    <span>THE GENERAL 플레이</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/yj-j02"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[#191F28] transition-colors"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>GitHub</span>
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-[#8B95A1]">
          <p>© 2026 hydro Labs. All rights reserved.</p>
          <a
            href="hydrolabs-admin:open"
            className="font-medium text-[#6B7684] transition-colors hover:text-[#191F28]"
          >
            관리자 실행 · 내 PC
          </a>
          <a
            href="https://www.instagram.com/team_hydro_labs/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[#6B7684] hover:text-[#191F28] transition-colors"
          >
            <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />
            <span>@team_hydro_labs</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

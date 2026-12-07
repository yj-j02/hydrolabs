import { useState, useEffect } from 'react';
import { ArrowUpRight, Code2, Menu, X } from 'lucide-react';
import { InstagramIcon } from './InstagramIcon';

const NAV_LINKS = [
  { label: 'THE GENERAL', href: '#general' },
  { label: '주식 자동매매', href: '#trading' },
  { label: '전체 포트폴리오', href: '#archive' },
  { label: 'hydro Labs', href: '#brand' },
  { label: '개발자 · Maker', href: '#maker' },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'border-b border-[#E5E8EB]/80 bg-white/85 backdrop-blur-xl shadow-[0_4px_24px_rgba(0,27,55,0.04)]'
          : 'bg-white/70 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        {/* Brand Logo */}
        <a
          href="#"
          className="flex items-center gap-2.5 group focus:outline-none"
          aria-label="hydro Labs 홈으로 이동"
        >
          <img
            src="./logos/hydro_logo_navy.svg?v=20261206-layered"
            alt="hydro"
            className="h-6 sm:h-[26px] w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <span className="rounded-full bg-[#F2F4F6] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.08em] text-[#4E5968]">
            LABS
          </span>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1" aria-label="주 메뉴">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-xl px-3.5 py-2 text-[15px] font-semibold text-[#4E5968] transition-colors hover:bg-[#F2F4F6] hover:text-[#191F28]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <a
            href="https://www.instagram.com/team_hydro_labs/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#F2F4F6] px-3.5 py-2 text-[13px] font-semibold text-[#333D4B] transition-colors hover:bg-[#E5E8EB] hover:text-[#191F28]"
          >
            <InstagramIcon className="h-4 w-4 text-[#E1306C]" />
            <span>@team_hydro_labs</span>
          </a>

          <a
            href="https://github.com/yj-j02"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3182F6] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_rgba(49,130,246,0.28)] transition-all hover:bg-[#1B64DA] active:scale-[0.98]"
          >
            <Code2 className="h-4 w-4" />
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-xl p-2 text-[#4E5968] hover:bg-[#F2F4F6] cursor-pointer"
            aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E5E8EB] bg-white px-5 py-4 shadow-lg">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[15px] font-semibold text-[#333D4B] hover:bg-[#F2F4F6]"
              >
                {item.label}
              </a>
            ))}
            <a
              href="https://www.instagram.com/team_hydro_labs/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-1 inline-flex items-center gap-2 rounded-xl bg-[#F9FAFB] px-3 py-2.5 text-[15px] font-semibold text-[#191F28] hover:bg-[#F2F4F6]"
            >
              <InstagramIcon className="h-4 w-4 text-[#E1306C]" />
              <span>Instagram @team_hydro_labs</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

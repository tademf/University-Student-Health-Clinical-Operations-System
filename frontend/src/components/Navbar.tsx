import React, { useState, useRef, useEffect } from 'react';
import { useClinic } from '../context/ClinicContext';
import type { ActiveTab } from '../types/clinic';
import {
  UserPlus,
  Globe,
  ChevronDown,
  UserCheck,
  Shield,
  GraduationCap,
  Menu,
  X,
  Activity,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { canAccessTab, getHomeTab } from '../auth/permissions';

interface NavbarProps {
  onOpenRegisterModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenRegisterModal }) => {
  const { activeTab, setActiveTab, language, setLanguage } = useClinic();
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const role = localStorage.getItem('mau_role');
  const isStaff = role !== null && role !== 'STUDENT';
  const isAdmin = role === 'ADMIN';
  const isLoggedOut = !localStorage.getItem('mau_admin_token');
  const isKiosk = new URLSearchParams(window.location.search).has('studentId');
  const isStudent = role === 'STUDENT';

  const toggleLanguage = () => setLanguage(language === 'en' ? 'am' : 'en');

  const handleLogout = () => {
    localStorage.removeItem('mau_admin_token');
    localStorage.removeItem('mau_role');
    localStorage.removeItem('mau_active_tab');
    window.location.reload();
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowMobileMenu(false);
        setShowMoreMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const allPrimaryLinks: { id: ActiveTab; labelEn: string; labelAm: string }[] = [
    { id: 'DASHBOARD', labelEn: 'Overview', labelAm: 'አጠቃላይ' },
    { id: 'RECEPTION', labelEn: 'Reception', labelAm: 'የተማሪ ቅበላ' },
    { id: 'TRIAGE_QUEUE', labelEn: 'Triage Queue', labelAm: 'ቅበላና ሰልፍ' },
    { id: 'CONSULTATION', labelEn: 'Doctor OPD', labelAm: 'የሐኪም ክፍል' },
    { id: 'EXAM_CERTIFICATES', labelEn: 'Exam Excuses', labelAm: 'የፈተና ማስረጃ' },
    { id: 'CAMPUS_SURVEILLANCE', labelEn: 'Outbreak Radar', labelAm: 'ወረርሽኝ ራዳር' },
  ];

  const allSecondaryLinks: { id: ActiveTab; labelEn: string; labelAm: string; category: string }[] = [
    { id: 'LABORATORY', labelEn: 'Clinical Laboratory', labelAm: 'የላቦራቶሪ ክፍል', category: 'Diagnostics' },
    { id: 'PHARMACY', labelEn: 'Campus Pharmacy', labelAm: 'የግቢው ፋርማሲ', category: 'Dispensary' },
    { id: 'OBSERVATION_WARD', labelEn: 'Observation Ward', labelAm: 'የማቆያ አልጋዎች', category: 'Inpatient' },
    { id: 'EMERGENCY_DISPATCH', labelEn: 'Ambulance & Blood Bank', labelAm: 'አምቡላንስና ደም ባንክ', category: 'EMS' },
    { id: 'STUDENT_PORTAL', labelEn: 'Student Self-Service Kiosk', labelAm: 'የተማሪዎች ራስ-አገዝ ፖርታል', category: 'Self-Service' },
  ];

  const primaryLinks = isStudent
    ? allSecondaryLinks.filter((l) => l.id === 'STUDENT_PORTAL')
    : allPrimaryLinks.filter((l) => canAccessTab(role, l.id));

  const secondaryLinks = isStudent
    ? []
    : allSecondaryLinks.filter((l) => canAccessTab(role, l.id));

  const isSecondaryActive = secondaryLinks.some((link) => link.id === activeTab);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Brand */}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab(isKiosk ? 'STUDENT_PORTAL' : getHomeTab(role));
          }}
          className="group flex items-center gap-2.5 whitespace-nowrap focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-700 to-emerald-800 text-white shadow-sm ring-1 ring-teal-900/10 transition-transform group-hover:scale-[1.03]">
            <Activity className="h-4.5 w-4.5" />
          </span>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-bold tracking-tight text-slate-900">
              MAU CareSync
            </span>
            <span className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              {language === 'am' ? 'የግቢ ጤና ማዕከል' : 'Campus Health'}
            </span>
          </div>
        </a>

        {/* Desktop Primary Nav (floating rail) */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1"
        >
          {primaryLinks.map((link) => {
            const isActive = activeTab === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => setActiveTab(link.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative rounded-lg px-3.5 py-2 text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-50/90 font-semibold text-teal-900'
                    : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                {language === 'am' ? link.labelAm : link.labelEn}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-[11px] h-[2px] rounded-full bg-teal-700"
                  />
                )}
              </button>
            );
          })}

          {secondaryLinks.length > 0 && (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((prev) => !prev)}
                aria-expanded={showMoreMenu}
                aria-haspopup="menu"
                className={`relative flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                  isSecondaryActive
                    ? 'bg-teal-50/90 font-semibold text-teal-900'
                    : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span>{language === 'am' ? 'ተጨማሪ' : 'More Units'}</span>
                <ChevronDown
                  className={`mt-0.5 h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    showMoreMenu ? 'rotate-180 text-teal-700' : ''
                  }`}
                />
                {isSecondaryActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-[11px] h-[2px] rounded-full bg-teal-700"
                  />
                )}
              </button>

              {showMoreMenu && (
                <div
                  role="menu"
                  className="absolute left-0 mt-3 w-72 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl ring-1 ring-slate-950/5 z-50"
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {language === 'am' ? 'የክሊኒኩ አገልግሎቶች' : 'Campus Health Directorate'}
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {secondaryLinks.map((link) => {
                      const isActive = activeTab === link.id;
                      return (
                        <button
                          key={link.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab(link.id);
                            setShowMoreMenu(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-teal-50/90 font-semibold text-teal-900'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{language === 'am' ? link.labelAm : link.labelEn}</span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                            {link.category}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Desktop Actions & Mobile Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <a
            href="https://unifed-smart-campus.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden xl:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            title="MAU Smart Campus Portal"
          >
            <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
            <span>{language === 'am' ? 'ስማርት ካምፓስ' : 'Smart Campus'}</span>
            <ExternalLink className="h-3 w-3 text-slate-400" />
          </a>

          <button
            type="button"
            onClick={toggleLanguage}
            title={language === 'en' ? 'ወደ አማርኛ ቀይር' : 'Switch to English'}
            className="hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-slate-400" />
            <span>{language === 'en' ? 'አማርኛ' : 'EN'}</span>
          </button>

          <span className="mx-1 hidden h-5 w-px bg-slate-200 lg:block" aria-hidden="true" />

          {!isKiosk && (isAdmin || isLoggedOut) && (
            <button
              type="button"
              onClick={() => setActiveTab('ADMIN')}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'ADMIN'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
              title={isLoggedOut ? 'Login' : 'Admin Management Portal'}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>
                {language === 'am'
                  ? isLoggedOut
                    ? 'ግባ'
                    : 'አስተዳዳሪ'
                  : isLoggedOut
                  ? 'Login'
                  : 'Admin'}
              </span>
            </button>
          )}

          {isStaff && (
            <button
              type="button"
              onClick={() => setActiveTab('STUDENT_PORTAL')}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'STUDENT_PORTAL'
                  ? 'bg-teal-800 text-white shadow-xs'
                  : 'bg-teal-50/80 text-teal-800 ring-1 ring-teal-200/80 hover:bg-teal-100/80'
              }`}
              title="Switch to Student Kiosk View"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{language === 'am' ? 'የተማሪ ፖርታል' : 'Kiosk'}</span>
            </button>
          )}

          {!isKiosk && !isLoggedOut && (
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{language === 'am' ? 'ውጣ' : 'Logout'}</span>
            </button>
          )}

          {role === 'RECEPTION' && (
            <button
              type="button"
              onClick={onOpenRegisterModal}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-teal-900 active:scale-[0.99] cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{language === 'am' ? 'ተማሪ መዝግብ' : 'Register Student'}</span>
            </button>
          )}

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setShowMobileMenu((prev) => !prev)}
            className="flex lg:hidden items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            aria-label={showMobileMenu ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={showMobileMenu}
            aria-controls="mobile-navigation"
          >
            {showMobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation overlay and slide-out panel */}
      {showMobileMenu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 h-full w-full bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setShowMobileMenu(false)}
            aria-label="Close navigation menu"
          />

          <aside
            id="mobile-navigation"
            className="absolute right-0 top-0 flex h-full w-[min(86vw,360px)] flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-2xl"
            aria-label="Mobile navigation"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-800 text-white">
                  <Activity className="h-4 w-4" />
                </span>
                <span className="text-base font-bold text-slate-900">MAU CareSync</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 p-4">
              <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {language === 'am' ? 'ዋና ምናሌ' : 'Main Menu'}
              </p>

              {[...primaryLinks, ...secondaryLinks].map((link) => {
                const isActive = activeTab === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(link.id);
                      setShowMobileMenu(false);
                      setShowMoreMenu(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                      isActive
                        ? 'bg-teal-50 font-semibold text-teal-900 ring-1 ring-teal-200/60'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{language === 'am' ? link.labelAm : link.labelEn}</span>
                    {isActive && <span className="h-2 w-2 rounded-full bg-teal-700" />}
                  </button>
                );
              })}

              <div className="my-3 border-t border-slate-100 pt-3 space-y-1">
                {!isKiosk && (isAdmin || isLoggedOut) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('ADMIN');
                      setShowMobileMenu(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Shield className="h-4 w-4 text-slate-400" />
                    <span>
                      {isLoggedOut
                        ? language === 'am'
                          ? 'ግባ'
                          : 'Login'
                        : language === 'am'
                        ? 'አስተዳዳሪ'
                        : 'Admin'}
                    </span>
                  </button>
                )}

                {isStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('STUDENT_PORTAL');
                      setShowMobileMenu(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-teal-800 hover:bg-teal-50"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>{language === 'am' ? 'የተማሪ ፖርታል' : 'Student Kiosk'}</span>
                  </button>
                )}

                {role === 'RECEPTION' && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileMenu(false);
                      onOpenRegisterModal();
                    }}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-teal-900"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>{language === 'am' ? 'ተማሪ መዝግብ' : 'Register Student'}</span>
                  </button>
                )}
              </div>
            </nav>

            <div className="space-y-2 border-t border-slate-200/80 bg-slate-50/60 p-4">
              <button
                type="button"
                onClick={toggleLanguage}
                className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Globe className="h-4 w-4 text-slate-400" />
                <span>{language === 'en' ? 'Switch to Amharic' : 'Switch to English'}</span>
              </button>

              <a
                href="https://unifed-smart-campus.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5">
                  <GraduationCap className="h-4 w-4 text-slate-400" />
                  <span>Smart Campus</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>

              {!isKiosk && !isLoggedOut && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200/80 hover:bg-rose-100"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </header>
  );
};
import React, { useState, useRef, useEffect } from 'react';
import { useClinic } from '../context/ClinicContext';
import type { ActiveTab } from '../types/clinic';
import { UserPlus, Globe, ChevronDown, UserCheck, Shield, GraduationCap } from 'lucide-react';
import { canAccessTab, getHomeTab } from '../auth/permissions';

interface NavbarProps {
  onOpenRegisterModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenRegisterModal }) => {
  const { activeTab, setActiveTab, language, setLanguage } = useClinic();
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const role = localStorage.getItem('mau_role');
  const isStaff = role !== null && role !== 'STUDENT';
  const isAdmin = role === 'ADMIN';
  const isLoggedOut = !localStorage.getItem('mau_admin_token');
  const isKiosk = new URLSearchParams(window.location.search).has('studentId');

  const toggleLanguage = () => setLanguage(language === 'en' ? 'am' : 'en');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const allPrimaryLinks: { id: ActiveTab; labelEn: string; labelAm: string }[] = [
    { id: 'DASHBOARD', labelEn: 'Overview', labelAm: 'አጠቃላይ' },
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

  const isStudent = role === 'STUDENT';

  // For STUDENT: show Student Portal as the primary link; hide the rest
  const primaryLinks = isStudent
    ? allSecondaryLinks.filter(l => l.id === 'STUDENT_PORTAL')
    : allPrimaryLinks.filter(l => canAccessTab(role, l.id));

  const secondaryLinks = isStudent
    ? []
    : allSecondaryLinks.filter(l => canAccessTab(role, l.id));

  const isSecondaryActive = secondaryLinks.some(link => link.id === activeTab);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-3.5 backdrop-blur-md">
      <a
        href="#"
        onClick={(e) => { e.preventDefault(); setActiveTab(isKiosk ? 'STUDENT_PORTAL' : getHomeTab(role)); }}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
      >
        MAU CareSync
      </a>

      <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
        {primaryLinks.map((link) => {
          const isActive = activeTab === link.id;
          return (
            <button
              key={link.id}
              onClick={() => setActiveTab(link.id)}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                isActive ? 'text-teal-800 font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {language === 'am' ? link.labelAm : link.labelEn}
            </button>
          );
        })}

        {secondaryLinks.length > 0 && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className={`flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                isSecondaryActive ? 'text-teal-800 font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{language === 'am' ? 'ተጨማሪ ክፍሎች' : 'More Units'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {showMoreMenu && (
              <div className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl z-50 animate-fade-in text-xs">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {language === 'am' ? 'የክሊኒኩ አገልግሎቶች' : 'Campus Health Directorate'}
                </div>
                <div className="space-y-0.5 mt-1">
                  {secondaryLinks.map((link) => {
                    const isActive = activeTab === link.id;
                    return (
                      <button
                        key={link.id}
                        onClick={() => {
                          setActiveTab(link.id);
                          setShowMoreMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-teal-50 text-teal-900 font-bold' : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{language === 'am' ? link.labelAm : link.labelEn}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{link.category}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </nav>

      <div className="flex items-center gap-2.5">
        {!isKiosk && (isAdmin || isLoggedOut) && (
          <button
            onClick={() => setActiveTab('ADMIN')}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'ADMIN'
                ? 'bg-slate-800 text-white shadow-inner'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
            }`}
            title={isLoggedOut ? 'Login' : 'Admin Management Portal'}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{language === 'am' ? (isLoggedOut ? 'ግባ' : 'አስተዳዳሪ') : (isLoggedOut ? 'Login' : 'Admin')}</span>
          </button>
        )}

        {isStaff && (
          <button
            onClick={() => setActiveTab('STUDENT_PORTAL')}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'STUDENT_PORTAL'
                ? 'bg-teal-900 text-white'
                : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200'
            }`}
            title="Switch to Student Kiosk View"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{language === 'am' ? 'የተማሪ ፖርታል' : 'Student Kiosk'}</span>
          </button>
        )}

        <a
          href="https://unifed-smart-campus.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
          title="MAU Smart Campus Portal"
        >
          <GraduationCap className="w-3.5 h-3.5 text-slate-600" />
          <span>{language === 'am' ? 'ስማርት ካምፓስ' : 'Smart Campus'}</span>
        </a>

        <button
          onClick={toggleLanguage}
          title={language === 'en' ? 'ወደ አማርኛ ቀይር' : 'Switch to English'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <Globe className="w-3.5 h-3.5 text-slate-600" />
          <span>{language === 'en' ? 'አማርኛ' : 'English'}</span>
        </button>

        {!isKiosk && !isLoggedOut && (
          <button
            onClick={() => {
              localStorage.removeItem('mau_admin_token');
              localStorage.removeItem('mau_role');
              localStorage.removeItem('mau_active_tab');
              window.location.reload();
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            Logout
          </button>
        )}

        {['ADMIN', 'RECEPTION', 'NURSE'].includes(role || '') && (
          <button
            onClick={onOpenRegisterModal}
            className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{language === 'am' ? '+ ተማሪ መዝግብ' : '+ Register Student'}</span>
          </button>
        )}
      </div>
    </header>
  );
};
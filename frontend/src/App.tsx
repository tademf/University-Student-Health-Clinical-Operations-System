import React, { useState, useEffect } from 'react';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { ReceptionDashboardView } from './components/ReceptionDashboardView';
import { TriageQueueView } from './components/TriageQueueView';
import { DoctorConsultationView } from './components/DoctorConsultationView';
import { MedicalCertificateView } from './components/MedicalCertificateView';
import { LaboratoryView } from './components/LaboratoryView';
import { PharmacyView } from './components/PharmacyView';
import { ObservationWardView } from './components/ObservationWardView';
import { CampusSurveillanceView } from './components/CampusSurveillanceView';
import { EmergencyDispatchView } from './components/EmergencyDispatchView';
import { StudentPortalView } from './components/StudentPortalView';
import { NewStudentModal } from './components/NewStudentModal';
import { ExcuseSlipModal } from './components/ExcuseSlipModal';
import { LoginView } from './components/LoginView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { canAccessTab } from './auth/permissions';

function ClinicMain() {
  const { activeTab, language, setActiveTab } = useClinic();
  const role = localStorage.getItem('mau_role');
  const token = localStorage.getItem('mau_admin_token');
  const isAdmin = role === 'ADMIN';

  const isKiosk = new URLSearchParams(window.location.search).has('studentId');
  const isLoginPage = !isKiosk && !token;
  const effectiveTab = isKiosk ? 'STUDENT_PORTAL' : activeTab;
  // Self-heal: a saved tab with no valid session → show login (non-kiosk only)
  useEffect(() => {
    if (isKiosk) return;
    const hasToken = !!localStorage.getItem('mau_admin_token');
    const hasRole = !!localStorage.getItem('mau_role');
    if (!hasToken && (hasRole || activeTab !== 'ADMIN')) {
      localStorage.removeItem('mau_role');
      localStorage.removeItem('mau_active_tab');
      setActiveTab('ADMIN');
    }
  }, [isKiosk, activeTab]);
  useEffect(() => {
    if (!isKiosk) return;
    const params = new URLSearchParams(window.location.search);
    const ssoToken = params.get('token');

    if (ssoToken) {
      fetch('/api/sso/exchange/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: ssoToken }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject(r)))
        .then((data) => {
          localStorage.setItem('mau_admin_token', data.access);
          localStorage.setItem('mau_role', 'STUDENT');
          setActiveTab('STUDENT_PORTAL');
          // strip ?token= so the exchange doesn't loop, then reload so
          // ClinicContext's mount fetch runs with the token in localStorage
          params.delete('token');
          const qs = params.toString();
          window.history.replaceState({}, '', `${window.location.pathname}${qs ? '?' + qs : ''}`);
          window.location.reload();
        })
        .catch(() => {
          localStorage.removeItem('mau_admin_token');
          localStorage.removeItem('mau_role');
          setActiveTab('STUDENT_PORTAL');
        });
    } else if (!localStorage.getItem('mau_admin_token')) {
      localStorage.removeItem('mau_role');
      setActiveTab('STUDENT_PORTAL');
    } else {
      setActiveTab('STUDENT_PORTAL');
    }
  }, [isKiosk]);

  const canAccess = (tab: string) =>
    canAccessTab(role, tab) || (isKiosk && tab === 'STUDENT_PORTAL');

  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isExcuseOpen, setIsExcuseOpen] = useState(false);
  const [excuseStudentId, setExcuseStudentId] = useState<string | undefined>(undefined);

  const handleOpenExcuse = (studentId?: string) => {
    setExcuseStudentId(studentId);
    setIsExcuseOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/70 text-slate-900 selection:bg-teal-100 selection:text-teal-900">
      {!isLoginPage && (
        <Navbar onOpenRegisterModal={() => setIsRegisterOpen(true)} />
      )}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {!isKiosk && !token && activeTab !== 'ADMIN' ? (
          <LoginView />
        ) : (
          <>
        {activeTab === 'RECEPTION' && canAccess('RECEPTION') && (
          <ReceptionDashboardView
            onOpenRegisterModal={() => setIsRegisterOpen(true)}
          />
        )}

        {activeTab === 'DASHBOARD' && canAccess('DASHBOARD') && (
          <DashboardView
            onOpenRegisterModal={() => setIsRegisterOpen(true)}
            onOpenExcuseModal={() => handleOpenExcuse()}
          />
        )}

        {activeTab === 'TRIAGE_QUEUE' && canAccess('TRIAGE_QUEUE') && (
          <TriageQueueView onOpenRegisterModal={() => setIsRegisterOpen(true)} />
        )}

        {activeTab === 'CONSULTATION' && canAccess('CONSULTATION') && (
          <DoctorConsultationView onOpenExcuseModal={handleOpenExcuse} />
        )}

        {activeTab === 'EXAM_CERTIFICATES' && canAccess('EXAM_CERTIFICATES') && (
          <MedicalCertificateView onOpenExcuseModal={() => handleOpenExcuse()} />
        )}

        {activeTab === 'LABORATORY' && canAccess('LABORATORY') && (
          <LaboratoryView />
        )}

        {activeTab === 'PHARMACY' && canAccess('PHARMACY') && (
          <PharmacyView />
        )}

        {activeTab === 'OBSERVATION_WARD' && canAccess('OBSERVATION_WARD') && (
          <ObservationWardView />
        )}

        {activeTab === 'CAMPUS_SURVEILLANCE' && canAccess('CAMPUS_SURVEILLANCE') && (
          <CampusSurveillanceView />
        )}

        {activeTab === 'EMERGENCY_DISPATCH' && canAccess('EMERGENCY_DISPATCH') && (
          <EmergencyDispatchView />
        )}

        {effectiveTab === 'STUDENT_PORTAL' && canAccess('STUDENT_PORTAL') && (
          <StudentPortalView />
        )}

        {!isKiosk && activeTab === 'ADMIN' && (isAdmin || !token) && (
          token ? (
            <AdminDashboardView
              onOpenRegisterModal={() => setIsRegisterOpen(true)}
            />
          ) : (
            <LoginView />
          )
        )}
          </>
        )}
      </main>

      {!isLoginPage && (
      <footer className="border-t border-slate-200 bg-white py-6 mt-12 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">Mekdela Amba University</span>
            <span>·</span>
            <span>መቅደላ አምባ ዩኒቨርሲቲ የተማሪዎች ጤና አገልግሎት ዳይሬክቶሬት</span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span>Tulu Awulia & Main Campus Infirmary</span>
            <span>·</span>
            <span>South Wollo, Ethiopia</span>
            <span>·</span>
            <a
              href="https://unifed-smart-campus.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-700 hover:underline font-semibold"
            >
              MAU Smart Campus Portal
            </a>
          </div>
        </div>
      </footer>
      )}

      <NewStudentModal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
      />

      <ExcuseSlipModal
        isOpen={isExcuseOpen}
        onClose={() => setIsExcuseOpen(false)}
        defaultStudentId={excuseStudentId}
      />
    </div>
  );
}

export default function App() {
  return (
    <ClinicProvider>
      <ClinicMain />
    </ClinicProvider>
  );
}
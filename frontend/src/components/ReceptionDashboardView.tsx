import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  ClipboardPlus,
  RefreshCw,
  Users,
  CalendarCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  Clock,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import type { QueueStatus, Student } from '../types/clinic';

interface ReceptionDashboardViewProps {
  onOpenRegisterModal: () => void;
}

const CLOSED_STATUSES: QueueStatus[] = ['DISCHARGED', 'REFERRED'];

export const ReceptionDashboardView: React.FC<ReceptionDashboardViewProps> = ({
  onOpenRegisterModal,
}) => {
  const { language, students, queue, addToQueue, refreshData } = useClinic();

  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [complaint, setComplaint] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];

    return students
      .filter(
        (student) =>
          student.studentId?.toLowerCase().includes(query) ||
          student.fullName?.toLowerCase().includes(query)
      )
      .slice(0, 8);
  }, [students, search]);

  const activeVisitByStudentId = useMemo(() => {
    const map = new Map<string, string>();
    queue.forEach((entry) => {
      if (!CLOSED_STATUSES.includes(entry.status)) {
        map.set(entry.student.studentId, entry.ticketNumber);
      }
    });
    return map;
  }, [queue]);

  const selectedActiveTicket = selectedStudent
    ? activeVisitByStudentId.get(selectedStudent.studentId)
    : undefined;

  const { todayVisits, activeInQueue } = useMemo(() => {
    const today = new Date().toDateString();
    const todayCount = queue.filter(
      (entry) => new Date(entry.arrivedAt).toDateString() === today
    ).length;
    const waitingCount = queue.filter(
      (entry) =>
        entry.status === 'WAITING_TRIAGE' || entry.status === 'TRIAGED'
    ).length;

    return { todayVisits: todayCount, activeInQueue: waitingCount };
  }, [queue]);

  const handleCreateVisit = async () => {
    if (!selectedStudent) {
      setError(
        language === 'am'
          ? 'እባክዎ መጀመሪያ ተማሪ ይምረጡ።'
          : 'Please select a student first.'
      );
      return;
    }

    if (selectedActiveTicket) {
      setError(
        language === 'am'
          ? `ይህ ተማሪ በንቃት ጉብኝት ላይ ነው (${selectedActiveTicket})።`
          : `This student already has an active visit (${selectedActiveTicket}).`
      );
      return;
    }

    if (!complaint.trim()) {
      setError(
        language === 'am'
          ? 'እባክዎ የጉብኝቱን ምክንያት ያስገቡ።'
          : 'Please enter the reason for the visit.'
      );
      return;
    }

    setIsSubmitting(true);
    setError('');
    setMessage('');

    try {
      const entry = await addToQueue(
        selectedStudent,
        'STANDARD',
        complaint.trim()
      );

      setMessage(
        language === 'am'
          ? `የክሊኒክ ጉብኝት ተፈጥሯል። ቲኬት: ${entry.ticketNumber}`
          : `Clinic visit created successfully. Ticket: ${entry.ticketNumber}`
      );

      setSelectedStudent(null);
      setSearch('');
      setComplaint('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create the clinic visit.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setError('');

    try {
      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not refresh dashboard data.'
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleTextareaKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (
        selectedStudent &&
        !selectedActiveTicket &&
        complaint.trim() &&
        !isSubmitting
      ) {
        handleCreateVisit();
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {language === 'am'
              ? 'የእንግዳ መቀበያ ዳሽቦርድ (Reception)'
              : 'Reception Dashboard'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'am'
              ? 'ተማሪዎችን ይመዝግቡ፣ የቀድሞ መረጃ ይፈልጉ እና የክሊኒክ ጉብኝት ይፍጠሩ።'
              : 'Register students, check existing records, and create clinic visits.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>
              {isRefreshing
                ? language === 'am'
                  ? 'በማደስ ላይ...'
                  : 'Refreshing...'
                : language === 'am'
                ? 'አድስ'
                : 'Refresh'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRegisterModal}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-teal-900 active:scale-[0.99] cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>
              {language === 'am' ? 'አዲስ ተማሪ አስመዝግብ' : 'Register Student'}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'የተመዘገቡ ተማሪዎች' : 'Registered Students'}
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {students.length}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <Users className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'የዛሬ ጉብኝቶች' : "Today's Clinic Visits"}
            </p>
            <p className="mt-1 text-2xl font-bold text-teal-800">
              {todayVisits}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <CalendarCheck className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'በሰልፍ ላይ' : 'Waiting in Queue'}
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-700">
              {activeInQueue}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Find Student */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {language === 'am' ? 'ተማሪ ፈልግ' : 'Find Student'}
            </h2>
            {search.trim() && (
              <span className="text-[11px] font-medium text-slate-400">
                {filteredStudents.length}{' '}
                {language === 'am' ? 'ውጤት' : 'shown'}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setSelectedStudent(null);
                setError('');
                setMessage('');
              }}
              placeholder={
                language === 'am'
                  ? 'በተማሪ መታወቂያ ወይም ስም ፈልግ...'
                  : 'Search by student ID or name...'
              }
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-9 text-xs text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedStudent(null);
                  setError('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {!search.trim() && (
              <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                {language === 'am'
                  ? 'ለመፈለግ የተማሪ መታወቂያ ወይም ስም ያስገቡ።'
                  : 'Enter a student ID or name to search.'}
              </p>
            )}

            {search.trim() && filteredStudents.length === 0 && (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                <p className="text-xs text-slate-600">
                  {language === 'am'
                    ? 'ምንም ተማሪ አልተገኘም። መታወቂያውን ያረጋግጡ ወይም አዲስ ተማሪ ይመዝግቡ።'
                    : 'No matching student found. Check the ID or register a new student.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenRegisterModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-200/80 transition-colors hover:bg-teal-100 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>
                    {language === 'am'
                      ? 'አዲስ ተማሪ አስመዝግብ'
                      : 'Register New Student'}
                  </span>
                </button>
              </div>
            )}

            {filteredStudents.map((student) => {
              const activeTicket = activeVisitByStudentId.get(student.studentId);
              const isSelected = selectedStudent?.id === student.id;
              const meta = [
                student.studentId,
                student.department || null,
                student.yearOfStudy ? `Year ${student.yearOfStudy}` : null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudent(student);
                    setError('');
                    setMessage('');
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {student.fullName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {meta}
                    </p>
                  </div>
                  {activeTicket && (
                    <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                      {language === 'am'
                        ? `ንቁ: ${activeTicket}`
                        : `Active: ${activeTicket}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Create Clinic Visit */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <ClipboardPlus className="h-4 w-4 text-teal-700" />
            <span>
              {language === 'am' ? 'የክሊኒክ ጉብኝት ፍጠር' : 'Create Clinic Visit'}
            </span>
          </h2>

          {selectedStudent ? (
            <div className="mb-4 flex items-start justify-between rounded-xl border border-teal-200/80 bg-teal-50/60 p-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                  {language === 'am' ? 'የተመረጠ ተማሪ' : 'Selected Student'}
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {selectedStudent.fullName}
                </p>
                <p className="font-mono text-xs text-slate-600">
                  {selectedStudent.studentId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                aria-label="Clear selected student"
                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <p className="mb-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500">
              {language === 'am'
                ? 'ጉብኝት ለመፍጠር ከፍለጋው ውጤት ተማሪ ይምረጡ።'
                : 'Select a student from the search results to create a clinic visit.'}
            </p>
          )}

          {selectedActiveTicket && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {language === 'am'
                  ? `ይህ ተማሪ ቀድሞውኑ በንቃት ሰልፍ ላይ ነው (${selectedActiveTicket})። ተደራራቢ ጉብኝት መፍጠር አይቻልም።`
                  : `This student already has an active queue entry (${selectedActiveTicket}). Duplicate visits are prevented.`}
              </span>
            </div>
          )}

          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            {language === 'am' ? 'የጉብኝቱ ምክንያት' : 'Reason for visit'}
          </label>

          <textarea
            value={complaint}
            onChange={(event) => setComplaint(event.target.value)}
            onKeyDown={handleTextareaKeyDown}
            rows={4}
            placeholder={
              language === 'am'
                ? 'ተማሪው የገለጸውን የህመም ምክንያት ያስገቡ...'
                : "Enter the student's stated reason for visiting..."
            }
            className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />

          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {language === 'am'
              ? 'እንግዳ መቀበያ መደበኛ (Standard) ሰልፍ ይፈጥራል። ድንገተኛ ሁኔታ ካለ ወዲያውኑ የቅበላ ነርስ ያሳውቁ።'
              : 'Reception creates a standard queue entry. Clinical staff handle triage and priority scoring—alert the triage nurse immediately for emergency walk-ins.'}
          </p>

          <button
            type="button"
            onClick={handleCreateVisit}
            disabled={
              !selectedStudent ||
              !!selectedActiveTicket ||
              !complaint.trim() ||
              isSubmitting
            }
            className="mt-4 w-full rounded-lg bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting
              ? language === 'am'
                ? 'በመፍጠር ላይ...'
                : 'Creating Visit...'
              : language === 'am'
              ? 'የክሊኒክ ጉብኝት ፍጠር'
              : 'Create Clinic Visit'}
          </button>

          {message && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
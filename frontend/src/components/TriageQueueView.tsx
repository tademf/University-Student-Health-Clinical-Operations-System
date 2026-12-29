import React, { useState, useMemo } from 'react';
import { useClinic } from '../context/ClinicContext';
import type { QueueStatus, TriagePriority, Vitals } from '../types/clinic';
import {
  Search,
  Stethoscope,
  AlertCircle,
  UserPlus,
  Flame,
  Volume2,
  Clock,
  Users,
  X,
  Activity,
  HeartPulse,
} from 'lucide-react';

interface TriageQueueViewProps {
  onOpenRegisterModal: () => void;
}

const PRIORITY_RANK: Record<TriagePriority, number> = {
  EMERGENCY: 0,
  URGENT: 1,
  STANDARD: 2,
};

const INACTIVE_STATUSES: QueueStatus[] = ['DISCHARGED', 'REFERRED'];
const CONSULTABLE_STATUSES: QueueStatus[] = [
  'TRIAGED',
  'WITH_DOCTOR',
  'LAB_PENDING',
  'OBSERVATION',
];

export const TriageQueueView: React.FC<TriageQueueViewProps> = ({
  onOpenRegisterModal,
}) => {
  const {
    t,
    language,
    queue,
    updateVitals,
    callToDoctor,
    setActiveTab,
    setSelectedQueueId,
  } = useClinic();

  const role = localStorage.getItem('mau_role');
  const canRegister = role === 'RECEPTION' || role === 'ADMIN';

  const [searchFilter, setSearchFilter] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [vitalsModalQueueId, setVitalsModalQueueId] = useState<string | null>(null);
  const [isSavingVitals, setIsSavingVitals] = useState(false);
  const [vitalsSaveError, setVitalsSaveError] = useState<string | null>(null);

  // Form state for vitals recording
  const [formBpSys, setFormBpSys] = useState('');
  const [formBpDia, setFormBpDia] = useState('');
  const [formPulse, setFormPulse] = useState('');
  const [formTemp, setFormTemp] = useState('');
  const [formWeight, setFormWeight] = useState('');
  const [formSpo2, setFormSpo2] = useState('');
  const [formPain, setFormPain] = useState('0');

  const counts = useMemo(() => {
    const active = queue.filter((i) => !INACTIVE_STATUSES.includes(i.status));
    const waiting = active.filter(
      (i) => i.status === 'WAITING_TRIAGE' || i.status === 'TRIAGED'
    ).length;
    const doctor = active.filter((i) => i.status === 'WITH_DOCTOR').length;
    const labPharm = active.filter(
      (i) => i.status === 'LAB_PENDING' || i.status === 'PHARMACY_PENDING'
    ).length;
    const ward = active.filter((i) => i.status === 'OBSERVATION').length;
    const urgent = active.filter(
      (i) => i.priority === 'EMERGENCY' || i.priority === 'URGENT'
    ).length;

    return {
      all: active.length,
      waiting,
      doctor,
      labPharm,
      ward,
      urgent,
    };
  }, [queue]);

  const filteredQueue = useMemo(() => {
    const q = searchFilter.toLowerCase();

    return queue
      .filter((item) => {
        const matchesSearch =
          item.student.fullName.toLowerCase().includes(q) ||
          item.student.studentId.toLowerCase().includes(q) ||
          item.student.department.toLowerCase().includes(q) ||
          item.student.dormBlock.toLowerCase().includes(q);

        if (!matchesSearch) return false;
        if (selectedStatus === 'ALL') return true;
        if (selectedStatus === 'WAITING') {
          return item.status === 'WAITING_TRIAGE' || item.status === 'TRIAGED';
        }
        if (selectedStatus === 'DOCTOR') return item.status === 'WITH_DOCTOR';
        if (selectedStatus === 'LAB_PHARM') {
          return item.status === 'LAB_PENDING' || item.status === 'PHARMACY_PENDING';
        }
        if (selectedStatus === 'WARD') return item.status === 'OBSERVATION';
        return item.status === selectedStatus;
      })
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  }, [queue, searchFilter, selectedStatus]);

  const activeModalEntry = vitalsModalQueueId
    ? queue.find((q) => q.id === vitalsModalQueueId)
    : null;

  const handleOpenVitals = (queueId: string) => {
    const entry = queue.find((q) => q.id === queueId);
    if (!entry || INACTIVE_STATUSES.includes(entry.status)) return;

    if (entry.vitals) {
      setFormBpSys(String(entry.vitals.bpSystolic));
      setFormBpDia(String(entry.vitals.bpDiastolic));
      setFormPulse(String(entry.vitals.pulseRate));
      setFormTemp(String(entry.vitals.temperature));
      setFormWeight(entry.vitals.weight == null ? '' : String(entry.vitals.weight));
      setFormSpo2(String(entry.vitals.spo2));
      setFormPain(String(entry.vitals.painScale ?? 0));
    } else {
      setFormBpSys('');
      setFormBpDia('');
      setFormPulse('');
      setFormTemp('');
      setFormWeight('');
      setFormSpo2('');
      setFormPain('0');
    }
    setVitalsSaveError(null);
    setVitalsModalQueueId(queueId);
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vitalsModalQueueId || isSavingVitals) return;

    const requiredFields = [
      { label: 'Systolic blood pressure', value: formBpSys },
      { label: 'Diastolic blood pressure', value: formBpDia },
      { label: 'Pulse rate', value: formPulse },
      { label: 'Temperature', value: formTemp },
      { label: 'SpO2', value: formSpo2 },
      { label: 'Pain severity', value: formPain },
    ];

    const missingField = requiredFields.find((field) => field.value.trim() === '');
    if (missingField) {
      setVitalsSaveError(`Please enter ${missingField.label}.`);
      return;
    }

    const numericFields = [formBpSys, formBpDia, formPulse, formTemp, formSpo2, formPain];
    if (
      numericFields.some((value) => !Number.isFinite(Number(value))) ||
      (formWeight.trim() !== '' && !Number.isFinite(Number(formWeight)))
    ) {
      setVitalsSaveError('Please enter valid numeric values.');
      return;
    }

    if (
      Number(formBpSys) <= 0 ||
      Number(formBpDia) <= 0 ||
      Number(formPulse) <= 0 ||
      Number(formTemp) <= 0 ||
      Number(formSpo2) < 0 ||
      Number(formSpo2) > 100 ||
      Number(formPain) < 0 ||
      Number(formPain) > 10 ||
      !Number.isInteger(Number(formPain)) ||
      (formWeight.trim() !== '' && Number(formWeight) <= 0)
    ) {
      setVitalsSaveError('Please check the entered values.');
      return;
    }

    const recordedVitals: Vitals = {
      bpSystolic: Number(formBpSys),
      bpDiastolic: Number(formBpDia),
      pulseRate: Number(formPulse),
      temperature: Number(formTemp),
      weight: formWeight.trim() === '' ? null : Number(formWeight),
      spo2: Number(formSpo2),
      painScale: Number(formPain),
      recordedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setIsSavingVitals(true);
    setVitalsSaveError(null);

    try {
      await updateVitals(vitalsModalQueueId, recordedVitals);
      setVitalsModalQueueId(null);
    } catch (error) {
      setVitalsSaveError(
        error instanceof Error ? error.message : 'Failed to save vital signs.'
      );
    } finally {
      setIsSavingVitals(false);
    }
  };

  const getStatusLabel = (status: QueueStatus) => {
    switch (status) {
      case 'WAITING_TRIAGE':
        return language === 'am' ? 'ቅበላ በመጠባበቅ' : 'Waiting Triage';
      case 'TRIAGED':
        return language === 'am' ? 'ምልክት ተመዝግቧል' : 'Triaged';
      case 'WITH_DOCTOR':
        return language === 'am' ? 'ሐኪም ጋር' : 'With Doctor';
      case 'LAB_PENDING':
        return language === 'am' ? 'ላብራቶሪ' : 'Lab Pending';
      case 'PHARMACY_PENDING':
        return language === 'am' ? 'ፋርማሲ' : 'Rx Dispensing';
      case 'OBSERVATION':
        return language === 'am' ? 'አልጋ ላይ' : 'Observation';
      case 'DISCHARGED':
        return language === 'am' ? 'የተጠናቀቀ' : 'Discharged';
      case 'REFERRED':
        return language === 'am' ? 'ሪፈር የተላከ' : 'Referred';
    }
  };

  const getStatusDot = (status: QueueStatus) => {
    switch (status) {
      case 'WITH_DOCTOR':
        return 'bg-teal-600';
      case 'WAITING_TRIAGE':
      case 'TRIAGED':
        return 'bg-amber-500';
      case 'LAB_PENDING':
      case 'PHARMACY_PENDING':
        return 'bg-sky-500';
      case 'OBSERVATION':
        return 'bg-indigo-500';
      case 'REFERRED':
        return 'bg-rose-500';
      default:
        return 'bg-slate-400';
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20';

  return (
    <div className="space-y-5">
      {/* Header and Primary Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {language === 'am'
              ? 'የተማሪዎች ቅበላ እና ሰልፍ (Triage Desk)'
              : 'Student Triage & Queue Desk'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'am'
              ? 'የተማሪዎች የደም ግፊት፣ የሰውነት ሙቀት፣ የልብ ምት እና የአስቸኳይ ደረጃ መመዝገቢያ'
              : 'Vital signs intake, priority scoring, and outpatient queue routing.'}
          </p>
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'ጠቅላላ ተማሪዎች' : 'Total Active'}
            </p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{counts.all}</p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Users className="h-4 w-4" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'በሰልፍ ላይ' : 'In Queue'}
            </p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{counts.waiting}</p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Clock className="h-4 w-4" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'አስቸኳይ / ድንገተኛ' : 'Urgent / Emergency'}
            </p>
            <p className="mt-0.5 text-lg font-bold text-amber-700">{counts.urgent}</p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
            <Flame className="h-4 w-4" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {language === 'am' ? 'ሐኪም ዘንድ' : 'In OPD Room'}
            </p>
            <p className="mt-0.5 text-lg font-bold text-teal-800">{counts.doctor}</p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Stethoscope className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder={
              language === 'am'
                ? 'የተማሪ መታወቂያ፣ ስም ወይም ብሎክ ፈልግ...'
                : 'Search student ID, name, or block...'
            }
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 shadow-2xs transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 ring-1 ring-slate-200/60">
          {[
            { id: 'ALL', labelEn: 'All Active', labelAm: 'ሁሉም', count: counts.all },
            { id: 'WAITING', labelEn: 'In Queue', labelAm: 'በሰልፍ ላይ', count: counts.waiting },
            { id: 'DOCTOR', labelEn: 'In OPD Room', labelAm: 'ሐኪም ዘንድ', count: counts.doctor },
            { id: 'LAB_PHARM', labelEn: 'Lab & Rx', labelAm: 'ላብና ፋርማሲ', count: counts.labPharm },
            { id: 'WARD', labelEn: 'In Ward Bed', labelAm: 'አልጋ ላይ', count: counts.ward },
          ].map((tab) => {
            const isActive = selectedStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedStatus(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{language === 'am' ? tab.labelAm : tab.labelEn}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive ? 'bg-teal-50 text-teal-800' : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{t.thTicket}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thStudent}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thDept}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thVitals}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thComplaint}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thPriority}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t.thStatus}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">{t.thAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-400">
                      <Activity className="h-6 w-6 text-slate-300" />
                      <p className="text-xs font-medium text-slate-500">{t.noPatients}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredQueue.map((item) => {
                  const isClosed = INACTIVE_STATUSES.includes(item.status);
                  const canCall = !isClosed && item.status !== 'WITH_DOCTOR';
const canConsult =
  ['DOCTOR', 'ADMIN'].includes(localStorage.getItem('mau_role') ?? '') &&
  (
    CONSULTABLE_STATUSES.includes(item.status) ||
    (!isClosed && item.priority === 'EMERGENCY')
  );
                  const deptMeta = [
                    `Year ${item.student.yearOfStudy}`,
                    item.student.dormBlock?.trim(),
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      {/* Ticket */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-800">
                          {item.ticketNumber}
                        </span>
                      </td>

                      {/* Student */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {language === 'am' && item.student.fullNameAmharic
                            ? item.student.fullNameAmharic
                            : item.student.fullName}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {item.student.studentId} ·{' '}
                          {item.student.gender === 'M'
                            ? language === 'am'
                              ? 'ወንድ'
                              : 'Male'
                            : language === 'am'
                            ? 'ሴት'
                            : 'Female'}{' '}
                          ({item.student.age})
                        </div>
                      </td>

                      {/* Dept */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {item.student.department || '—'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {deptMeta}
                        </div>
                      </td>

                      {/* Vitals */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {item.vitals ? (
                          <div className="space-y-0.5 font-mono text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">BP</span>
                              <span className="font-semibold text-slate-900">
                                {item.vitals.bpSystolic}/{item.vitals.bpDiastolic}
                              </span>
                              <span className="text-slate-400">mmHg</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">Temp</span>
                              <span
                                className={`font-semibold ${
                                  item.vitals.temperature >= 38.0
                                    ? 'text-rose-600'
                                    : 'text-slate-900'
                                }`}
                              >
                                {item.vitals.temperature}°C
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-400">HR</span>
                              <span className="font-semibold text-slate-900">
                                {item.vitals.pulseRate} bpm
                              </span>
                            </div>
                          </div>
                        ) : !isClosed ? (
                          <button
                            type="button"
                            onClick={() => handleOpenVitals(item.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 transition-colors hover:bg-teal-100 cursor-pointer"
                          >
                            <HeartPulse className="h-3 w-3" />
                            <span>{language === 'am' ? 'ምልክት መዝግብ' : 'Record Vitals'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      {/* Complaint */}
                      <td className="max-w-xs px-4 py-3.5">
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-700">
                          {item.chiefComplaintSummary}
                        </p>
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {item.priority === 'EMERGENCY' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200/80">
                            <Flame className="h-3 w-3" />
                            <span>{language === 'am' ? 'ድንገተኛ' : 'Emergency'}</span>
                          </span>
                        )}
                        {item.priority === 'URGENT' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                            <AlertCircle className="h-3 w-3" />
                            <span>{language === 'am' ? 'አስቸኳይ' : 'Urgent'}</span>
                          </span>
                        )}
                        {item.priority === 'STANDARD' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
                            <span>{language === 'am' ? 'መደበኛ' : 'Standard'}</span>
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${getStatusDot(item.status)}`}
                          />
                          <span className="text-xs font-semibold text-slate-800">
                            {getStatusLabel(item.status)}
                          </span>
                        </div>
                        {item.doctorRoom && (
                          <div className="mt-0.5 pl-3.5 text-[11px] font-medium text-teal-700">
                            {item.doctorRoom}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isClosed && (
                            <button
                              type="button"
                              onClick={() => handleOpenVitals(item.id)}
                              title="Edit Vitals"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                            >
                              {language === 'am' ? 'ምልክት' : 'Vitals'}
                            </button>
                          )}

                          {canCall && (
                            <button
                              type="button"
                              onClick={() => callToDoctor(item.id, 'OPD Room 1')}
                              title="Call to Doctor"
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200/70 transition-colors hover:bg-teal-100 cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" />
                              <span>{language === 'am' ? 'ጥራ' : 'Call'}</span>
                            </button>
                          )}

                          {canConsult && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedQueueId(item.id);
                                setActiveTab('CONSULTATION');
                              }}
                              className="rounded-lg bg-teal-800 px-3 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition-colors hover:bg-teal-900 cursor-pointer"
                            >
                              {language === 'am' ? 'ምርመራ' : 'Consult'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vitals Recording Modal */}
      {vitalsModalQueueId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {language === 'am'
                    ? 'የተማሪ የሰውነት ምልክቶች (Vital Signs)'
                    : 'Record Student Vitals'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeModalEntry?.student.fullName} (
                  <span className="font-mono">{activeModalEntry?.student.studentId}</span>)
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingVitals}
                onClick={() => setVitalsModalQueueId(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVitals} className="mt-4 space-y-4">
              {vitalsSaveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {vitalsSaveError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Blood Pressure (Systolic)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      required
                      value={formBpSys}
                      onChange={(e) => setFormBpSys(e.target.value)}
                      className={inputClass}
                      placeholder="120"
                    />
                    <span className="mt-1 text-xs text-slate-400">mmHg</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Blood Pressure (Diastolic)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      required
                      value={formBpDia}
                      onChange={(e) => setFormBpDia(e.target.value)}
                      className={inputClass}
                      placeholder="80"
                    />
                    <span className="mt-1 text-xs text-slate-400">mmHg</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Body Temp (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={formTemp}
                    onChange={(e) => setFormTemp(e.target.value)}
                    placeholder="36.8"
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-xs transition-colors focus:outline-none focus:ring-2 ${
                      Number(formTemp) >= 38.0
                        ? 'border-rose-400 bg-rose-50 font-bold text-rose-900 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 bg-white text-slate-900 focus:border-teal-600 focus:ring-teal-500/20'
                    }`}
                  />
                  {Number(formTemp) >= 38.0 && (
                    <span className="mt-1 block text-[10px] font-semibold text-rose-600">
                      {language === 'am' ? 'ከፍተኛ ትኩሳት!' : 'Fever Alert!'}
                    </span>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Pulse Rate (bpm)
                  </label>
                  <input
                    type="number"
                    required
                    value={formPulse}
                    onChange={(e) => setFormPulse(e.target.value)}
                    className={inputClass}
                    placeholder="76"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    SpO2 Oxygen (%)
                  </label>
                  <input
                    type="number"
                    required
                    value={formSpo2}
                    onChange={(e) => setFormSpo2(e.target.value)}
                    className={inputClass}
                    placeholder="98"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    value={formWeight}
                    onChange={(e) => setFormWeight(e.target.value)}
                    className={inputClass}
                    placeholder="Optional"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Pain Severity (0 - 10)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={formPain}
                    onChange={(e) => setFormPain(e.target.value)}
                    className="mt-2.5 w-full accent-teal-700"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>None (0)</span>
                    <span className="font-bold text-teal-800">{formPain} / 10</span>
                    <span>Severe (10)</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={isSavingVitals}
                  onClick={() => setVitalsModalQueueId(null)}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {language === 'am' ? 'ሰርዝ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingVitals}
                  className="rounded-lg bg-teal-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-900 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingVitals
                    ? language === 'am'
                      ? 'በመመዝገብ ላይ...'
                      : 'Saving...'
                    : language === 'am'
                    ? 'ምልክቶችን መዝግብ'
                    : 'Save Vitals'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
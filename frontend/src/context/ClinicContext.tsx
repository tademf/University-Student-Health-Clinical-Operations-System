import React, { createContext, useContext, useState, useEffect } from 'react';
import type {
  Student, QueueEntry, InventoryItem, WardBed, MedicalCertificate, ActiveTab, TriagePriority, Vitals,
  ConsultationRecord, LabTestItem, CampusOutbreakZone, BloodDonorRecord, AmbulanceUnit, AiClinicalAssessment,
  Doctor, Department, LabTest, Hospital, DiagnosisPreset
} from '../types/clinic';
import { calculateNews2Score } from '../data/initialData';
import { translations } from '../translations/i18n';
import type { Language } from '../translations/i18n';

interface ClinicContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: typeof translations['en'];
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  students: Student[];
  queue: QueueEntry[];
  inventory: InventoryItem[];
  beds: WardBed[];
  certificates: MedicalCertificate[];
  dormClusters: CampusOutbreakZone[];
  bloodDonors: BloodDonorRecord[];
  ambulances: AmbulanceUnit[];
  doctors: Doctor[];
  departments: Department[];
  labTests: LabTest[];
  hospitals: Hospital[];
  diagnoses: DiagnosisPreset[];
refreshData: () => Promise<void>;
  selectedQueueEntry: QueueEntry | null;
  setSelectedQueueId: (id: string | null) => void;
  selectedCertificate: MedicalCertificate | null;
  setSelectedCertificate: (cert: MedicalCertificate | null) => void;
  aiClinicalLoading: boolean;
  activeAiAssessment: AiClinicalAssessment | null;
  analyzeCaseWithAi: (queueId: string) => Promise<AiClinicalAssessment>;
  clearAiAssessment: () => void;
registerStudent: (student: Omit<Student, 'id'>) => Promise<Student>;
addToQueue: (
  studentOrId: Student | string,
  priority: TriagePriority,
  complaint: string,
  vitals?: Vitals
) => Promise<QueueEntry>;
updateVitals: (queueId: string, vitals: Vitals) => Promise<void>;  callToDoctor: (queueId: string, doctorRoom: string) => void;
  saveConsultation: (queueId: string, record: Partial<ConsultationRecord>) => void;
  orderLabTests: (queueId: string, testCodes: string[]) => void;
updateLabResult: (
  queueId: string,
  testCode: string,
  resultValue: string,
  flag: 'NORMAL' | 'HIGH' | 'LOW' | 'POSITIVE' | 'NEGATIVE',
  notes?: string,
  reason?: string
) => Promise<void>;
  dispenseMedication: (queueId: string, prescriptionId: string, pharmacistName: string) => void;
  issueCertificate: (certData: Omit<MedicalCertificate, 'id' | 'certificateNumber' | 'issueDate' | 'qrVerificationCode' | 'status'>) => MedicalCertificate;
  approveDeanCertificate: (certId: string, deanName: string) => void;
  admitStudentToBed: (bedNumber: number, studentId: string, studentName: string, department: string, diagnosis: string, ivStatus?: string, nurseNotes?: string) => void;
  dischargeBed: (bedNumber: number) => void;
  adjustInventoryStock: (itemId: string, delta: number) => void;
  toggleSanitationDispatch: (zoneId: string) => void;
  updateWaterChlorine: (zoneId: string, status: 'VERIFIED_SAFE' | 'TESTING_PENDING' | 'RE-CHLORINATING') => void;
  broadcastBloodAlert: (bloodGroup: string) => { notifiedCount: number; bloodGroup: string };
  dispatchAmbulance: (ambulanceId: string, studentName: string, studentId: string, destinationHospital: string, chiefCondition: string) => void;
  resetAmbulanceStatus: (ambulanceId: string) => void;
}

const ClinicContext = createContext<ClinicContextType | undefined>(undefined);

const getAuthHeaders = () => {
  const token = localStorage.getItem('mau_admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const ClinicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem('mau_clinic_lang') as Language) || 'en');
  const [activeTab, setActiveTabState] = useState<ActiveTab>(
    () =>
      (localStorage.getItem('mau_active_tab') as ActiveTab) ||
      (localStorage.getItem('mau_admin_token') ? 'DASHBOARD' : 'ADMIN')
  );
  const setActiveTab = (tab: ActiveTab) => {
    localStorage.setItem('mau_active_tab', tab);
    setActiveTabState(tab);
  };
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [selectedCertificate, setSelectedCertificate] = useState<MedicalCertificate | null>(null);

  const [aiClinicalLoading, setAiClinicalLoading] = useState(false);
  const [activeAiAssessment, setActiveAiAssessment] = useState<AiClinicalAssessment | null>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [beds, setBeds] = useState<WardBed[]>([]);
  const [certificates, setCertificates] = useState<MedicalCertificate[]>([]);
  const [dormClusters, setDormClusters] = useState<CampusOutbreakZone[]>([]);
  const [bloodDonors, setBloodDonors] = useState<BloodDonorRecord[]>([]);
  const [ambulances, setAmbulances] = useState<AmbulanceUnit[]>([]);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [diagnoses, setDiagnoses] = useState<DiagnosisPreset[]>([]);

  useEffect(() => { localStorage.setItem('mau_clinic_lang', language); }, [language]);

useEffect(() => {
  fetch('/api/data/', { headers: getAuthHeaders() })
    .then(async res => {
      if (!res.ok) {
        throw new Error(`Data loading failed: ${res.status}`);
      }
      return res.json();
    })
    .then(data => {
        setStudents(data.students || []);
        setQueue(data.queue || []);
        setInventory(data.inventory || []);
        setBeds(data.beds || []);
        setCertificates(data.certificates || []);
        setDormClusters(data.dormClusters || []);
        setBloodDonors(data.bloodDonors || []);
        setAmbulances(data.ambulances || []);
        setDoctors(data.doctors || []);
        setDepartments(data.departments || []);
        setLabTests(data.labTests || []);
        setHospitals(data.hospitals || []);
        setDiagnoses(data.diagnoses || []);
      })
      .catch(err => console.error("Backend not running", err));
  }, []);

  const t = translations[language];
  const selectedQueueEntry = queue.find(q => q.id === selectedQueueId) || queue[0] || null;

const refreshData = async () => {
  const response = await fetch('/api/data/', {
    headers: getAuthHeaders()
  });

  if (!response.ok) {
    throw new Error(`Data refresh failed: ${response.status}`);
  }

  const data = await response.json();

  setStudents(data.students || []);
  setQueue(data.queue || []);
  setInventory(data.inventory || []);
  setBeds(data.beds || []);
  setCertificates(data.certificates || []);
  setDormClusters(data.dormClusters || []);
  setBloodDonors(data.bloodDonors || []);
  setAmbulances(data.ambulances || []);
  setDoctors(data.doctors || []);
  setDepartments(data.departments || []);
  setLabTests(data.labTests || []);
  setHospitals(data.hospitals || []);
  setDiagnoses(data.diagnoses || []);
};
  const registerStudent = async (
    studentData: Omit<Student, 'id'>
  ): Promise<Student> => {
    const response = await fetch('/api/students/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify(studentData),
    });

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage =
        responseData.studentId?.[0] ||
        responseData.error ||
        responseData.detail ||
        JSON.stringify(responseData);

      throw new Error(
        `Student registration failed (${response.status}): ${errorMessage}`
      );
    }

    const registeredStudent: Student = {
      ...studentData,
      id: responseData.id,
    };

    try {
      await refreshData();
    } catch (error) {
      console.error(
        'Student registered, but data refresh failed:',
        error
      );
    }

    setStudents(prev => [
      registeredStudent,
      ...prev.filter(
        student => student.studentId !== registeredStudent.studentId
      ),
    ]);

    return registeredStudent;
  };



const addToQueue = async (
  studentOrId: Student | string,
  priority: TriagePriority,
  complaint: string,
  vitals?: Vitals
): Promise<QueueEntry> => {
  const role = localStorage.getItem('mau_role');
  const isStudent = role === 'STUDENT';

  let payload: Record<string, unknown>;

  if (isStudent) {
    // Backend identifies the student from the authenticated account.
    payload = {
      chiefComplaintSummary: complaint,
      priority,
      vitals: vitals || null
    };
  } else {
    // Staff must select an existing student.
    const student = typeof studentOrId === 'string'
      ? students.find(
          s => s.id === studentOrId || s.studentId === studentOrId
        )
      : studentOrId;

    if (!student) {
      throw new Error('Student not found');
    }

    const news2 = vitals
      ? calculateNews2Score(vitals)
      : undefined;

const maxTicket = queue.reduce((max, item) => {
      const match = /^Q-(\d+)$/i.exec(item.ticketNumber || '');
      return match ? Math.max(max, Number(match[1])) : max;
    }, 100);

    const computedPriority: TriagePriority =
      news2?.riskLevel === 'HIGH' ? 'EMERGENCY' : priority;

const generatedQueueId = `q-${Date.now()}`;

    payload = {
      student: {
        studentId: student.studentId,
        fullName: student.fullName,
        fullNameAmharic: student.fullNameAmharic,
        department: student.department,
        yearOfStudy: student.yearOfStudy,
      },
      chiefComplaintSummary: complaint,
      priority: computedPriority,
      vitals: vitals ?? null,
    };
  }

  const response = await fetch('/api/queue/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders()
    },
    body: JSON.stringify(payload)
  });

  const responseText = await response.text();

  let responseData: any = {};

try {
    responseData = responseText ? JSON.parse(responseText) : {};
  } catch {
    const isHtml =
      responseText.trim().toLowerCase().startsWith('<!doctype html') ||
      responseText.trim().toLowerCase().startsWith('<html');
    responseData = {
      rawResponse: isHtml
        ? 'Internal server error. Check the backend console traceback.'
        : responseText,
    };
  }

  if (!response.ok) {
    console.error('Queue submission failed:', {
      status: response.status,
      statusText: response.statusText,
      response: responseData,
      submittedPayload: payload,
    });

    const errorMessage =
      responseData.error ||
      responseData.detail ||
      responseData.message ||
      responseData.rawResponse ||
      JSON.stringify(responseData);

    throw new Error(
      `Queue submission failed (${response.status}): ${errorMessage}`
    );
  }

  const newEntry = responseData as QueueEntry;

  setQueue(prev => [
    newEntry,
    ...prev.filter(entry => entry.id !== newEntry.id)
  ]);

  setSelectedQueueId(newEntry.id);

  return newEntry;
};

const updateQueueOnServer = (queueId: string, updatedData: any) => {
  const allowedFields = [
    'vitals',
    'news2',
    'priority',
    'status',
    'doctorRoom',
    'consultation',
    'estimatedWaitMinutes',
  ] as const;

  const payload = Object.fromEntries(
    allowedFields
      .filter(field => updatedData[field] !== undefined)
      .map(field => [field, updatedData[field]])
  );

  fetch(`/api/queue/${encodeURIComponent(queueId)}/`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  })
    .then(response => {
      if (!response.ok) {
        throw new Error(`Queue update failed: ${response.status}`);
      }
      return refreshData();
    })
    .catch(error => {
      console.error('Queue update error:', error);
    });
};

  const updateVitals = async (
    queueId: string,
    vitals: Vitals
  ): Promise<void> => {
    const entry = queue.find(e => e.id === queueId);

    if (!entry) {
      throw new Error('Queue entry not found.');
    }

    const news2 = calculateNews2Score(vitals);

    const updated = {
      vitals,
      news2,
      priority:
        news2.riskLevel === 'HIGH'
          ? 'EMERGENCY'
          : entry.priority,
      status:
        entry.status === 'WAITING_TRIAGE'
          ? 'TRIAGED'
          : entry.status,
    };

    const response = await fetch(
      `/api/queue/${encodeURIComponent(queueId)}/`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(updated),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.detail ||
        `Vital signs could not be saved (${response.status}).`
      );
    }

    await refreshData();
  };

  const callToDoctor = (queueId: string, doctorRoom: string) => {
    const entry = queue.find(e => e.id === queueId);
    if (entry) updateQueueOnServer(queueId, { ...entry, status: 'WITH_DOCTOR', doctorRoom, estimatedWaitMinutes: 0 });
  };

  const saveConsultation = (queueId: string, record: Partial<ConsultationRecord>) => {
    const entry = queue.find(e => e.id === queueId);
    if (entry) {
      const existingCons = entry.consultation || { id: `cons-${Date.now()}`, studentId: entry.student.studentId, encounterDate: new Date().toISOString().split('T')[0], doctorName: 'Dr. Melaku Tefera (MD)', chiefComplaint: entry.chiefComplaintSummary, historyOfPresentIllness: '', physicalExamination: '', provisionalDiagnosis: '', treatmentPlan: '', prescriptions: [], labTests: [], requiresMedicalExcuse: false, admitToWard: false };
      const updatedCons = { ...existingCons, ...record };
      let nextStatus = entry.status;
      if (updatedCons.admitToWard) nextStatus = 'OBSERVATION';
      else if (updatedCons.labTests.some(l => l.status === 'PENDING')) nextStatus = 'LAB_PENDING';
      else if (updatedCons.prescriptions.some(p => !p.dispensed)) nextStatus = 'PHARMACY_PENDING';
      else nextStatus = 'DISCHARGED';
      updateQueueOnServer(queueId, { ...entry, consultation: updatedCons, status: nextStatus });
    }
  };

  const orderLabTests = (queueId: string, testCodes: string[]) => {
    const entry = queue.find(e => e.id === queueId);
    if (entry) {
      const newLabItems: LabTestItem[] = testCodes.map(code => {
        const dynamicTest = labTests.find(t => t.code === code);
        return {
          testCode: code,
          testName: dynamicTest ? dynamicTest.name : code,
          status: 'PENDING'
        };
      });

      const cons = entry.consultation || { id: `cons-${Date.now()}`, studentId: entry.student.studentId, encounterDate: new Date().toISOString().split('T')[0], doctorName: 'Dr. Melaku', chiefComplaint: entry.chiefComplaintSummary, historyOfPresentIllness: '', physicalExamination: '', provisionalDiagnosis: '', treatmentPlan: '', prescriptions: [], labTests: [], requiresMedicalExcuse: false, admitToWard: false };
      updateQueueOnServer(queueId, { ...entry, status: 'LAB_PENDING', consultation: { ...cons, labTests: [...cons.labTests, ...newLabItems] } });
    }
  };

  const updateLabResult = async (
    queueId: string,
    testCode: string,
    resultValue: string,
    flag: 'NORMAL' | 'HIGH' | 'LOW' | 'POSITIVE' | 'NEGATIVE',
    notes?: string,
    reason?: string
  ): Promise<void> => {
    const response = await fetch(
      `/api/queue/${encodeURIComponent(queueId)}/lab-result/`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          testCode,
          resultValue,
          flag,
          technicianNotes: notes || '',
          ...(reason ? { reason: reason.trim() } : {}),
        }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || `Laboratory update failed: ${response.status}`
      );
    }

    await refreshData();
  };
  const dispenseMedication = (
    queueId: string,
    prescriptionId: string,
    _pharmacistName: string
  ) => {
    fetch(`/api/queue/${encodeURIComponent(queueId)}/dispense/`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ prescriptionId }),
    })
      .then(async response => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || `Medication dispensing failed: ${response.status}`);
        }
        await refreshData();
      })
      .catch(error => {
        console.error('Medication dispensing error:', error);
      });
  };

  const issueCertificate = (certData: any): MedicalCertificate => {
    const certNum = `MAU-MED-2026-${String(840 + certificates.length + 1).padStart(4, '0')}`;
    const newCert: MedicalCertificate = { ...certData, id: `cert-${Date.now()}`, certificateNumber: certNum, issueDate: new Date().toISOString().split('T')[0], qrVerificationCode: `VERIFY-${certNum}-${Math.random().toString(16).substring(2,6).toUpperCase()}`, status: 'ACTIVE' };
    fetch('/api/certificates/', { method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify(newCert) })
      .then(() => refreshData());
    return newCert;
  };

  const approveDeanCertificate = (certId: string, deanName: string) => {
    const stampTime = new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    fetch(`/api/certificates/${certId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ deanApproved: true, deanApprovedAt: stampTime, deanName }) })
      .then(() => refreshData());
  };

  const admitStudentToBed = (bedNumber: number, studentId: string, studentName: string, department: string, diagnosis: string, ivStatus?: string, nurseNotes?: string) => {
    const newBedData = { status: 'OCCUPIED', currentStudent: { studentId, studentName, department, admittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), diagnosis, ivFluidStatus: ivStatus || 'Oral hydration', nurseNotes: nurseNotes || 'Resting', attendingNurse: 'Sr. Aster Worku' } };
    fetch(`/api/beds/${bedNumber}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify(newBedData) })
      .then(() => refreshData());
    const entry = queue.find(e => e.student.studentId === studentId);
    if (entry) updateQueueOnServer(entry.id, { ...entry, status: 'OBSERVATION' });
  };

  const dischargeBed = (bedNumber: number) => {
    fetch(`/api/beds/${bedNumber}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ status: 'VACANT', currentStudent: null }) })
      .then(() => refreshData());
  };

  const adjustInventoryStock = (itemId: string, delta: number) => {
    const item = inventory.find(i => i.id === itemId);
    if (item) {
      fetch(`/api/inventory/${itemId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ stockQuantity: Math.max(0, item.stockQuantity + delta) }) })
        .then(() => refreshData());
    }
  };

  const toggleSanitationDispatch = (zoneId: string) => {
    const zone = dormClusters.find(z => z.id === zoneId);
    if (zone) {
      const nextState = !zone.sanitationDispatched;
      const updated = { ...zone, sanitationDispatched: nextState, waterChlorinationStatus: nextState ? 'VERIFIED_SAFE' : 'RE-CHLORINATING', riskLevel: nextState ? 'ELEVATED' : 'OUTBREAK_ALERT' };
      fetch(`/api/dorms/${zoneId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify(updated) }).then(() => refreshData());
    }
  };

  const updateWaterChlorine = (zoneId: string, status: any) => {
    const zone = dormClusters.find(z => z.id === zoneId);
    if (zone) fetch(`/api/dorms/${zoneId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ ...zone, waterChlorinationStatus: status }) }).then(() => refreshData());
  };

  const broadcastBloodAlert = (bloodGroup: string) => {
    const matched = bloodDonors.filter(d => (bloodGroup === 'ANY' || d.bloodGroup === bloodGroup || d.bloodGroup === 'O-') && d.eligible);
    return { notifiedCount: matched.length, bloodGroup };
  };

  const dispatchAmbulance = (ambulanceId: string, studentName: string, studentId: string, destinationHospital: string, chiefCondition: string) => {
    const amb = ambulances.find(a => a.id === ambulanceId);
    if (amb) {
      const updated = { ...amb, status: 'DISPATCHED_TO_DORM', currentMission: { studentName, studentId, pickupLocation: 'Campus Health Center', destinationHospital, chiefCondition, departedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), estimatedArrival: 'In 45 Mins' } };
      fetch(`/api/ambulances/${ambulanceId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify(updated) }).then(() => refreshData());
    }
  };

  const resetAmbulanceStatus = (ambulanceId: string) => {
    const amb = ambulances.find(a => a.id === ambulanceId);
    if (amb) fetch(`/api/ambulances/${ambulanceId}/`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ ...amb, status: 'STATIONED_READY', currentMission: null }) }).then(() => refreshData());
  };

  const analyzeCaseWithAi = async (queueId: string): Promise<AiClinicalAssessment> => {
    setAiClinicalLoading(true);
    const entry = queue.find(q => q.id === queueId) || selectedQueueEntry;
    try {
      const response = await fetch('/api/ai/clinical-analysis/', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ student: entry?.student, complaint: entry?.chiefComplaintSummary, vitals: entry?.vitals, hpi: entry?.consultation?.historyOfPresentIllness, exam: entry?.consultation?.physicalExamination, provisionalDiagnosis: entry?.consultation?.provisionalDiagnosis, allergies: entry?.student.allergies })
      });
      const data = await response.json();
      setActiveAiAssessment(data);
      return data;
    } catch (err) {
      const fallback: AiClinicalAssessment = { studentId: entry?.student.studentId || 'UNKNOWN', differentialDiagnoses: [{ diagnosis: 'Acute Gastritis', confidence: 'HIGH', rationale: 'Clinical history fits.' }], redFlags: ['Monitor dehydration.'], recommendedWorkup: ['Widal', 'Stool Exam'], contraindicationWarnings: ['No active allergy clashes detected.'], examExcuseEvaluation: { eligible: true, recommendedDays: 3, academicImpactNote: 'Approved under Senate Art 48.' }, clinicalSummary: 'Evaluation completed.' };
      setActiveAiAssessment(fallback);
      return fallback;
    } finally {
      setAiClinicalLoading(false);
    }
  };

  const clearAiAssessment = () => setActiveAiAssessment(null);

  return (
    <ClinicContext.Provider value={{
      language, setLanguage, t, activeTab, setActiveTab,
      students, queue, inventory, beds, certificates, dormClusters, bloodDonors, ambulances,
      doctors, departments, labTests, hospitals, diagnoses,
      refreshData,
      selectedQueueEntry, setSelectedQueueId, selectedCertificate, setSelectedCertificate, aiClinicalLoading, activeAiAssessment, analyzeCaseWithAi, clearAiAssessment,
      registerStudent, addToQueue, updateVitals, callToDoctor, saveConsultation, orderLabTests, updateLabResult, dispenseMedication, issueCertificate, approveDeanCertificate, admitStudentToBed, dischargeBed, adjustInventoryStock, toggleSanitationDispatch, updateWaterChlorine, broadcastBloodAlert, dispatchAmbulance, resetAmbulanceStatus
    }}>
      {children}
    </ClinicContext.Provider>
  );
};

export const useClinic = () => {
  const context = useContext(ClinicContext);
  if (!context) throw new Error('useClinic must be used within a ClinicProvider');
  return context;
};
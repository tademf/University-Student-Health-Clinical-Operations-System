import React, { useState } from 'react';
import { useClinic } from '../context/ClinicContext';
import {
  Plus, Trash2, UserCog, Building2, FlaskConical,
  Hospital as HospitalIcon, Stethoscope, ShieldAlert,
  Loader2, CheckCircle2, AlertCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

interface ConfirmState {
  model: string;
  id: string;
  label: string;
}

export const AdminDashboardView: React.FC = () => {
  const {
    doctors, departments, labTests, hospitals, diagnoses,
    refreshData,
  } = useClinic();

  const [toast, setToast] = useState<ToastState | null>(null);
  const [busyModel, setBusyModel] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmState | null>(null);

  const [docName, setDocName] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [deptName, setDeptName] = useState('');
  const [labName, setLabName] = useState('');
  const [labCode, setLabCode] = useState('');
  const [hospName, setHospName] = useState('');
  const [diagEn, setDiagEn] = useState('');
  const [diagAm, setDiagAm] = useState('');

  const token = localStorage.getItem('mau_admin_token');

  const showToast = (t: ToastState) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 3500);
  };

  const handleAdd = async (
    modelName: string,
    payload: Record<string, unknown>,
    reset: () => void,
    label: string,
  ) => {
    setBusyModel(modelName);
    try {
      const res = await fetch(`/api/admin/generic/${modelName}/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: `${modelName}-${Date.now()}`, ...payload }),
      });
      if (!res.ok) {
        let detail = `Add failed (${res.status})`;
        try {
          const j = await res.json();
          detail = j.error || detail;
        } catch { /* ignore */ }
        throw new Error(detail);
      }
      reset();
      refreshData();
      showToast({ type: 'success', message: `${label} added` });
    } catch (e: any) {
      showToast({ type: 'error', message: e?.message || 'Could not add item' });
    } finally {
      setBusyModel(null);
    }
  };

  const handleDelete = async (modelName: string, id: string, label: string) => {
    setConfirmDelete(null);
    try {
      const res = await fetch(`/api/admin/generic/${modelName}/${id}/`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Delete failed (${res.status})`);
      refreshData();
      showToast({ type: 'success', message: `${label} removed` });
    } catch (e: any) {
      showToast({ type: 'error', message: e?.message || 'Could not delete item' });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-6 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {toast.type === 'success'
            ? <CheckCircle2 className="h-4 w-4" />
            : <AlertCircle className="h-4 w-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Confirm delete dialog */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Remove item?</h3>
                <p className="mt-1 text-xs text-slate-500">
                  <strong className="text-slate-700">{confirmDelete.label}</strong> will be permanently deleted. This cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDelete.model, confirmDelete.id, confirmDelete.label)}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 text-white">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            System Administration
          </h1>
        </div>
        <p className="mt-1.5 max-w-2xl text-xs text-slate-500">
          Dynamically manage lookup tables used across the clinical console — doctors, departments, lab tests, referral hospitals and diagnosis presets — without touching any code.
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard icon={UserCog} label="Doctors" value={doctors.length} tint="bg-teal-50 text-teal-700 border-teal-200" />
        <StatCard icon={Building2} label="Departments" value={departments.length} tint="bg-indigo-50 text-indigo-700 border-indigo-200" />
        <StatCard icon={FlaskConical} label="Lab Tests" value={labTests.length} tint="bg-purple-50 text-purple-700 border-purple-200" />
        <StatCard icon={HospitalIcon} label="Hospitals" value={hospitals.length} tint="bg-blue-50 text-blue-700 border-blue-200" />
        <StatCard icon={Stethoscope} label="Diagnoses" value={diagnoses.length} tint="bg-emerald-50 text-emerald-700 border-emerald-200" />
      </div>

      {/* Manager cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">

        {/* DOCTORS */}
        <ManagerCard icon={UserCog} tint="text-teal-700" title="Manage Doctors" count={doctors.length}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd(
                'doctors',
                { name: docName, title: docTitle },
                () => { setDocName(''); setDocTitle(''); },
                'Doctor',
              );
            }}
            className="flex flex-col gap-2"
          >
            <input
              type="text" required placeholder="Dr. Name"
              value={docName} onChange={(e) => setDocName(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/10"
            />
            <div className="flex gap-2">
              <input
                type="text" placeholder="Title (e.g. MD)"
                value={docTitle} onChange={(e) => setDocTitle(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/10"
              />
              <AddBtn busy={busyModel === 'doctors'} tint="bg-teal-800 hover:bg-teal-900" />
            </div>
          </form>
          <ItemList
            items={doctors.map(d => ({ id: d.id, primary: d.name, secondary: d.title }))}
            onDelete={(id, label) => setConfirmDelete({ model: 'doctors', id, label })}
            emptyText="No doctors yet — add the first one above"
          />
        </ManagerCard>

        {/* DEPARTMENTS */}
        <ManagerCard icon={Building2} tint="text-indigo-700" title="Manage Departments" count={departments.length}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd('departments', { name: deptName }, () => setDeptName(''), 'Department');
            }}
            className="flex gap-2"
          >
            <input
              type="text" required placeholder="Department Name"
              value={deptName} onChange={(e) => setDeptName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/10"
            />
            <AddBtn busy={busyModel === 'departments'} tint="bg-indigo-700 hover:bg-indigo-800" />
          </form>
          <ItemList
            items={departments.map(d => ({ id: d.id, primary: d.name }))}
            onDelete={(id, label) => setConfirmDelete({ model: 'departments', id, label })}
            emptyText="No departments yet"
          />
        </ManagerCard>

        {/* LAB TESTS */}
        <ManagerCard icon={FlaskConical} tint="text-purple-700" title="Lab Tests" count={labTests.length}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd(
                'labtests',
                { name: labName, code: labCode },
                () => { setLabName(''); setLabCode(''); },
                'Lab test',
              );
            }}
            className="flex flex-col gap-2"
          >
            <input
              type="text" required placeholder="Test Name (e.g. Widal Slide)"
              value={labName} onChange={(e) => setLabName(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-600/10"
            />
            <div className="flex gap-2">
              <input
                type="text" required placeholder="Code (e.g. WIDAL)"
                value={labCode} onChange={(e) => setLabCode(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-600/10"
              />
              <AddBtn busy={busyModel === 'labtests'} tint="bg-purple-700 hover:bg-purple-800" />
            </div>
          </form>
          <ItemList
            items={labTests.map(t => ({ id: t.id, primary: t.name, secondary: t.code }))}
            onDelete={(id, label) => setConfirmDelete({ model: 'labtests', id, label })}
            emptyText="No lab tests yet"
          />
        </ManagerCard>

        {/* HOSPITALS */}
        <ManagerCard icon={HospitalIcon} tint="text-blue-700" title="Referral Hospitals" count={hospitals.length}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd('hospitals', { name: hospName }, () => setHospName(''), 'Hospital');
            }}
            className="flex gap-2"
          >
            <input
              type="text" required placeholder="Hospital Name"
              value={hospName} onChange={(e) => setHospName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/10"
            />
            <AddBtn busy={busyModel === 'hospitals'} tint="bg-blue-600 hover:bg-blue-700" />
          </form>
          <ItemList
            items={hospitals.map(h => ({ id: h.id, primary: h.name }))}
            onDelete={(id, label) => setConfirmDelete({ model: 'hospitals', id, label })}
            emptyText="No hospitals yet"
          />
        </ManagerCard>

        {/* DIAGNOSES */}
        <ManagerCard icon={Stethoscope} tint="text-emerald-700" title="Quick Diagnosis Presets" count={diagnoses.length} className="lg:col-span-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd(
                'diagnoses',
                { nameEn: diagEn, nameAm: diagAm },
                () => { setDiagEn(''); setDiagAm(''); },
                'Diagnosis',
              );
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text" required placeholder="English (e.g. Acute Gastritis)"
              value={diagEn} onChange={(e) => setDiagEn(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/10"
            />
            <input
              type="text" placeholder="Amharic (Optional)"
              value={diagAm} onChange={(e) => setDiagAm(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/10"
            />
            <AddBtn busy={busyModel === 'diagnoses'} tint="bg-emerald-700 hover:bg-emerald-800" />
          </form>
          <ItemList
            items={diagnoses.map(d => ({ id: d.id, primary: d.nameEn, secondary: d.nameAm }))}
            onDelete={(id, label) => setConfirmDelete({ model: 'diagnoses', id, label })}
            emptyText="No diagnoses yet"
            gridCols={2}
          />
        </ManagerCard>
      </div>
    </div>
  );
};

/* ============ Helpers ============ */

const StatCard: React.FC<{ icon: LucideIcon; label: string; value: number; tint: string }> = ({
  icon: Icon, label, value, tint,
}) => (
  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${tint}`}>
      <Icon className="h-5 w-5" />
    </div>
    <div className="min-w-0">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="text-xl font-bold leading-tight text-slate-900">{value}</p>
    </div>
  </div>
);

const ManagerCard: React.FC<{
  icon: LucideIcon;
  tint: string;
  title: string;
  count: number;
  className?: string;
  children: React.ReactNode;
}> = ({ icon: Icon, tint, title, count, className = '', children }) => (
  <div className={`flex flex-col space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <Icon className={`h-4 w-4 ${tint}`} />
        {title}
      </h2>
      <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-slate-100 px-2 text-[11px] font-bold tabular-nums text-slate-600">
        {count}
      </span>
    </div>
    {children}
  </div>
);

const AddBtn: React.FC<{ busy: boolean; tint: string }> = ({ busy, tint }) => (
  <button
    type="submit"
    disabled={busy}
    aria-label="Add item"
    className={`${tint} shrink-0 rounded-lg p-2 text-white transition disabled:cursor-not-allowed disabled:opacity-60`}
  >
    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
  </button>
);

const ItemList: React.FC<{
  items: { id: string; primary: string; secondary?: string | null }[];
  onDelete: (id: string, label: string) => void;
  emptyText?: string;
  gridCols?: 1 | 2;
}> = ({ items, onDelete, emptyText = 'Nothing yet', gridCols = 1 }) => {
  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-slate-400">{emptyText}</p>
    );
  }
  return (
    <div
      className={
        gridCols === 2
          ? 'grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2'
          : 'max-h-64 space-y-2 overflow-y-auto pr-1'
      }
    >
      {items.map((it) => (
        <div
          key={it.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:bg-slate-100/70"
        >
          <div className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-slate-800">{it.primary}</span>
            {it.secondary && (
              <span className="block truncate text-[11px] text-slate-500">{it.secondary}</span>
            )}
          </div>
          <button
            onClick={() => onDelete(it.id, it.primary)}
            aria-label={`Delete ${it.primary}`}
            className="shrink-0 rounded p-1 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
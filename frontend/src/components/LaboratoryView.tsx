import React, { useEffect, useRef, useState } from 'react';
import { useClinic } from '../context/ClinicContext';
import { CheckCircle2, Clock, Microscope, Pencil, Search } from 'lucide-react';
import type { LabTestItem } from '../types/clinic';

type Flag = 'NORMAL' | 'HIGH' | 'LOW' | 'POSITIVE' | 'NEGATIVE';

interface LabEntry {
  queueId: string;
  ticketNumber: string;
  studentName: string;
  studentId: string;
  department: string;
  test: LabTestItem;
}

const FLAG_STYLES: Record<Flag, string> = {
  HIGH: 'bg-rose-50 text-rose-700',
  POSITIVE: 'bg-rose-50 text-rose-700',
  LOW: 'bg-amber-50 text-amber-800',
  NORMAL: 'bg-emerald-50 text-emerald-700',
  NEGATIVE: 'bg-emerald-50 text-emerald-700',
};

const FLAG_LABELS: Record<Flag, [string, string]> = {
  NORMAL: ['Normal', 'መደበኛ'],
  HIGH: ['High', 'ከፍተኛ'],
  LOW: ['Low', 'ዝቅተኛ'],
  POSITIVE: ['Positive', 'ፖዘቲቭ'],
  NEGATIVE: ['Negative', 'ኔጋቲቭ'],
};

/** Typing suggestions only; free text is still accepted. Confirm these with your lab. */
const suggestionsFor = (testName: string): string[] => {
  if (/malaria|blood film/i.test(testName)) {
    return ['No haemoparasites seen', 'P. falciparum seen', 'P. vivax seen', 'Mixed infection seen'];
  }
  if (/widal/i.test(testName)) {
    return ['O: <1:80, H: <1:80', 'O: 1:80, H: 1:80', 'O: 1:160, H: 1:160', 'O: 1:320, H: 1:320'];
  }
  return [];
};

const timeOf = (value?: string) => Date.parse(value ?? '') || 0;

const FIELD =
  'mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600';

export const LaboratoryView: React.FC = () => {
  const { queue, updateLabResult, language } = useClinic();
  const tr = (en: string, am: string) => (language === 'am' ? am : en);

  const [active, setActive] = useState<LabEntry | null>(null);
  const [result, setResult] = useState('');
  const [flag, setFlag] = useState<Flag | ''>('');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);

  const isAmendment = active?.test.status === 'COMPLETED';

  // A native modal dialog traps focus and supports Escape.
  useEffect(() => {
    if (active && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [active]);

  const entries: LabEntry[] = queue.flatMap(q =>
    (q.consultation?.labTests ?? []).map(test => ({
      queueId: q.id,
      ticketNumber: q.ticketNumber,
      studentName: q.student.fullName,
      studentId: q.student.studentId,
      department: q.student.department,
      test,
    }))
  );

  const needle = query.trim().toLowerCase();
  const matches = entries.filter(e =>
    [e.studentName, e.studentId, e.ticketNumber, e.test.testName]
      .some(v => v.toLowerCase().includes(needle))
  );
  const pending = matches.filter(e => e.test.status === 'PENDING');
  const completed = matches
    .filter(e => e.test.status === 'COMPLETED')
    .sort((a, b) => timeOf(b.test.testedAt) - timeOf(a.test.testedAt));

  const open = (entry: LabEntry) => {
    setActive(entry);
    setResult(entry.test.resultValue ?? '');
    setFlag(entry.test.flag ?? '');
    setNotes(entry.test.technicianNotes ?? '');
    setReason('');
    setError('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || saving) return;
    if (!result.trim() || !flag || (isAmendment && !reason.trim())) {
      setError(tr('Fill in every required field.', 'አስፈላጊ የሆኑትን ሁሉ ይሙሉ።'));
      return;
    }

    const finalNotes = notes.trim();

    setSaving(true);
    setError('');
    try {
      await updateLabResult(
        active.queueId,
        active.test.testCode,
        result.trim(),
        flag,
        finalNotes,
        isAmendment ? reason.trim() : undefined
      );

      dialogRef.current?.close();
    } catch {
      setError(tr(
        'The result was not saved. Your entry is still here, so try again.',
        'ውጤቱ አልተቀመጠም። ያስገቡት መረጃ አልጠፋም፤ እንደገና ይሞክሩ።'
      ));
    } finally {
      setSaving(false);
    }
  };

  const badge = (f: Flag) => (
    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${FLAG_STYLES[f]}`}>
      {tr(...FLAG_LABELS[f])}
    </span>
  );

  const column = (title: string, icon: React.ReactNode, items: LabEntry[], empty: string) => (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">{icon}{title}</h2>
        <span className="text-xs font-bold text-slate-600">{items.length}</span>
      </div>
      <ul className="mt-3 max-h-[500px] space-y-3 overflow-y-auto">
        {items.length === 0 && (
          <li className="py-8 text-center text-sm text-slate-500">
            {needle ? tr('No tests match your search.', 'ከፍለጋዎ ጋር የሚዛመድ ምርመራ የለም።') : empty}
          </li>
        )}
        {items.map(item => {
          const done = item.test.status === 'COMPLETED';
          return (
            <li key={`${item.queueId}-${item.test.testCode}`} className="rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{item.test.testName}</div>
                  <div className="text-xs text-slate-600">
                    {item.studentName} ({item.studentId}), {item.ticketNumber}
                  </div>
                  <div className="text-xs text-slate-500">{item.department}</div>
                </div>
                <button
                  type="button"
                  onClick={() => open(item)}
                  className={`flex shrink-0 items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 ${
                    done ? 'border border-slate-300 text-slate-700 hover:bg-slate-50' : 'bg-purple-700 text-white hover:bg-purple-800'
                  }`}
                >
                  {done ? <Pencil className="h-3.5 w-3.5" /> : <Microscope className="h-3.5 w-3.5" />}
                  {done ? tr('Amend', 'አስተካክል') : tr('Enter result', 'ውጤት አስገባ')}
                </button>
              </div>
              {done && (
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{item.test.resultValue}</span>
                    {item.test.flag && badge(item.test.flag)}
                  </div>
                  {item.test.technicianNotes && (
                    <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{item.test.technicianNotes}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">{item.test.testedAt}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold text-slate-900">
          {tr('Campus Clinical Laboratory', 'የግቢው ላቦራቶሪ ክፍል')}
        </h1>
        <label className="relative block sm:w-72">
          <span className="sr-only">{tr('Search tests', 'ምርመራ ፈልግ')}</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={tr('Name, ID, ticket or test', 'ስም፣ መታወቂያ፣ ቲኬት ወይም ምርመራ')}
            className={`${FIELD} mt-0 pl-9`}
          />
        </label>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        {column(tr('Pending tests', 'ውጤት የሚጠብቁ ናሙናዎች'), <Clock className="h-4 w-4 text-amber-600" />, pending,
          tr('No tests are waiting.', 'የሚጠበቅ ምርመራ የለም።'))}
        {column(tr('Completed reports', 'የተጠናቀቁ ምርመራዎች'), <CheckCircle2 className="h-4 w-4 text-emerald-600" />, completed,
          tr('No completed tests yet.', 'እስካሁን የተጠናቀቀ ምርመራ የለም።'))}
      </div>

      {active && (
        <dialog
          ref={dialogRef}
          aria-labelledby="lab-dialog-title"
          onClose={() => setActive(null)}
          onCancel={e => { if (saving) e.preventDefault(); }}
          className="m-auto w-full max-w-md rounded-xl p-6 shadow-xl backdrop:bg-slate-900/40"
        >
          <h3 id="lab-dialog-title" className="text-base font-bold text-slate-900">
            {isAmendment ? tr('Amend result', 'ውጤት አስተካክል') : tr('Record result', 'ውጤት መመዝገቢያ')}
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {active.test.testName}: {active.studentName} ({active.studentId})
          </p>

          <form onSubmit={save} className="mt-4 space-y-4">
            <label className="block text-sm font-semibold text-slate-700">
              {tr('Result', 'ውጤት')}
              <input required autoFocus list="lab-suggestions" value={result}
                onChange={e => setResult(e.target.value)} className={FIELD} />
              <datalist id="lab-suggestions">
                {suggestionsFor(active.test.testName).map(s => <option key={s} value={s} />)}
              </datalist>
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              {tr('Result flag', 'የውጤት ምልክት')}
              <select required value={flag} onChange={e => setFlag(e.target.value as Flag | '')} className={FIELD}>
                <option value="" disabled>{tr('Choose a flag', 'ምልክት ይምረጡ')}</option>
                {(Object.keys(FLAG_LABELS) as Flag[]).map(f => (
                  <option key={f} value={f}>{tr(...FLAG_LABELS[f])}</option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              {tr('Technician remarks', 'የባለሙያ አስተያየት')}
              <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} className={FIELD} />
            </label>

            {isAmendment && (
              <label className="block text-sm font-semibold text-slate-700">
                {tr('Reason for amendment', 'የማስተካከያ ምክንያት')}
                <input required value={reason} onChange={e => setReason(e.target.value)} className={FIELD} />
              </label>
            )}

            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" disabled={saving} onClick={() => dialogRef.current?.close()}
                className="rounded px-3 py-1.5 text-sm font-semibold text-slate-600">
                {tr('Cancel', 'ሰርዝ')}
              </button>
              <button type="submit" disabled={saving}
                className="rounded bg-purple-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60">
                {saving ? tr('Saving…', 'በማስቀመጥ ላይ…') : tr('Save and notify doctor', 'አስቀምጥና ሐኪሙን አሳውቅ')}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
};
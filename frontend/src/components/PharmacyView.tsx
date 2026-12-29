import React, { useEffect, useRef, useState } from 'react';
import { useClinic } from '../context/ClinicContext';
import { AlertTriangle, CheckCircle2, Clock, Search } from 'lucide-react';
import type { PrescriptionItem } from '../types/clinic';

interface PendingRx {
  queueId: string;
  ticketNumber: string;
  studentName: string;
  studentId: string;
  department: string;
  rx: PrescriptionItem;
}

const DAY = 86_400_000;
const SOON_DAYS = 90;

type Expiry = 'expired' | 'soon' | 'ok' | 'unknown';

const expiryStatus = (value: string): Expiry => {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return 'unknown';
  const today = new Date().setHours(0, 0, 0, 0);
  if (time < today) return 'expired';
  return time - today <= SOON_DAYS * DAY ? 'soon' : 'ok';
};

const firstWord = (name: string) => name.trim().toLowerCase().split(/[\s(]+/)[0];

const FIELD =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700';
const PRIMARY =
  'rounded bg-teal-800 px-4 py-1.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50';

/** Native modal: traps focus and closes on Escape. */
const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}
      className="m-auto w-full max-w-md rounded-xl p-6 shadow-xl backdrop:bg-slate-900/40">
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      {children}
    </dialog>
  );
};

export const PharmacyView: React.FC = () => {
  const { queue, inventory, dispenseMedication, adjustInventoryStock, language } = useClinic();
  const tr = (en: string, am: string) => (language === 'am' ? am : en);

  const [search, setSearch] = useState('');
  const [pharmacist, setPharmacist] = useState('');
  const [selected, setSelected] = useState<PendingRx | null>(null);
  const [checks, setChecks] = useState({ identity: false, safety: false, stock: false });
  const [restockId, setRestockId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('');
  const [batchConfirm, setBatchConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false); // blocks double submits before React re-renders

  const needle = search.trim().toLowerCase();
  const includes = (...values: string[]) => values.some(v => v.toLowerCase().includes(needle));

  const pending: PendingRx[] = queue.flatMap(q =>
    (q.consultation?.prescriptions ?? [])
      .filter(rx => !rx.dispensed)
      .map(rx => ({
        queueId: q.id,
        ticketNumber: q.ticketNumber,
        studentName: q.student.fullName,
        studentId: q.student.studentId,
        department: q.student.department,
        rx,
      }))
  );
  const shownRx = pending.filter(p => includes(p.studentName, p.studentId, p.ticketNumber, p.rx.medicationName));
  const students = [...new Set(shownRx.map(p => p.queueId))].map(id => shownRx.filter(p => p.queueId === id));
  const shownStock = inventory.filter(i => includes(i.name, i.category, i.batchNumber));

  // Name matching is only a guide. The pharmacist still verifies drug and strength.
  const stockFor = (medication: string) => inventory.filter(i => firstWord(i.name) === firstWord(medication));
  const matches = selected ? stockFor(selected.rx.medicationName) : [];
  const blocked = matches.length > 0 &&
    !matches.some(i => i.stockQuantity > 0 && expiryStatus(i.expiryDate) !== 'expired');
  const restockItem = inventory.find(i => i.id === restockId);

  const openDispense = (item: PendingRx) => {
    setSelected(item);
    setChecks({ identity: false, safety: false, stock: false });
    setError('');
  };

  const openRestock = (id: string) => {
    setRestockId(id);
    setQuantity('');
    setBatchConfirm('');
    setError('');
  };

  const close = () => {
    if (busy.current) return;
    setSelected(null);
    setRestockId(null);
  };

  const run = async (action: () => unknown) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await action();
      setSelected(null);
      setRestockId(null);
    } catch {
      setError(tr(
        'Saving failed. Check the record and stock before trying again.',
        'ማስቀመጥ አልተሳካም። እንደገና ከመሞከርዎ በፊት መዝገቡንና ክምችቱን ያረጋግጡ።'
      ));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const confirmDispense = () => {
    if (!selected || blocked || !pharmacist.trim() || !Object.values(checks).every(Boolean)) return;
    if (!pending.some(p => p.queueId === selected.queueId && p.rx.id === selected.rx.id)) {
      setError(tr('This prescription is no longer pending.', 'ይህ ትዕዛዝ ከአሁን በኋላ በመጠባበቅ ላይ አይደለም።'));
      return;
    }
    run(() => dispenseMedication(selected.queueId, selected.rx.id, pharmacist.trim()));
  };

  const confirmRestock = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(quantity);
    if (!restockItem || !Number.isInteger(amount) || amount <= 0 || batchConfirm.trim() !== restockItem.batchNumber) {
      setError(tr('Enter a whole number above zero and the exact batch number.', 'ከዜሮ በላይ ሙሉ ቁጥርና ትክክለኛውን ባች ቁጥር ያስገቡ።'));
      return;
    }
    run(() => adjustInventoryStock(restockItem.id, amount));
  };

  const expiryNote = (value: string) => {
    const status = expiryStatus(value);
    if (status === 'ok') return null;
    const label = {
      expired: tr('Expired', 'ጊዜው ያለፈበት'),
      soon: tr('Expires soon', 'ጊዜው ሊያልፍ ነው'),
      unknown: tr('Check date', 'ቀኑን ያረጋግጡ'),
    }[status];
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${status === 'expired' ? 'text-rose-700' : 'text-amber-800'}`}>
        <AlertTriangle className="h-3 w-3" />{label}
      </span>
    );
  };

  const errorLine = error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>;
  const cancel = (
    <button type="button" onClick={close} disabled={saving} className="px-3 py-1.5 text-sm font-semibold text-slate-600">
      {tr('Cancel', 'ሰርዝ')}
    </button>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-xl font-bold text-slate-900">{tr('Campus Dispensary & Pharmacy', 'የግቢው ፋርማሲና መድኃኒት ማከፋፈያ')}</h1>
        <label className="block text-sm font-semibold text-slate-700 sm:w-72">
          {tr('Duty pharmacist', 'ተረኛ ፋርማሲስት')}
          <input value={pharmacist} onChange={e => setPharmacist(e.target.value)} className={`${FIELD} mt-1`}
            placeholder={tr('Your name and title', 'ስምዎና ማዕረግዎ')} />
        </label>
      </header>

      <label className="relative block max-w-md">
        <span className="sr-only">{tr('Search', 'ፈልግ')}</span>
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} className={`${FIELD} pl-9`}
          placeholder={tr('Student, ticket, drug or batch', 'ተማሪ፣ ቲኬት፣ መድኃኒት ወይም ባች')} />
      </label>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="h-4 w-4 text-amber-600" />
            {tr('Pending prescriptions', 'በመጠባበቅ ላይ ያሉ ትዕዛዞች')} ({shownRx.length})
          </h2>
          <div className="mt-3 max-h-[550px] space-y-3 overflow-y-auto">
            {students.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">{tr('No pending prescriptions found.', 'የሚጠበቅ የመድኃኒት ትዕዛዝ የለም።')}</p>
            )}
            {students.map(items => (
              <article key={items[0].queueId} className="rounded-lg border border-slate-200 p-3 text-sm">
                <h3 className="font-semibold text-slate-900">{items[0].studentName}</h3>
                <p className="text-xs text-slate-600">{items[0].ticketNumber}, {items[0].studentId}, {items[0].department}</p>
                {items.map(item => (
                  <div key={item.rx.id} className="mt-2 flex items-start justify-between gap-3 border-t border-slate-100 pt-2">
                    <div>
                      <div className="font-bold text-slate-900">{item.rx.medicationName} ({item.rx.dosage})</div>
                      <div className="text-xs text-slate-600">{item.rx.frequency}, {item.rx.duration}</div>
                      {item.rx.instructions && <div className="text-xs text-teal-800">{item.rx.instructions}</div>}
                    </div>
                    <button type="button" onClick={() => openDispense(item)} className={`${PRIMARY} shrink-0`}>
                      {tr('Review', 'ገምግም')}
                    </button>
                  </div>
                ))}
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">{tr('Drug inventory', 'የመድኃኒት ክምችት')}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">{tr('Medication', 'መድኃኒት')}</th>
                  <th className="px-3 py-2">{tr('Stock', 'ክምችት')}</th>
                  <th className="px-3 py-2">{tr('Batch and expiry', 'ባችና ማብቂያ ቀን')}</th>
                  <th className="px-3 py-2"><span className="sr-only">{tr('Action', 'ተግባር')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownStock.map(item => (
                  <tr key={item.id}>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-xs text-slate-500">{item.dosageForm}, {item.category}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold tabular-nums">{item.stockQuantity} {item.unit}</div>
                      {item.stockQuantity <= item.minimumThreshold && (
                        <div className="text-xs font-semibold text-rose-700">{tr('At or below minimum', 'ዝቅተኛው ደረጃ ላይ ወይም በታች')} ({item.minimumThreshold})</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div>{item.batchNumber}</div>
                      <div className="text-slate-600">{item.expiryDate}</div>
                      {expiryNote(item.expiryDate)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button type="button" onClick={() => openRestock(item.id)}
                        className="rounded bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100">
                        {tr('Add stock', 'ክምችት ጨምር')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {selected && (
        <Modal title={tr('Check before dispensing', 'ከማደልዎ በፊት ያረጋግጡ')} onClose={close}>
          <p className="mt-2 text-sm">{selected.studentName} ({selected.studentId}), {selected.ticketNumber}</p>
          <p className="mt-2 text-sm font-bold">{selected.rx.medicationName} ({selected.rx.dosage})</p>
          <p className="text-sm">{selected.rx.frequency}, {selected.rx.duration}. {selected.rx.instructions}</p>

          <ul className="mt-3 space-y-1 rounded bg-slate-50 p-3 text-xs">
            {matches.length === 0 && <li>{tr('No matching inventory item found. Check the shelf.', 'በክምችት ዝርዝር ውስጥ አልተገኘም። መደርደሪያውን ያረጋግጡ።')}</li>}
            {matches.map(i => (
              <li key={i.id}>{i.name}: {i.stockQuantity} {i.unit}, {i.batchNumber}, {i.expiryDate} {expiryNote(i.expiryDate)}</li>
            ))}
          </ul>
          {blocked && <p className="mt-2 text-sm font-semibold text-rose-700">{tr('Cannot dispense: no unexpired stock.', 'ማደል አይቻልም፦ ጊዜው ያላለፈ ክምችት የለም።')}</p>}
          {!pharmacist.trim() && <p className="mt-2 text-sm text-rose-700">{tr('Close this and enter the pharmacist name first.', 'ይህን ዘግተው መጀመሪያ የፋርማሲስቱን ስም ያስገቡ።')}</p>}

          {([
            ['identity', tr('I confirmed the student’s identity.', 'የተማሪውን ማንነት አረጋግጫለሁ።')],
            ['safety', tr('I checked allergies and current medicines.', 'አለርጂና እየተወሰዱ ያሉ መድኃኒቶችን አረጋግጫለሁ።')],
            ['stock', tr('I checked the drug, strength, quantity and expiry on the pack.', 'መድኃኒቱን፣ ጥንካሬውን፣ ብዛቱንና ማብቂያ ቀኑን በፓኬቱ ላይ አረጋግጫለሁ።')],
          ] as const).map(([key, label]) => (
            <label key={key} className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={checks[key]}
                onChange={e => setChecks(c => ({ ...c, [key]: e.target.checked }))} />
              {label}
            </label>
          ))}

          {errorLine}
          <div className="mt-4 flex justify-end gap-2">
            {cancel}
            <button type="button" onClick={confirmDispense} className={PRIMARY}
              disabled={saving || blocked || !pharmacist.trim() || !Object.values(checks).every(Boolean)}>
              <CheckCircle2 className="mr-1 inline h-4 w-4" />
              {saving ? tr('Saving…', 'በማስቀመጥ ላይ…') : tr('Dispense', 'አድል')}
            </button>
          </div>
        </Modal>
      )}

      {restockItem && (
        <Modal title={tr('Add stock', 'ክምችት ጨምር')} onClose={close}>
          <form onSubmit={confirmRestock} className="mt-2 space-y-3">
            <p className="text-sm">{restockItem.name}, {tr('batch', 'ባች')} {restockItem.batchNumber}</p>
            <label className="block text-sm font-semibold">
              {tr('Quantity received', 'የተረከበው ብዛት')} ({restockItem.unit})
              <input type="number" min="1" step="1" required autoFocus value={quantity}
                onChange={e => setQuantity(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <label className="block text-sm font-semibold">
              {tr('Type the batch number on the pack', 'በፓኬቱ ላይ ያለውን ባች ቁጥር ይጻፉ')}
              <input required value={batchConfirm} onChange={e => setBatchConfirm(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            {errorLine}
            <div className="flex justify-end gap-2">
              {cancel}
              <button type="submit" disabled={saving} className={PRIMARY}>{tr('Add to stock', 'ወደ ክምችት ጨምር')}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
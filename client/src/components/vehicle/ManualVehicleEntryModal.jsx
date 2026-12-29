import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { X, Calendar, Clock, Car, User, AlertTriangle, CheckCircle2, MapPinOff } from 'lucide-react';

export default function ManualVehicleEntryModal({ isOpen, onClose, defaultIncludeCheckout = false, onSuccess }) {
  const toast = useToast();
  const todayStr = new Date().toISOString().split('T')[0];

  const [vehicles, setVehicles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [vehicleId, setVehicleId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [entryDate, setEntryDate] = useState(todayStr);
  const [checkinTime, setCheckinTime] = useState('08:30');
  const [openingMeter, setOpeningMeter] = useState('');
  const [includeCheckout, setIncludeCheckout] = useState(defaultIncludeCheckout);
  const [checkoutDate, setCheckoutDate] = useState(todayStr);
  const [checkoutTime, setCheckoutTime] = useState('17:30');
  const [closingMeter, setClosingMeter] = useState('');
  const [reason, setReason] = useState('Forgot to check in');

  const [step, setStep] = useState('form'); // 'form' | 'confirm' | 'conflict'
  const [conflictRecord, setConflictRecord] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setIncludeCheckout(defaultIncludeCheckout);
    setStep('form');
    setConflictRecord(null);
    loadOptions();
  }, [isOpen, defaultIncludeCheckout]);

  async function loadOptions() {
    setLoadingData(true);
    try {
      const [vehRes, empRes] = await Promise.all([
        api.get('/vehicles').catch(() => ({ vehicles: [] })),
        api.get('/employees').catch(() => ({ employees: [] }))
      ]);
      const activeVehs = (vehRes.vehicles || []).filter((v) => v.is_active !== false);
      const activeEmps = (empRes.employees || []).filter((e) => e.is_active !== false);
      setVehicles(activeVehs);
      setEmployees(activeEmps);

      if (activeVehs.length > 0 && !vehicleId) {
        const first = activeVehs[0];
        setVehicleId(String(first.id));
        if (first.assigned_employee_id) setEmployeeId(String(first.assigned_employee_id));
        if (first.current_meter !== undefined) setOpeningMeter(String(first.current_meter || 0));
      }
    } finally {
      setLoadingData(false);
    }
  }

  function handleVehicleChange(val) {
    setVehicleId(val);
    const v = vehicles.find((item) => String(item.id) === String(val));
    if (v) {
      if (v.assigned_employee_id) setEmployeeId(String(v.assigned_employee_id));
      setOpeningMeter(String(v.current_meter || 0));
    }
  }

  if (!isOpen) return null;

  const selectedVehicle = vehicles.find((v) => String(v.id) === String(vehicleId));
  const selectedEmployee = employees.find((e) => String(e.id) === String(employeeId));

  function validateForm(e) {
    e.preventDefault();
    if (!vehicleId || !employeeId) {
      toast.warning('Please select both vehicle and assigned employee.');
      return;
    }
    if (!entryDate || !checkinTime) {
      toast.warning('Please enter the actual check-in date and time.');
      return;
    }
    if (entryDate > todayStr) {
      toast.error('Check-in date cannot be in the future.');
      return;
    }
    if (openingMeter === '' || parseFloat(openingMeter) < 0) {
      toast.warning('Please enter a valid opening meter reading.');
      return;
    }
    if (includeCheckout) {
      if (!checkoutDate || !checkoutTime) {
        toast.warning('Please enter check-out date and time.');
        return;
      }
      const inDt = new Date(`${entryDate}T${checkinTime}:00+05:00`);
      const outDt = new Date(`${checkoutDate}T${checkoutTime}:00+05:00`);
      if (outDt <= inDt) {
        toast.error('Check-out date/time must be after check-in date/time.');
        return;
      }
      if (closingMeter === '' || parseFloat(closingMeter) < parseFloat(openingMeter)) {
        toast.error('Closing KM cannot be less than Opening KM.');
        return;
      }
    }
    setStep('confirm');
  }

  async function submitEntry(confirmOverwrite = false) {
    setSubmitting(true);
    try {
      const payload = {
        vehicle_id: parseInt(vehicleId, 10),
        employee_id: parseInt(employeeId, 10),
        checkin_time: `${entryDate}T${checkinTime}:00+05:00`,
        opening_meter: parseFloat(openingMeter),
        include_checkout: includeCheckout,
        checkout_time: includeCheckout ? `${checkoutDate}T${checkoutTime}:00+05:00` : null,
        closing_meter: includeCheckout ? parseFloat(closingMeter) : null,
        reason: reason.trim() || 'Forgot to check in',
        confirm_overwrite: confirmOverwrite
      };

      await api.post('/checkins/manual-entry', payload);
      toast.success('Manual vehicle record saved with audit history.');
      window.dispatchEvent(new CustomEvent('app:data-sync'));
      onSuccess?.();
      onClose();
    } catch (err) {
      if (err.status === 409 || err.data?.conflict) {
        setConflictRecord(err.data?.existing || null);
        setStep('conflict');
        return;
      }
      toast.error(err.message || 'Failed to save manual entry.');
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 560, padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ padding: '18px 24px', background: '#FFFFFF', borderBottom: '1px solid #EAE1D7', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="badge badge-red" style={{ marginBottom: 4 }}>Authorized Manual Entry</span>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1A1517' }}>
              Historical Vehicle Check-In / Check-Out
            </h3>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 24 }}>
          {loadingData ? (
            <div className="page-loader" style={{ minHeight: 160 }}><div className="loader" /></div>
          ) : step === 'form' ? (
            <form onSubmit={validateForm} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: '10px 12px', borderRadius: 10, background: '#F7F1EA', border: '1px solid #EAE1D7', fontSize: 12, color: '#4D4346', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPinOff size={16} color="#670626" style={{ flexShrink: 0 }} />
                <span>GPS will be recorded as <strong>Unavailable (Manual Entry)</strong> — no fake GPS coordinates or tracking points are created.</span>
              </div>

              <div className="responsive-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label"><Car size={13} style={{ display: 'inline', marginRight: 4 }} /> Vehicle *</label>
                  <select className="form-input form-select" value={vehicleId} onChange={(e) => handleVehicleChange(e.target.value)} required>
                    <option value="">Select vehicle</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.name} ({v.number_plate})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label"><User size={13} style={{ display: 'inline', marginRight: 4 }} /> Assigned Employee *</label>
                  <select className="form-input form-select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required>
                    <option value="">Select employee</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.name} ({emp.employee_id})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="responsive-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label"><Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> Actual Date *</label>
                  <input type="date" className="form-input" max={todayStr} value={entryDate} onChange={(e) => { setEntryDate(e.target.value); setCheckoutDate(e.target.value); }} required />
                </div>
                <div className="form-group">
                  <label className="form-label"><Clock size={13} style={{ display: 'inline', marginRight: 4 }} /> Check-In Time *</label>
                  <input type="time" className="form-input" value={checkinTime} onChange={(e) => setCheckinTime(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Opening KM *</label>
                  <input type="number" step="0.1" min="0" className="form-input" value={openingMeter} onChange={(e) => setOpeningMeter(e.target.value)} required />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#1A1517', cursor: 'pointer', padding: '6px 0' }}>
                <input
                  type="checkbox"
                  checked={includeCheckout}
                  onChange={(e) => setIncludeCheckout(e.target.checked)}
                  style={{ accentColor: '#670626', width: 16, height: 16 }}
                />
                Also record Check-Out date/time &amp; closing meter
              </label>

              {includeCheckout && (
                <div className="responsive-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, padding: 12, background: '#F7F1EA', borderRadius: 12, border: '1px solid #EAE1D7' }}>
                  <div className="form-group">
                    <label className="form-label">Check-Out Date *</label>
                    <input type="date" className="form-input" min={entryDate} max={todayStr} value={checkoutDate} onChange={(e) => setCheckoutDate(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Check-Out Time *</label>
                    <input type="time" className="form-input" value={checkoutTime} onChange={(e) => setCheckoutTime(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Closing KM *</label>
                    <input type="number" step="0.1" min={openingMeter || 0} className="form-input" value={closingMeter} onChange={(e) => setClosingMeter(e.target.value)} required />
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Reason / Remark *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., Forgot to check in"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn btn-primary">Review &amp; Confirm</button>
              </div>
            </form>
          ) : step === 'confirm' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#670626', fontWeight: 700, fontSize: 15 }}>
                <CheckCircle2 size={20} /> Confirm Historical Manual Entry
              </div>
              <div className="checkin-summary" style={{ marginTop: 0 }}>
                <div className="summary-row"><span>Entry Type</span><span style={{ color: '#670626' }}>Manual Entry</span></div>
                <div className="summary-row"><span>Vehicle</span><span>{selectedVehicle?.name} ({selectedVehicle?.number_plate})</span></div>
                <div className="summary-row"><span>Employee</span><span>{selectedEmployee?.name}</span></div>
                <div className="summary-row"><span>Check-In</span><span>{entryDate} at {checkinTime} ({openingMeter} KM)</span></div>
                {includeCheckout && (
                  <div className="summary-row"><span>Check-Out</span><span>{checkoutDate} at {checkoutTime} ({closingMeter} KM)</span></div>
                )}
                <div className="summary-row"><span>GPS Status</span><span>Unavailable (Manual Entry)</span></div>
                <div className="summary-row"><span>Reason</span><span>{reason}</span></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep('form')} disabled={submitting}>Back</button>
                <button type="button" className="btn btn-primary" onClick={() => submitEntry(false)} disabled={submitting}>
                  {submitting ? 'Saving...' : 'Confirm & Save Record'}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: 14, borderRadius: 12, background: '#F4E6EA', border: '1px solid rgba(103, 6, 38, 0.25)', color: '#670626', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>Existing Record Found for {entryDate}</div>
                  <div style={{ fontSize: 12.5, marginTop: 4, color: '#1A1517' }}>
                    A check-in record already exists for this vehicle and employee on {entryDate}
                    {conflictRecord?.meter_reading ? ` (Opening KM: ${conflictRecord.meter_reading})` : ''}.
                    Updating it will preserve the previous values in the System Audit Logs.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep('form')} disabled={submitting}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={() => submitEntry(true)} disabled={submitting}>
                  {submitting ? 'Updating...' : 'Confirm Update & Log Audit'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

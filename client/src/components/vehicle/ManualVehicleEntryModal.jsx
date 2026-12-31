import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { X, Calendar, Clock, Car, User, AlertTriangle, CheckCircle2, MapPinOff } from 'lucide-react';

export default function ManualVehicleEntryModal({
  isOpen,
  onClose,
  defaultIncludeCheckout = false,
  initialMode = 'new', // 'new' | 'missing_checkout'
  initialCheckinId = null,
  onSuccess
}) {
  const toast = useToast();
  const todayStr = new Date().toISOString().split('T')[0];

  const [mode, setMode] = useState(initialMode); // 'missing_checkout' | 'new'
  const [vehicles, setVehicles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [openCheckins, setOpenCheckins] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Missing checkout state
  const [selectedOpenId, setSelectedOpenId] = useState('');
  const [missingOutDate, setMissingOutDate] = useState(todayStr);
  const [missingOutTime, setMissingOutTime] = useState('17:30');
  const [missingClosingMeter, setMissingClosingMeter] = useState('');
  const [missingReason, setMissingReason] = useState('Employee forgot to check out');

  // New historical entry state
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
    setMode(initialCheckinId ? 'missing_checkout' : initialMode);
    setIncludeCheckout(defaultIncludeCheckout);
    setStep('form');
    setConflictRecord(null);
    loadOptions();
  }, [isOpen, defaultIncludeCheckout, initialMode, initialCheckinId]);

  async function loadOptions() {
    setLoadingData(true);
    try {
      const [vehRes, empRes, openRes] = await Promise.all([
        api.get('/vehicles').catch(() => ({ vehicles: [] })),
        api.get('/employees').catch(() => ({ employees: [] })),
        api.get('/checkins/open-checkins').catch(() => ({ openCheckins: [] }))
      ]);
      const activeVehs = (vehRes.vehicles || []).filter((v) => v.is_active !== false);
      const activeEmps = (empRes.employees || []).filter((e) => e.is_active !== false);
      const openList = openRes.openCheckins || [];

      setVehicles(activeVehs);
      setEmployees(activeEmps);
      setOpenCheckins(openList);

      if (activeVehs.length > 0 && !vehicleId) {
        const first = activeVehs[0];
        setVehicleId(String(first.id));
        if (first.assigned_employee_id) setEmployeeId(String(first.assigned_employee_id));
        if (first.current_meter !== undefined) setOpeningMeter(String(first.current_meter || 0));
      }

      if (initialCheckinId) {
        const found = openList.find((c) => String(c.checkin_id) === String(initialCheckinId));
        if (found) selectOpenCheckin(found);
      } else if (openList.length > 0 && !selectedOpenId) {
        selectOpenCheckin(openList[0]);
      }
    } finally {
      setLoadingData(false);
    }
  }

  function selectOpenCheckin(item) {
    setSelectedOpenId(String(item.checkin_id));
    const inDate = new Date(item.checkin_time);
    const localDate = !isNaN(inDate.getTime()) ? inDate.toISOString().split('T')[0] : todayStr;
    setMissingOutDate(localDate);
    setMissingOutTime('17:30');
    setMissingClosingMeter(String(item.opening_km || 0));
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
  const selectedOpen = openCheckins.find((c) => String(c.checkin_id) === String(selectedOpenId));

  function validateMissingCheckoutForm(e) {
    e.preventDefault();
    if (!selectedOpen) {
      toast.warning('Please select an open check-in record.');
      return;
    }
    if (!missingOutDate || !missingOutTime) {
      toast.warning('Please enter the actual check-out date and time.');
      return;
    }
    const outDt = new Date(`${missingOutDate}T${missingOutTime}:00+05:00`);
    const origInDt = new Date(selectedOpen.checkin_time);
    if (outDt > new Date()) {
      toast.error('Check-out date/time cannot be in the future.');
      return;
    }
    if (outDt <= origInDt) {
      toast.error('Check-out date/time must be after the original check-in date/time.');
      return;
    }
    const openingKm = parseFloat(selectedOpen.opening_km || 0);
    const closingKm = parseFloat(missingClosingMeter);
    if (missingClosingMeter === '' || isNaN(closingKm) || closingKm < openingKm) {
      toast.error(`Closing meter cannot be less than original check-in reading (${openingKm} KM).`);
      return;
    }
    setStep('confirm');
  }

  function validateNewForm(e) {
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

  async function submitMissingCheckout() {
    setSubmitting(true);
    try {
      await api.post('/checkins/add-missing-checkout', {
        checkin_id: parseInt(selectedOpenId, 10),
        checkout_time: `${missingOutDate}T${missingOutTime}:00+05:00`,
        closing_meter: parseFloat(missingClosingMeter),
        reason: missingReason.trim() || 'Employee forgot to check out'
      });
      toast.success('Missing checkout added and audit log saved.');
      window.dispatchEvent(new CustomEvent('app:data-sync'));
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to add missing checkout.');
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitNewEntry(confirmOverwrite = false) {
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
      <div className="modal-content" style={{ maxWidth: 580, padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ padding: '18px 24px', background: 'rgba(255,255,255,0.85)', borderBottom: '1px solid rgba(24,21,22,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="badge badge-red" style={{ marginBottom: 4 }}>Boss / Manager / Controller Only</span>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1E1B2E' }}>
              Manual Historical Vehicle Entry
            </h3>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Mode Tabs */}
        {step === 'form' && (
          <div className="tabs" style={{ margin: '0 24px', paddingTop: 8 }}>
            <button
              type="button"
              className={`tab ${mode === 'missing_checkout' ? 'active' : ''}`}
              onClick={() => setMode('missing_checkout')}
            >
              Add Missing Checkout ({openCheckins.length})
            </button>
            <button
              type="button"
              className={`tab ${mode === 'new' ? 'active' : ''}`}
              onClick={() => setMode('new')}
            >
              New Historical Check-In
            </button>
          </div>
        )}

        <div style={{ padding: 24 }}>
          {loadingData ? (
            <div className="page-loader" style={{ minHeight: 160 }}><div className="loader" /></div>
          ) : step === 'form' && mode === 'missing_checkout' ? (
            openCheckins.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                <CheckCircle2 size={40} color="#0D8A6B" style={{ margin: '0 auto 10px' }} />
                <h4 style={{ margin: '0 0 6px', color: '#1E1B2E' }}>No Open Check-Ins</h4>
                <p style={{ fontSize: 13, color: '#756B6E', marginBottom: 16 }}>All recorded check-ins already have a checkout.</p>
                <button type="button" className="btn btn-primary" onClick={() => setMode('new')}>
                  Create New Historical Check-In
                </button>
              </div>
            ) : (
              <form onSubmit={validateMissingCheckoutForm} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ padding: '10px 12px', borderRadius: 10, background: '#E3F6EE', border: '1px solid rgba(30,90,70,0.18)', fontSize: 12, color: '#1E1B2E', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MapPinOff size={16} color="#0D8A6B" style={{ flexShrink: 0 }} />
                  <span>Original check-in stays preserved unchanged. Missing checkout is marked <strong>Manual Entry</strong> with GPS Unavailable.</span>
                </div>

                <div className="form-group">
                  <label className="form-label">Select Open Check-In (Checkout Missing) *</label>
                  <select
                    className="form-input form-select"
                    value={selectedOpenId}
                    onChange={(e) => {
                      const found = openCheckins.find((c) => String(c.checkin_id) === e.target.value);
                      if (found) selectOpenCheckin(found);
                    }}
                    required
                  >
                    {openCheckins.map((c) => (
                      <option key={c.checkin_id} value={c.checkin_id}>
                        {new Date(c.checkin_time).toLocaleDateString()} {new Date(c.checkin_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — {c.employee_name} • {c.vehicle_name} ({c.number_plate}) • {c.opening_km} KM
                      </option>
                    ))}
                  </select>
                </div>

                {selectedOpen && (
                  <div style={{ padding: 12, borderRadius: 10, background: '#E0F2FE', fontSize: 12.5, color: '#1E1B2E', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div><strong>Original Check-In:</strong> {new Date(selectedOpen.checkin_time).toLocaleString()}</div>
                    <div><strong>Opening Meter:</strong> {parseFloat(selectedOpen.opening_km || 0).toLocaleString()} KM</div>
                  </div>
                )}

                <div className="responsive-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Check-Out Date *</label>
                    <input type="date" className="form-input" max={todayStr} value={missingOutDate} onChange={(e) => setMissingOutDate(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Check-Out Time *</label>
                    <input type="time" className="form-input" value={missingOutTime} onChange={(e) => setMissingOutTime(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Closing Meter (KM) *</label>
                    <input type="number" step="0.1" min={selectedOpen?.opening_km || 0} className="form-input" value={missingClosingMeter} onChange={(e) => setMissingClosingMeter(e.target.value)} required />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Reason / Remarks *</label>
                  <input type="text" className="form-input" value={missingReason} onChange={(e) => setMissingReason(e.target.value)} placeholder="e.g., Employee forgot to check out" required />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Review &amp; Confirm Checkout</button>
                </div>
              </form>
            )
          ) : step === 'form' ? (
            <form onSubmit={validateNewForm} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: '10px 12px', borderRadius: 10, background: '#F6F3FA', border: '1px solid rgba(24,21,22,0.08)', fontSize: 12, color: '#474042', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPinOff size={16} color="#6D5CE7" style={{ flexShrink: 0 }} />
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

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#1E1B2E', cursor: 'pointer', padding: '6px 0' }}>
                <input
                  type="checkbox"
                  checked={includeCheckout}
                  onChange={(e) => setIncludeCheckout(e.target.checked)}
                  style={{ accentColor: '#6D5CE7', width: 16, height: 16 }}
                />
                Also record Check-Out date/time &amp; closing meter
              </label>

              {includeCheckout && (
                <div className="responsive-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, padding: 12, background: '#F6F3FA', borderRadius: 12, border: '1px solid rgba(24,21,22,0.08)' }}>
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
          ) : step === 'confirm' && mode === 'missing_checkout' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#6D5CE7', fontWeight: 700, fontSize: 15 }}>
                <CheckCircle2 size={20} /> Confirm Missing Checkout Entry
              </div>
              <div className="checkin-summary" style={{ marginTop: 0 }}>
                <div className="summary-row"><span>Entry Type</span><span style={{ color: '#6D5CE7' }}>Manual Missing Checkout</span></div>
                <div className="summary-row"><span>Vehicle</span><span>{selectedOpen?.vehicle_name} ({selectedOpen?.number_plate})</span></div>
                <div className="summary-row"><span>Employee</span><span>{selectedOpen?.employee_name}</span></div>
                <div className="summary-row"><span>Original Check-In</span><span>{new Date(selectedOpen?.checkin_time).toLocaleString()} ({selectedOpen?.opening_km} KM)</span></div>
                <div className="summary-row"><span>New Check-Out</span><span>{missingOutDate} at {missingOutTime} ({missingClosingMeter} KM)</span></div>
                <div className="summary-row"><span>GPS Status</span><span>Unavailable (Manual Entry)</span></div>
                <div className="summary-row"><span>Reason</span><span>{missingReason}</span></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep('form')} disabled={submitting}>Back</button>
                <button type="button" className="btn btn-primary" onClick={submitMissingCheckout} disabled={submitting}>
                  {submitting ? 'Saving...' : 'Confirm & Add Checkout'}
                </button>
              </div>
            </div>
          ) : step === 'confirm' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#6D5CE7', fontWeight: 700, fontSize: 15 }}>
                <CheckCircle2 size={20} /> Confirm Historical Manual Entry
              </div>
              <div className="checkin-summary" style={{ marginTop: 0 }}>
                <div className="summary-row"><span>Entry Type</span><span style={{ color: '#6D5CE7' }}>Manual Entry</span></div>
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
                <button type="button" className="btn btn-primary" onClick={() => submitNewEntry(false)} disabled={submitting}>
                  {submitting ? 'Saving...' : 'Confirm & Save Record'}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: 14, borderRadius: 12, background: '#EDE9FE', border: '1px solid rgba(109, 92, 231, 0.25)', color: '#6D5CE7', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>Existing Record Found for {entryDate}</div>
                  <div style={{ fontSize: 12.5, marginTop: 4, color: '#1E1B2E' }}>
                    A check-in record already exists for this vehicle and employee on {entryDate}
                    {conflictRecord?.meter_reading ? ` (Opening KM: ${conflictRecord.meter_reading})` : ''}.
                    Updating it will preserve the previous values in the System Audit Logs.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep('form')} disabled={submitting}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={() => submitNewEntry(true)} disabled={submitting}>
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

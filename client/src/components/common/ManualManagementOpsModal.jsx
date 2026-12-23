import { useState, useEffect } from 'react';
import { useToast } from '../../contexts/ToastContext';
import api from '../../services/api';
import { X, Calendar, ClipboardCheck, Route, Clock, User, Car, MapPin, CheckCircle2 } from 'lucide-react';

export default function ManualManagementOpsModal({ isOpen, onClose }) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('attendance'); // 'attendance' | 'checkin' | 'checkout'
  const [employees, setEmployees] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(false);

  // Manual Attendance Form
  const [attEmployeeId, setAttEmployeeId] = useState('');
  const [attType, setAttType] = useState('office');
  const [attDate, setAttDate] = useState(new Date().toISOString().split('T')[0]);
  const [attTime, setAttTime] = useState('08:30');
  const [includeCheckOut, setIncludeCheckOut] = useState(true);
  const [attOutTime, setAttOutTime] = useState('17:30');
  const [attLocation, setAttLocation] = useState('Head Office Faisalabad');
  const [attStatus, setAttStatus] = useState('present');
  const [attNotes, setAttNotes] = useState('');
  const [openAttendanceRecords, setOpenAttendanceRecords] = useState([]);
  const [selectedOpenRecordId, setSelectedOpenRecordId] = useState(null);

  // Manual Vehicle Check-in Form
  const [chkVehicleId, setChkVehicleId] = useState('');
  const [chkEmployeeId, setChkEmployeeId] = useState('');
  const [chkMeter, setChkMeter] = useState('');
  const [chkTime, setChkTime] = useState('08:30');
  const [chkNotes, setChkNotes] = useState('');

  // Manual Vehicle Check-out Form
  const [outVehicleId, setOutVehicleId] = useState('');
  const [outEmployeeId, setOutEmployeeId] = useState('');
  const [outMeter, setOutMeter] = useState('');
  const [outLocation, setOutLocation] = useState('Head Office Faisalabad');
  const [outTime, setOutTime] = useState('17:30');
  const [outNotes, setOutNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  async function loadData() {
    try {
      const [empRes, vehRes, openAttRes] = await Promise.all([
        api.get('/employees').catch(() => ({ employees: [] })),
        api.get('/vehicles').catch(() => ({ vehicles: [] })),
        api.get('/attendance/open-records').catch(() => ({ records: [] }))
      ]);
      const activeEmps = (empRes.employees || []).filter(e => e.is_active && e.role !== 'admin');
      const activeVehs = (vehRes.vehicles || []).filter(v => v.is_active);
      setEmployees(activeEmps);
      setVehicles(activeVehs);
      setOpenAttendanceRecords(openAttRes?.records || []);

      if (activeEmps.length > 0) {
        setAttEmployeeId(activeEmps[0].id);
        setChkEmployeeId(activeEmps[0].id);
        setOutEmployeeId(activeEmps[0].id);
      }
      if (activeVehs.length > 0) {
        setChkVehicleId(activeVehs[0].id);
        setOutVehicleId(activeVehs[0].id);
        setChkMeter(parseFloat(activeVehs[0].current_meter || 0).toString());
      }
    } catch {
      // quiet fail
    }
  }

  // Active open record for currently selected employee
  const employeeOpenRecord = openAttendanceRecords.find(
    r => String(r.employee_id) === String(attEmployeeId)
  );

  // Calculate duration preview
  const getDurationPreview = () => {
    if (!includeCheckOut || !attTime || !attOutTime) return null;
    const [inH, inM] = attTime.split(':').map(Number);
    const [outH, outM] = attOutTime.split(':').map(Number);
    const totalMins = (outH * 60 + outM) - (inH * 60 + inM);
    if (totalMins < 0) return { error: 'Check-out cannot be earlier than check-in time' };
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const decimalHours = (totalMins / 60).toFixed(2);
    return {
      text: `${hrs} hrs ${mins} mins (${decimalHours} hrs)`,
      decimal: decimalHours,
      isValid: true
    };
  };

  const durationPreview = getDurationPreview();

  if (!isOpen) return null;

  // Handle Manual Attendance
  const handleAttendanceSubmit = async (e) => {
    e.preventDefault();
    if (!attEmployeeId) return toast.warning('Select an employee');

    if (includeCheckOut && attOutTime) {
      const [inH, inM] = attTime.split(':').map(Number);
      const [outH, outM] = attOutTime.split(':').map(Number);
      if (outH * 60 + outM < inH * 60 + inM) {
        return toast.error('Check-out time cannot be earlier than check-in time.');
      }
    }

    setLoading(true);
    try {
      const checkInTimestamp = `${attDate}T${attTime}:00+05:00`;
      const checkOutTimestamp = includeCheckOut && attOutTime ? `${attDate}T${attOutTime}:00+05:00` : null;

      if (selectedOpenRecordId) {
        // Specifically updating an existing open record
        await api.patch(`/attendance/manual/${selectedOpenRecordId}`, {
          check_in_time: checkInTimestamp,
          check_out_time: checkOutTimestamp,
          location_name: attLocation,
          notes: attNotes
        });
        toast.success('Open attendance record updated with check-out successfully!');
      } else {
        await api.post('/attendance/manual', {
          employee_id: parseInt(attEmployeeId, 10),
          attendance_type: attType,
          check_in_time: checkInTimestamp,
          check_out_time: checkOutTimestamp,
          location_name: attLocation,
          project_name: attType === 'office' ? 'SAFE SOLUTIONS HQ' : 'Field Operations Site',
          status: attStatus,
          notes: attNotes
        });
        toast.success(
          checkOutTimestamp
            ? 'Manual Attendance (Check-In & Check-Out) logged successfully!'
            : 'Manual Check-In logged successfully!'
        );
      }
      window.dispatchEvent(new CustomEvent('app:data-sync'));
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to record manual attendance');
    } finally {
      setLoading(false);
    }
  };

  // Handle Manual Check-In
  const handleCheckinSubmit = async (e) => {
    e.preventDefault();
    if (!chkVehicleId || !chkEmployeeId) return toast.warning('Select vehicle and driver');
    if (chkMeter === '') return toast.warning('Enter opening meter');
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const checkinTime = `${today}T${chkTime}:00+05:00`;
      await api.post('/checkins/manual-checkin', {
        vehicle_id: parseInt(chkVehicleId, 10),
        employee_id: parseInt(chkEmployeeId, 10),
        meter_reading: parseFloat(chkMeter),
        checkin_time: checkinTime,
        notes: chkNotes
      });
      toast.success('Manual Vehicle Check-In logged successfully!');
      window.dispatchEvent(new CustomEvent('app:data-sync'));
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to record manual check-in');
    } finally {
      setLoading(false);
    }
  };

  // Handle Manual Check-Out
  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    if (!outVehicleId || !outEmployeeId) return toast.warning('Select vehicle and driver');
    if (outMeter === '') return toast.warning('Enter closing meter');
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const checkoutTime = `${today}T${outTime}:00+05:00`;
      const res = await api.post('/checkins/manual-checkout', {
        vehicle_id: parseInt(outVehicleId, 10),
        employee_id: parseInt(outEmployeeId, 10),
        meter_reading: parseFloat(outMeter),
        checkout_time: checkoutTime,
        checkout_location: outLocation,
        notes: outNotes
      });
      toast.success(`Manual Check-Out logged! Distance: +${res.distance_km || 0} KM`);
      window.dispatchEvent(new CustomEvent('app:data-sync'));
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to record manual check-out');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(159, 178, 172, 0.7)',
        backdropFilter: 'blur(6px)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
      onClick={onClose}
    >
      <div
        className="card-elevated animate-scale-in"
        style={{
          background: '#ffffff',
          width: '100%',
          maxWidth: 580,
          borderRadius: 20,
          overflow: 'hidden',
          boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
          border: '1px solid #e2e8f0'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            background: 'linear-gradient(135deg, #466B5F 0%, #34393B 100%)',
            color: '#fff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>
              ⚡ Manager & Controller Operations Override
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 11, color: 'rgba(255,255,255,0.8)' }}>
              Manual Emergency Entry: Attendance, Vehicle Check-In & Check-Out
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Selection */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderBottom: '1px solid #e2e8f0' }}>
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: activeTab === 'attendance' ? '#fff' : '#f8fafc',
              borderBottom: activeTab === 'attendance' ? '3px solid #466B5F' : 'none',
              fontWeight: 700,
              fontSize: 12,
              color: activeTab === 'attendance' ? '#466B5F' : '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            <Calendar size={15} /> Attendance
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: activeTab === 'checkin' ? '#fff' : '#f8fafc',
              borderBottom: activeTab === 'checkin' ? '3px solid #059669' : 'none',
              fontWeight: 700,
              fontSize: 12,
              color: activeTab === 'checkin' ? '#059669' : '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            <ClipboardCheck size={15} /> Vehicle Check-In
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('checkout')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: activeTab === 'checkout' ? '#fff' : '#f8fafc',
              borderBottom: activeTab === 'checkout' ? '3px solid #34393B' : 'none',
              fontWeight: 700,
              fontSize: 12,
              color: activeTab === 'checkout' ? '#34393B' : '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            <Route size={15} /> Vehicle Check-Out
          </button>
        </div>

        {/* Tab 1: Manual Attendance */}
        {activeTab === 'attendance' && (
          <form onSubmit={handleAttendanceSubmit} style={{ padding: 20 }}>
            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Select Employee *</label>
              <select
                className="form-input"
                value={attEmployeeId}
                onChange={e => setAttEmployeeId(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              >
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_id}) — {emp.designation || 'Staff'}
                  </option>
                ))}
              </select>
            </div>

            {/* Open record alert */}
            {employeeOpenRecord && (
              <div style={{
                marginBottom: 14,
                padding: '10px 12px',
                background: '#FEF3C7',
                border: '1px solid #F59E0B',
                borderRadius: 8,
                fontSize: 12,
                color: '#92400E'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <strong>⚠️ Open Check-in Found:</strong> Checked in at {new Date(employeeOpenRecord.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })} without check-out.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOpenRecordId(employeeOpenRecord.id);
                      const inD = new Date(employeeOpenRecord.check_in_time);
                      setAttDate(inD.toISOString().split('T')[0]);
                      setAttTime(inD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }));
                      setIncludeCheckOut(true);
                      toast.info(`Completing check-out for open record #${employeeOpenRecord.id}`);
                    }}
                    style={{
                      background: selectedOpenRecordId === employeeOpenRecord.id ? '#059669' : '#D97706',
                      color: '#fff',
                      border: 'none',
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {selectedOpenRecordId === employeeOpenRecord.id ? '✓ Targeting Open Record' : '⚡ Complete Open Check-Out'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Attendance Type</label>
                <select
                  className="form-input"
                  value={attType}
                  onChange={e => setAttType(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                >
                  <option value="office">🏢 Office Attendance</option>
                  <option value="site">🏗️ Site Attendance</option>
                </select>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Status</label>
                <select
                  className="form-input"
                  value={attStatus}
                  onChange={e => setAttStatus(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                >
                  <option value="present">Present (On-Duty)</option>
                  <option value="late">Late Arrival</option>
                </select>
              </div>
            </div>

            {/* Date & Check-in / Check-out Grid */}
            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Date *</label>
              <input
                type="date"
                className="form-input"
                value={attDate}
                onChange={e => setAttDate(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Check-In Time *</label>
                <input
                  type="time"
                  className="form-input"
                  value={attTime}
                  onChange={e => setAttTime(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                  required
                />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, margin: 0 }}>Check-Out Time</label>
                  <label style={{ fontSize: 11, color: '#466B5F', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={includeCheckOut}
                      onChange={e => setIncludeCheckOut(e.target.checked)}
                    />
                    Include
                  </label>
                </div>
                <input
                  type="time"
                  className="form-input"
                  value={attOutTime}
                  onChange={e => setAttOutTime(e.target.value)}
                  disabled={!includeCheckOut}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    fontSize: 13,
                    background: includeCheckOut ? '#fff' : '#f1f5f9'
                  }}
                />
              </div>
            </div>

            {/* Live Duration Preview */}
            {durationPreview && (
              <div style={{
                marginBottom: 14,
                padding: '8px 12px',
                borderRadius: 8,
                background: durationPreview.isValid ? '#ECFDF5' : '#FEF2F2',
                border: `1px solid ${durationPreview.isValid ? '#A7F3D0' : '#FECACA'}`,
                color: durationPreview.isValid ? '#065F46' : '#991B1B',
                fontSize: 12,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}>
                {durationPreview.isValid ? (
                  <>⏱️ Work Duration: {durationPreview.text}</>
                ) : (
                  <>⚠️ {durationPreview.error}</>
                )}
              </div>
            )}

            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Location Name</label>
              <input
                type="text"
                className="form-input"
                value={attLocation}
                onChange={e => setAttLocation(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Management Remarks (Optional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Reason for manual entry or checkout completion..."
                value={attNotes}
                onChange={e => setAttNotes(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', background: '#466B5F', fontWeight: 700, padding: '11px' }}
            >
              {loading ? 'Submitting...' : 'Mark Manual Attendance'}
            </button>
          </form>
        )}

        {/* Tab 2: Manual Vehicle Check-In */}
        {activeTab === 'checkin' && (
          <form onSubmit={handleCheckinSubmit} style={{ padding: 20 }}>
            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Select Vehicle *</label>
              <select
                className="form-input"
                value={chkVehicleId}
                onChange={e => {
                  setChkVehicleId(e.target.value);
                  const v = vehicles.find(veh => veh.id === parseInt(e.target.value, 10));
                  if (v) setChkMeter(parseFloat(v.current_meter || 0).toString());
                }}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              >
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.number_plate})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Select Driver / Employee *</label>
              <select
                className="form-input"
                value={chkEmployeeId}
                onChange={e => setChkEmployeeId(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              >
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_id})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Opening Meter (KM) *</label>
                <input
                  type="number"
                  step="0.1"
                  className="form-input"
                  placeholder="e.g. 15400"
                  value={chkMeter}
                  onChange={e => setChkMeter(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Check-In Time *</label>
                <input
                  type="time"
                  className="form-input"
                  value={chkTime}
                  onChange={e => setChkTime(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                  required
                />
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Remarks</label>
              <input
                type="text"
                className="form-input"
                placeholder="Reason / notes..."
                value={chkNotes}
                onChange={e => setChkNotes(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', background: '#059669', fontWeight: 700, padding: '11px' }}
            >
              {loading ? 'Submitting...' : 'Log Manual Check-In'}
            </button>
          </form>
        )}

        {/* Tab 3: Manual Vehicle Check-Out */}
        {activeTab === 'checkout' && (
          <form onSubmit={handleCheckoutSubmit} style={{ padding: 20 }}>
            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Select Vehicle *</label>
              <select
                className="form-input"
                value={outVehicleId}
                onChange={e => setOutVehicleId(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              >
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.number_plate})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Select Driver / Employee *</label>
              <select
                className="form-input"
                value={outEmployeeId}
                onChange={e => setOutEmployeeId(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                required
              >
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_id})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Closing Meter (KM) *</label>
                <input
                  type="number"
                  step="0.1"
                  className="form-input"
                  placeholder="e.g. 15445"
                  value={outMeter}
                  onChange={e => setOutMeter(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Check-Out Time *</label>
                <input
                  type="time"
                  className="form-input"
                  value={outTime}
                  onChange={e => setOutTime(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 13 }}
                  required
                />
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Check-Out Location (Address / City)</label>
              <input
                type="text"
                className="form-input"
                value={outLocation}
                onChange={e => setOutLocation(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontSize: 12, fontWeight: 700 }}>Remarks</label>
              <input
                type="text"
                className="form-input"
                placeholder="Evening return notes..."
                value={outNotes}
                onChange={e => setOutNotes(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13 }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', background: '#34393B', fontWeight: 700, padding: '11px' }}
            >
              {loading ? 'Submitting...' : 'Log Manual Check-Out'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

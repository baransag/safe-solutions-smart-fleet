import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';
import HeroSection from '../../components/vehicle/HeroSection';
import LeaveRequestModal from '../../components/attendance/LeaveRequestModal';
import ManualManagementOpsModal from '../../components/common/ManualManagementOpsModal';
import ManualVehicleEntryModal from '../../components/vehicle/ManualVehicleEntryModal';
import {
  Car, ClipboardCheck, Route, Fuel, AlertTriangle, Wrench,
  TrendingUp, Users, Clock, MapPin, CheckCircle2, XCircle,
  Building2, HardHat, ShieldCheck, UserX, CalendarCheck, Search,
  ArrowUpRight, ArrowDownRight, Megaphone, Sparkles, Check, ChevronRight,
  Calendar, Camera, Eye, X, BookOpen, FileText, Zap
} from 'lucide-react';
import './DashboardPage.css';
import { getEmployeeAvatar, getAvatarByName } from '../../utils/avatarHelper';

export default function DashboardPage() {
  const { user, isEmployee, isManager, isController, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [myAttendance, setMyAttendance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nowTime, setNowTime] = useState(Date.now());

  useEffect(() => {
    fetchDashboard();

    // Auto-refresh interval for data synchronization (every 8s)
    const interval = setInterval(fetchDashboard, 8000);

    // Live clock ticker for elapsed work timer (every 1s)
    const clockInterval = setInterval(() => setNowTime(Date.now()), 1000);

    // Global custom event listener for immediate sync after user actions
    const handleSync = () => fetchDashboard();
    window.addEventListener('app:data-sync', handleSync);

    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
      window.removeEventListener('app:data-sync', handleSync);
    };
  }, [isController, isManager]);

  async function fetchDashboard() {
    try {
      let endpoint = '/dashboard/employee';
      if (isController || isAdmin || isManager) endpoint = '/dashboard/controller';

      const [result, attRes] = await Promise.all([
        api.get(endpoint),
        api.get('/attendance/today').catch(() => null)
      ]);
      setData(result);
      if (attRes?.attendance) {
        setMyAttendance(attRes.attendance);
      } else if (result?.todayAttendance) {
        setMyAttendance(result.todayAttendance);
      } else {
        setMyAttendance(null);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <div className="page-loader"><div className="loader loader-lg" /></div>
      </div>
    );
  }

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'short', day: 'numeric', year: 'numeric'
  });

  return (
    <div className="page dashboard-page">
      {/* ─── COMMAND CENTER TOP GREETING HEADER ─── */}
      <div
        className="glass-card animate-fade-in"
        style={{
          padding: '24px 28px',
          marginBottom: 24,
          borderRadius: 22,
          background: 'rgba(255, 255, 255, 0.78)',
          border: '1px solid rgba(255, 255, 255, 0.94)',
          boxShadow: '0 10px 28px rgba(109, 92, 231, 0.08)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <img
              src="/assets/images/logo.jpeg"
              alt="Safe Solutions Logo"
              style={{ width: 54, height: 54, borderRadius: 14, objectFit: 'contain', background: '#FFFFFF', padding: 4, border: '1px solid rgba(109, 92, 231, 0.14)', boxShadow: '0 4px 12px rgba(109, 92, 231, 0.10)' }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', margin: 0, color: '#1E1B2E' }}>
                  Welcome back, {user?.name || 'Commander'}
                </h1>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 11px', borderRadius: 9999, background: '#E3F6EE', border: '1px solid rgba(13, 138, 107, 0.20)', color: '#0D8A6B', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} /> Live System Active
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#756F8A', fontWeight: 500 }}>
                SAFE SOLUTIONS FleetOps • Real-Time Database Synchronized Operations
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ textAlign: 'right', padding: '8px 16px', borderRadius: 14, background: '#EDE9FE', border: '1px solid rgba(109, 92, 231, 0.14)' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1E1B2E' }}>28°C Clear Skies</div>
              <div style={{ fontSize: 11, color: '#6D5CE7', fontWeight: 600 }}>{todayStr} • Faisalabad, Pakistan</div>
            </div>
          </div>
        </div>
      </div>

      {/* Render Main Dashboard Content */}
      {isEmployee ? (
        <EmployeeDashboard data={data} navigate={navigate} />
      ) : (
        <EnterpriseDashboard data={data} navigate={navigate} user={user} />
      )}

      {/* ─── HERO ANNOUNCEMENTS CMS ─── */}
      <div style={{ marginTop: 32 }}>
        <HeroSection />
      </div>
    </div>
  );
}

function EmployeeDashboard({ data, navigate }) {
  const assignment = data?.assignment;
  const todayCheckin = data?.todayCheckin;
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);

  const hasCheckedIn = !!todayCheckin;
  const hasCheckedOut = !!todayCheckin?.checkout_time;

  return (
    <>
      {/* Evening Check-Out Prompt (If Checked In in the morning and awaiting evening checkout) */}
      {hasCheckedIn && !hasCheckedOut && (
        <div
          className="card-elevated animate-fade-in-up"
          style={{
            background: 'linear-gradient(135deg, rgba(109, 92, 231, 0.06) 0%, rgba(163, 133, 96, 0.14) 100%)',
            border: '2px solid #0D8A6B',
            borderRadius: 16,
            padding: '16px 20px',
            marginBottom: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge badge-green" style={{ fontSize: 11, fontWeight: 700 }}>🚗 Morning Check-In Active</span>
              <span style={{ fontSize: 12, color: '#64748b' }}>Opening: {parseFloat(todayCheckin.meter_reading || 0).toLocaleString()} KM</span>
            </div>
            <h4 style={{ margin: '4px 0 2px', fontSize: 15, fontWeight: 800, color: '#0D8A6B' }}>
              Shift Finished? Complete Evening Vehicle Check-Out
            </h4>
            <p style={{ margin: 0, fontSize: 12, color: '#64748B' }}>
              Record your closing meter reading and calculate today's total distance travelled.
            </p>
          </div>

          <button
            onClick={() => navigate('/check-out')}
            className="btn btn-primary"
            style={{
              background: '#0D8A6B',
              padding: '10px 20px',
              fontWeight: 800,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 4px 14px rgba(109, 92, 231,0.25)'
            }}
          >
            <Route size={16} /> Proceed to Vehicle Check-Out ➔
          </button>
        </div>
      )}

      {/* My Vehicle */}
      {assignment ? (
        <div className="dashboard-section animate-fade-in-up delay-1">
          <h3 className="section-title">My Vehicle</h3>
          <div className="my-vehicle-card card-elevated">
            <div className="vehicle-card-content">
              <div className="vehicle-card-icon">
                <Car size={28} />
              </div>
              <div className="vehicle-card-info">
                <h4>{assignment.vehicle_name}</h4>
                <p className="vehicle-plate">{assignment.number_plate}</p>
                <p className="vehicle-meter">Current Meter: {parseFloat(assignment.current_meter || 0).toLocaleString()} km</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="dashboard-section animate-fade-in-up delay-1">
          <div className="card-elevated" style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
            <Car size={40} style={{ color: 'var(--text-tertiary)', marginBottom: 'var(--space-3)' }} />
            <h4 style={{ color: 'var(--text-secondary)' }}>No Vehicle Assigned</h4>
            <p style={{ color: 'var(--text-tertiary)', fontSize: 'var(--text-sm)' }}>Contact your manager for vehicle assignment</p>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="dashboard-section animate-fade-in-up delay-2">
        <h3 className="section-title">Quick Actions</h3>
        <div className="quick-actions-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
          <button className="quick-action-card" onClick={() => navigate('/attendance')}>
            <div className="qa-icon blue"><CalendarCheck size={22} /></div>
            <span>Attendance</span>
          </button>

          {/* If already checked in today, direct focus to Check-out */}
          {hasCheckedIn && !hasCheckedOut ? (
            <button className="quick-action-card" onClick={() => navigate('/check-out')} style={{ border: '2px solid #0D8A6B', background: 'rgba(109, 92, 231,0.03)' }}>
              <div className="qa-icon teal"><Route size={22} /></div>
              <span style={{ fontWeight: 800, color: '#0D8A6B' }}>Vehicle Check Out (Evening)</span>
            </button>
          ) : (
            <button className="quick-action-card" onClick={() => navigate('/check-in')}>
              <div className="qa-icon orange"><ClipboardCheck size={22} /></div>
              <span>Vehicle Check In</span>
            </button>
          )}

          <button className="quick-action-card" onClick={() => navigate('/fuel')}>
            <div className="qa-icon green"><Fuel size={22} /></div>
            <span>Submit Fuel</span>
          </button>

          <button className="quick-action-card" onClick={() => setLeaveModalOpen(true)}>
            <div className="qa-icon red" style={{ background: 'rgba(109, 92, 231, 0.1)', color: '#1E1B2E' }}><Calendar size={22} /></div>
            <span>Request Leave</span>
          </button>

          <button className="quick-action-card" onClick={() => window.dispatchEvent(new CustomEvent('app:open-guide'))}>
            <div className="qa-icon purple" style={{ background: '#F1EEF8', color: '#D8CDC1' }}><BookOpen size={22} /></div>
            <span>App Guide / E-Book</span>
          </button>
        </div>
      </div>

      {/* Interactive Leave Request Modal */}
      <LeaveRequestModal
        isOpen={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
      />

      {/* Today's Status */}
      {todayCheckin && (
        <div className="dashboard-section animate-fade-in-up delay-3">
          <h3 className="section-title">Today's Status</h3>
          <div className="card-elevated">
            <div className="today-status-grid">
              <div className="today-status-item">
                <CheckCircle2 size={18} style={{ color: 'var(--color-success)' }} />
                <div>
                  <p className="status-label">Checked In</p>
                  <p className="status-value">{new Date(todayCheckin.checkin_time).toLocaleTimeString()}</p>
                </div>
              </div>
              <div className="today-status-item">
                <MapPin size={18} style={{ color: 'var(--color-deep-teal)' }} />
                <div>
                  <p className="status-label">Opening KM</p>
                  <p className="status-value">{parseFloat(todayCheckin.meter_reading).toLocaleString()}</p>
                </div>
              </div>
              {todayCheckin.checkout_time && (
                <>
                  <div className="today-status-item">
                    <XCircle size={18} style={{ color: 'var(--color-primary-orange)' }} />
                    <div>
                      <p className="status-label">Checked Out</p>
                      <p className="status-value">{new Date(todayCheckin.checkout_time).toLocaleTimeString()}</p>
                    </div>
                  </div>
                  <div className="today-status-item">
                    <TrendingUp size={18} style={{ color: 'var(--color-success)' }} />
                    <div>
                      <p className="status-label">Distance</p>
                      <p className="status-value">{todayCheckin.distance_km} km</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function EnterpriseDashboard({ data, navigate, user }) {
  if (!data) return null;

  const [historySearch, setHistorySearch] = useState('');
  const [photoModal, setPhotoModal] = useState(null);
  const [manualOpsOpen, setManualOpsOpen] = useState(false);
  const [missingCheckoutTarget, setMissingCheckoutTarget] = useState(null);
  const canManageManual = ['boss', 'manager', 'controller'].includes((user?.role || '').toLowerCase());

  const empAtt = data.employeeAttendance || {};
  const vehicles = data.vehicles || {};
  const vehiclesList = data.vehiclesList || [];
  const checkinHistory = data.vehicleCheckinHistory || [];

  const filteredHistory = checkinHistory.filter(h => {
    if (!historySearch) return true;
    const term = historySearch.toLowerCase();
    return (
      (h.employee_name && h.employee_name.toLowerCase().includes(term)) ||
      (h.vehicle_name && h.vehicle_name.toLowerCase().includes(term)) ||
      (h.number_plate && h.number_plate.toLowerCase().includes(term)) ||
      (h.emp_code && h.emp_code.toLowerCase().includes(term))
    );
  });

  return (
    <div className="enterprise-dashboard animate-fade-in-up delay-1">
      {/* REAL DATABASE DASHBOARD KPI GRID */}
      <h3 className="section-title" style={{ marginBottom: 16 }}>Live Operational KPIs (Database Verified)</h3>

      <div className="top-stats-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        
        <div className="stat-card glass-card" onClick={() => navigate('/attendance')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Today's Attendance</div>
              <div className="stat-card-sub">Total Checked-In</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#0D8A6B', background: '#EBF3F0' }}>
              <Users size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.total_attendance || 0}</div>
            <div className="stat-card-trend pos">Live DB</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/attendance')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Office Present</div>
              <div className="stat-card-sub">Faisalabad HQ & Branches</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#0D8A6B', background: 'rgba(2, 28, 79, 0.1)' }}>
              <Building2 size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.office_present || 0}</div>
            <div className="stat-card-trend pos">QR Verified</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/attendance')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Site Present</div>
              <div className="stat-card-sub">Project Sites</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#1E1B2E', background: 'rgba(197, 3, 55, 0.1)' }}>
              <HardHat size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.site_present || 0}</div>
            <div className="stat-card-trend pos">GPS Verified</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/approvals')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Pending Approval</div>
              <div className="stat-card-sub">Manager Action Required</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#D97706', background: 'rgba(217, 119, 6, 0.1)' }}>
              <Clock size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.pending_approval || 0}</div>
            <div className="stat-card-trend neg">Needs Review</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/attendance')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Approved</div>
              <div className="stat-card-sub">Manager Confirmed</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#10B981', background: 'rgba(16, 185, 129, 0.1)' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.approved_count || 0}</div>
            <div className="stat-card-trend pos">Confirmed</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/attendance')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Rejected</div>
              <div className="stat-card-sub">Declined Records</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#EF4444', background: 'rgba(239, 68, 68, 0.1)' }}>
              <XCircle size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{empAtt.rejected_count || 0}</div>
            <div className="stat-card-trend neg">Declined</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/employees')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Active Employees</div>
              <div className="stat-card-sub">Master Directory</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#4F46E5', background: 'rgba(79, 70, 229, 0.1)' }}>
              <Users size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{data.activeEmployees ?? 0}</div>
            <div className="stat-card-trend pos">Active</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/vehicles')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Active Vehicles</div>
              <div className="stat-card-sub">Fleet Registered</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#0D8A6B', background: '#EBF3F0' }}>
              <Car size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{vehicles.active_vehicles ?? vehiclesList.length ?? 0}</div>
            <div className="stat-card-trend pos">Operational</div>
          </div>
        </div>

        <div className="stat-card glass-card" onClick={() => navigate('/fuel')} style={{ cursor: 'pointer' }}>
          <div className="stat-card-header">
            <div>
              <div className="stat-card-label">Fuel Requests</div>
              <div className="stat-card-sub">Pending Approvals</div>
            </div>
            <div className="stat-card-icon" style={{ color: '#1E1B2E', background: '#FCE7F3' }}>
              <Fuel size={18} />
            </div>
          </div>
          <div className="stat-card-value-row">
            <div className="stat-card-value">{data.pendingFuel || 0}</div>
            <div className="stat-card-trend neg">Pending</div>
          </div>
        </div>

      </div>

      {/* Real Fleet Vehicles Grid */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 className="section-title" style={{ margin: 0 }}>Active Fleet Vehicles (Live DB)</h3>
            <p className="stat-card-sub" style={{ marginTop: 4 }}>Assigned employees and real-time meter readings</p>
          </div>
          <button className="btn btn-sm btn-primary" onClick={() => navigate('/vehicles')} style={{ background: '#0D8A6B' }}>
            View Full Registry
          </button>
        </div>

        <div className="grid grid-3">
          {vehiclesList.map(v => (
            <div key={v.id} className="fleet-card glass-card">
              <div className="fleet-card-top">
                <div className={`status-badge badge-${v.status === 'active' ? 'green' : 'gold'}`}>{v.status.toUpperCase()}</div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>{v.type.toUpperCase()}</span>
              </div>
              <div className="fleet-card-info" style={{ marginTop: 12 }}>
                <div style={{ fontWeight: 800, color: '#0D8A6B', fontSize: 14 }}>{v.vehicle_id} • {v.name}</div>
                <div style={{ fontSize: 12, color: '#1E1B2E', fontWeight: 700 }}>{v.number_plate}</div>
              </div>
              <div className="fleet-card-driver" style={{ marginTop: 12 }}>
                <img src={getAvatarByName(v.assigned_employee_name || 'Driver')} alt="Driver" className="driver-avatar" />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{v.assigned_employee_name || 'Unassigned'}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>Code: {v.emp_id || 'N/A'}</span>
                </div>
              </div>
              <div className="fleet-card-bottom" style={{ marginTop: 12 }}>
                <span style={{ fontSize: 11, color: '#475569', fontWeight: 600 }}>Meter: {parseFloat(v.current_meter || 0).toLocaleString()} km</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── VEHICLE CHECK-IN & CHECK-OUT HISTORY TABLE ─── */}
      <div className="card-glass animate-fade-in-up" style={{ padding: 24, marginBottom: 32, borderRadius: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h3 className="section-title" style={{ margin: 0 }}>Vehicle Check-In & Check-Out History</h3>
              <span className="status-badge badge-blue" style={{ fontSize: 11 }}>
                {filteredHistory.length} Logged Session{filteredHistory.length !== 1 ? 's' : ''}
              </span>
            </div>
            <p className="stat-card-sub" style={{ marginTop: 4 }}>
              Driver odometer readings, opening & closing KM, GPS logs and photographic audit trail
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', minWidth: 240 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search driver, vehicle or plate..."
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                style={{
                  padding: '8px 14px 8px 36px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  background: '#fff',
                  color: '#0D8A6B',
                  width: '100%',
                  fontWeight: 600
                }}
              />
            </div>
            <button
              className="btn btn-sm"
              onClick={() => setManualOpsOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(109, 92, 231, 0.1)',
                border: '1px solid #1E1B2E',
                color: '#1E1B2E',
                fontWeight: 700
              }}
              title="Manual override for Attendance, Vehicle Check-In & Check-Out"
            >
              <Zap size={14} /> ⚡ Manual Entry Override
            </button>
            <button className="btn btn-sm btn-secondary" onClick={() => navigate('/check-in')} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ClipboardCheck size={14} /> New Check-In
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => navigate('/check-out')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0D8A6B' }}>
              <Route size={14} /> New Check-Out
            </button>
          </div>
        </div>

        <div className="table-container hide-on-mobile" style={{ margin: 0, borderRadius: 12, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
          <table className="table" style={{ margin: 0 }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                <th>Date & Check-In</th>
                <th>Check-Out</th>
                <th>Vehicle</th>
                <th>Driver / Employee</th>
                <th>Subah Start (Opening KM)</th>
                <th>Sham Close (Closing KM)</th>
                <th>Total Travelled</th>
                <th>Checkout Location</th>
                <th>Status</th>
                <th>Photos</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>
                    No vehicle check-in / check-out history records found.
                  </td>
                </tr>
              ) : (
                filteredHistory.map(row => (
                  <tr key={row.checkin_id || row.vehicle_id}>
                    <td>
                      {row.checkin_time ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: '#0D8A6B' }}>
                            <Calendar size={13} color="#64748b" />
                            {new Date(row.checkin_time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#059669', fontWeight: 600, marginTop: 2 }}>
                            <Clock size={12} color="#059669" />
                            {new Date(row.checkin_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </div>
                        </>
                      ) : (
                        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Awaiting Check-In</span>
                      )}
                    </td>
                    <td>
                      {row.checkout_time ? (
                        <div>
                          <div style={{ fontSize: 12, color: '#1E1B2E', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Clock size={12} color="#1E1B2E" />
                            {new Date(row.checkout_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>
                            {new Date(row.checkout_time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                          </div>
                        </div>
                      ) : row.checkin_time ? (
                        <span style={{ fontSize: 11, color: '#D97706', fontWeight: 700, background: '#fef3c7', padding: '3px 8px', borderRadius: 6, display: 'inline-block' }}>
                          In Transit
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 800, color: '#0D8A6B', fontSize: 13 }}>{row.vehicle_name}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <span style={{ fontSize: 11, fontWeight: 800, background: '#fff1f2', color: '#1E1B2E', padding: '1px 6px', borderRadius: 4, border: '1px solid rgba(109, 92, 231, 0.2)' }}>
                          {row.number_plate}
                        </span>
                        {row.vehicle_code && <span style={{ fontSize: 10, color: '#64748b' }}>#{row.vehicle_code}</span>}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <img src={getAvatarByName(row.employee_name || 'Driver')} alt="Driver" style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover' }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>{row.employee_name || 'Driver'}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{row.emp_code ? `ID: ${row.emp_code}` : (row.designation || 'Staff')}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0D8A6B', fontSize: 13 }}>
                        {parseFloat(row.opening_km || 0).toLocaleString()} km
                      </div>
                    </td>
                    <td>
                      {row.closing_km ? (
                        <div style={{ fontWeight: 700, color: '#0D8A6B', fontSize: 13 }}>
                          {parseFloat(row.closing_km).toLocaleString()} km
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 12 }}>Pending Return</span>
                      )}
                    </td>
                    <td>
                      {row.distance_km ? (
                        <span style={{ fontSize: 12, fontWeight: 800, color: '#059669', background: '#dcfce7', padding: '2px 8px', borderRadius: 6 }}>
                          +{row.distance_km} km
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 12 }}>—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#334155', flexWrap: 'wrap' }}>
                        <MapPin size={13} color="#6D5CE7" />
                        <span style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.checkout_location || row.checkin_location}>
                          {row.checkout_location || row.checkin_location || 'GPS Unavailable'}
                        </span>
                        {(row.checkin_notes?.includes('[Manual Entry]') || row.checkin_location === 'GPS Unavailable (Manual Entry)') && (
                          <span className="badge badge-red" style={{ fontSize: 9.5, padding: '1px 6px' }}>Manual Entry</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <span className={`badge badge-${row.checkin_status === 'completed' ? 'green' : !row.checkout_time && row.checkin_time ? 'red' : 'blue'}`} style={{ fontSize: 11 }}>
                          {row.checkin_status === 'completed' ? '✅ Completed' : !row.checkout_time && row.checkin_time ? '⚠️ Checkout Missing' : '⏳ Awaiting Check-In'}
                        </span>
                        {canManageManual && !row.checkout_time && row.checkin_id && (
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            style={{ padding: '3px 8px', fontSize: 10.5, minHeight: 26 }}
                            onClick={() => setMissingCheckoutTarget(row.checkin_id)}
                          >
                            + Add Missing Checkout
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      {row.checkin_meter_photo || row.checkout_meter_photo ? (
                        <button
                          type="button"
                          className="btn btn-xs btn-outline"
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            padding: '4px 9px', fontSize: 11, borderRadius: 6,
                            color: '#0D8A6B', border: '1px solid #cbd5e1', background: '#fff',
                            cursor: 'pointer', fontWeight: 600
                          }}
                          onClick={() => setPhotoModal({
                            url: row.checkout_meter_photo || row.checkin_meter_photo,
                            title: `Meter Inspection • ${row.vehicle_name} (${(row.closing_km || row.opening_km || 0).toLocaleString()} KM)`
                          })}
                        >
                          <Camera size={13} color="#0D8A6B" /> Meter Photo
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Vehicle Missing Checkout Modal */}
      <ManualVehicleEntryModal
        isOpen={Boolean(missingCheckoutTarget)}
        initialMode="missing_checkout"
        initialCheckinId={missingCheckoutTarget}
        onClose={() => setMissingCheckoutTarget(null)}
      />

      {/* Inspection Photo Modal */}
      {photoModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 20
          }}
          onClick={() => setPhotoModal(null)}
        >
          <div
            style={{
              background: '#fff', borderRadius: 16, maxWidth: 600, width: '100%',
              overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.3)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '14px 20px', background: '#0D8A6B', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#fff' }}>{photoModal.title}</h4>
              <button onClick={() => setPhotoModal(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: 16, textAlign: 'center', background: '#0b1120' }}>
              <img
                src={photoModal.url}
                alt="Full View"
                style={{ maxHeight: 450, maxWidth: '100%', objectFit: 'contain', borderRadius: 8 }}
                onError={(e) => {
                  e.target.style.display = 'none';
                  const fb = document.getElementById('modal-photo-fallback');
                  if (fb) fb.style.display = 'block';
                }}
              />
              <div id="modal-photo-fallback" style={{ display: 'none', color: '#94a3b8', padding: '32px 16px', fontSize: 13 }}>
                <Camera size={40} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.6 }} />
                <span>Meter reading captured & verified in database</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Emergency Operations Modal for Manager and Controller */}
      <ManualManagementOpsModal
        isOpen={manualOpsOpen}
        onClose={() => setManualOpsOpen(false)}
      />
    </div>
  );
}

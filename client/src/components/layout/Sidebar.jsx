import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  LayoutDashboard, Car, Users, ClipboardCheck, Fuel, QrCode,
  BarChart3, AlertTriangle, Bell, Settings, LogOut, Wrench,
  Route, CalendarCheck, FileText, Shield, ShieldCheck, Megaphone, X,
  Navigation, MapPin, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';

import { getEmployeeAvatar } from '../../utils/avatarHelper';

export default function Sidebar({ isOpen, collapsed, onToggleCollapse, onClose }) {
  const { user, logout, isAdmin, isController, isManager, isSuperAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { section: 'Overview' },
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/live-tracking', icon: Navigation, label: 'Live GPS Tracking', adminOnly: true, badge: 'LIVE' },
    { to: '/hero-management', icon: Megaphone, label: 'Hero Banners', controllerOnly: true },

    { section: 'Fleet Management', adminOnly: false },
    { to: '/employees', icon: Users, label: 'Employee Registry', adminOnly: true },
    { to: '/vehicles', icon: Car, label: 'Vehicles', adminOnly: true },
    { to: '/assignments', icon: Users, label: 'Assignments', adminOnly: true },
    { to: '/qr-codes', icon: QrCode, label: 'QR Codes', adminOnly: true },

    { section: 'Daily Operations' },
    { to: '/check-in', icon: ClipboardCheck, label: 'Vehicle Check-in' },
    { to: '/check-out', icon: Route, label: 'Vehicle Check-out' },
    { to: '/fuel', icon: Fuel, label: 'Fuel Management' },
    { to: '/visit-reports', icon: FileText, label: 'Daily Visit Reports', badge: 'NEW' },

    { section: 'Attendance & Approvals' },
    { to: '/attendance', icon: CalendarCheck, label: 'Attendance' },
    { to: '/employee-qr-codes', icon: QrCode, label: 'QR Code Management', adminOnly: true },
    { to: '/approvals', icon: ShieldCheck, label: 'Approval Center', badge: 'PENDING' },

    { section: 'Reports & Settings', adminOnly: true },
    { to: '/activity-reports', icon: MapPin, label: 'GPS Activity Reports', adminOnly: true },
    { to: '/analytics', icon: BarChart3, label: 'Analytics', adminOnly: true },
    { to: '/alerts', icon: AlertTriangle, label: 'Alerts', adminOnly: true },
    { to: '/services', icon: Wrench, label: 'Vehicle Services', adminOnly: true },
    { to: '/vehicle-reports', icon: Route, label: 'Vehicle Trip Reports', adminOnly: true },
    { to: '/reports', icon: FileText, label: 'Reports', adminOnly: true },
    { to: '/monthly-reports', icon: CalendarCheck, label: 'Monthly Reports', adminOnly: true },
    { to: '/system-logs', icon: Shield, label: 'System Audit Logs', controllerOnly: true },
    { to: '/settings', icon: Settings, label: 'System Settings', superAdminOnly: true },
  ];

  return (
    <>
      {isOpen && <div className="sidebar-overlay" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header" style={{ justifyContent: 'space-between' }}>
          <NavLink to="/" className="sidebar-logo" onClick={() => onClose?.()}>
            <img
              src="/assets/images/logo.jpeg"
              alt="SAFE SOLUTIONS Logo"
              style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'contain', background: '#FFFFFF', padding: 2, boxShadow: '0 4px 14px rgba(0,0,0,0.2)', flexShrink: 0 }}
            />
            {!collapsed && (
              <div>
                <div style={{ lineHeight: 1.1, fontWeight: 900, letterSpacing: '0.03em', fontSize: 13, color: '#1E1B2E' }}>SAFE SOLUTIONS FleetOps</div>
                <div style={{ fontSize: 8.5, color: '#6D5CE7', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>Enterprise Operations</div>
              </div>
            )}
          </NavLink>

          <button
            className="hide-on-mobile"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            style={{
              background: '#EDE9FE',
              border: '1px solid rgba(109, 92, 231, 0.16)',
              color: '#6D5CE7',
              width: 30,
              height: 30,
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>

          <button
            className="show-on-mobile"
            onClick={onClose}
            aria-label="Close Sidebar"
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              color: '#FFFFFF',
              width: 36,
              height: 36,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item, i) => {
            if (item.section) {
              return (
                <div key={`section-${i}`} className="sidebar-section-label">
                  {item.section}
                </div>
              );
            }

            if (item.adminOnly && !isAdmin) return null;
            if (item.superAdminOnly && !isSuperAdmin) return null;
            if (item.controllerOnly && !isController && !isManager) return null;

            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => onClose?.()}
              >
                <Icon className="link-icon" size={18} />
                {!collapsed && <span>{item.label}</span>}
                {!collapsed && item.badge && <span className="link-badge">{item.badge}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div
            className="sidebar-user"
            onClick={() => { navigate('/profile'); onClose?.(); }}
            title="View & update my profile photo"
          >
            <div className="sidebar-user-avatar" style={{ borderRadius: 12 }}>
              <img
                src={getEmployeeAvatar(user?.employee_id, user?.avatar_url)}
                alt={user?.name || 'User'}
                style={{ borderRadius: 10, width: '100%', height: '100%', objectFit: 'cover' }}
                onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
              />
            </div>
            {!collapsed && (
              <>
                <div className="sidebar-user-info">
                  <span className="sidebar-user-name" style={{ color: '#000000', fontWeight: 800 }}>{user?.name || 'User'}</span>
                  <span className="sidebar-user-role" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#047857' }}></div>
                    {user?.employee_id || 'Profile'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); logout(); }}
                  title="Sign Out"
                  aria-label="Sign Out"
                  style={{
                    marginLeft: 'auto',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 6,
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <LogOut size={16} color="#18181F" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

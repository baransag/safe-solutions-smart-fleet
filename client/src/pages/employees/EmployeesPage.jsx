import { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  Users, UserPlus, Search, Filter, Mail, Phone, Shield,
  Building, CheckCircle, XCircle, Edit3, Trash2, Key, RefreshCw
} from 'lucide-react';

import { getEmployeeAvatar } from '../../utils/avatarHelper';

export default function EmployeesPage() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [resetEmp, setResetEmp] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [formData, setFormData] = useState({
    employee_id: '',
    name: '',
    email: '',
    phone: '',
    designation: '',
    department: 'Operations',
    role: 'employee',
    is_active: true,
    password: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    fetchEmployees();
  }, [roleFilter]);

  async function fetchEmployees() {
    setLoading(true);
    try {
      let url = '/employees?1=1';
      if (roleFilter) url += `&role=${roleFilter}`;
      const res = await api.get(url);
      setEmployees(res.employees || []);
    } catch (err) {
      console.error('Failed to fetch employees:', err);
    } finally {
      setLoading(false);
    }
  }

  function handleOpenCreate() {
    setEditingEmp(null);
    setFormData({
      employee_id: `EMP0${employees.length + 1}`,
      name: '',
      email: '',
      phone: '',
      designation: '',
      department: 'Operations',
      role: 'employee',
      is_active: true,
      password: 'Safe@2024'
    });
    setShowModal(true);
  }

  function handleOpenEdit(emp) {
    setEditingEmp(emp);
    setFormData({
      employee_id: emp.employee_id,
      name: emp.name,
      email: emp.email,
      phone: emp.phone || '',
      designation: emp.designation || '',
      department: emp.department || 'Operations',
      role: emp.role || 'employee',
      is_active: emp.is_active !== false,
      password: ''
    });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      if (editingEmp) {
        await api.put(`/employees/${editingEmp.id}`, {
          name: formData.name,
          phone: formData.phone,
          designation: formData.designation,
          department: formData.department,
          role: formData.role,
          is_active: formData.is_active
        });
        setMessage({ type: 'success', text: 'Employee updated successfully' });
      } else {
        await api.post('/employees', formData);
        setMessage({ type: 'success', text: 'Employee created successfully' });
      }
      setShowModal(false);
      fetchEmployees();
    } catch (err) {
      setMessage({ type: 'error', text: err.error || 'Operation failed' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!resetEmp || newPassword.trim().length < 6) {
      setMessage({ type: 'error', text: 'New password must be at least 6 characters' });
      return;
    }
    setResetting(true);
    setMessage(null);
    try {
      const res = await api.put(`/employees/${resetEmp.id}/reset-password`, { new_password: newPassword.trim() });
      setMessage({ type: 'success', text: res.message || `Password updated & account activated for ${resetEmp.name}` });
      setResetEmp(null);
      setNewPassword('');
      fetchEmployees();
    } catch (err) {
      setMessage({ type: 'error', text: err.error || err.message || 'Failed to reset password' });
    } finally {
      setResetting(false);
    }
  }

  async function handleDeactivate(empId) {
    if (!window.confirm('Are you sure you want to deactivate this employee?')) return;
    try {
      await api.delete(`/employees/${empId}`);
      setMessage({ type: 'success', text: 'Employee deactivated successfully' });
      fetchEmployees();
    } catch (err) {
      setMessage({ type: 'error', text: err.error || 'Failed to deactivate employee' });
    }
  }

  const filteredEmployees = employees.filter(emp =>
    emp.name?.toLowerCase().includes(search.toLowerCase()) ||
    emp.email?.toLowerCase().includes(search.toLowerCase()) ||
    emp.employee_id?.toLowerCase().includes(search.toLowerCase()) ||
    emp.department?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page animate-fade-in">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.75rem', fontWeight: 800 }}>
            <Users size={28} className="text-primary" />
            Employee Management
          </h1>
          <p className="text-secondary" style={{ marginTop: 4 }}>
            Manage company workforce, access roles, designations, and account statuses
          </p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenCreate} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <UserPlus size={18} /> Add Employee
        </button>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: 20 }}>
          {message.text}
        </div>
      )}

      {/* Filters bar */}
      <div className="card-elevated" style={{ padding: 16, marginBottom: 24, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-secondary)', padding: '8px 12px', borderRadius: 8 }}>
          <Search size={18} className="text-tertiary" />
          <input
            type="text"
            placeholder="Search by name, ID, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '0.9rem' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Filter size={18} className="text-tertiary" />
          <select
            className="input-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{ minWidth: 150 }}
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="boss">Boss</option>
            <option value="controller">Controller</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </select>
        </div>

        <button className="btn btn-ghost" onClick={fetchEmployees} title="Refresh">
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Employee Table */}
      {loading ? (
        <div className="page-loader"><div className="loader loader-lg" /></div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="card-elevated hide-on-mobile" style={{ overflow: 'hidden', padding: 0 }}>
            <div style={{ overflowX: 'auto' }}>
              <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '12px 16px' }}>Employee</th>
                    <th style={{ padding: '12px 16px' }}>Contact</th>
                    <th style={{ padding: '12px 16px' }}>Role</th>
                    <th style={{ padding: '12px 16px' }}>Department</th>
                    <th style={{ padding: '12px 16px' }}>Designation</th>
                    <th style={{ padding: '12px 16px' }}>Status</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <img
                            src={getEmployeeAvatar(emp.employee_id)}
                            alt={emp.name}
                            style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--border-color)', flexShrink: 0 }}
                            onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
                          />
                          <div>
                            <div style={{ fontWeight: 600 }}>{emp.name}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{emp.employee_id}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Mail size={14} className="text-tertiary" /> {emp.email}</div>
                        {emp.phone && <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, color: 'var(--text-tertiary)' }}><Phone size={14} /> {emp.phone}</div>}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={`badge badge-${
                          emp.role === 'admin' ? 'purple' :
                          emp.role === 'boss' ? 'red' :
                          emp.role === 'controller' ? 'orange' :
                          emp.role === 'manager' ? 'blue' : 'green'
                        }`} style={{ textTransform: 'capitalize' }}>
                          {emp.role}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '0.85rem' }}>{emp.department || 'Operations'}</td>
                      <td style={{ padding: '14px 16px', fontSize: '0.85rem' }}>{emp.designation || 'Staff'}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={`badge badge-${emp.is_active ? 'green' : 'gray'}`}>
                          {emp.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                          <button className="btn-icon" onClick={() => { setResetEmp(emp); setNewPassword(''); }} title="Reset Password / Activate Account">
                            <Key size={16} />
                          </button>
                          <button className="btn-icon" onClick={() => handleOpenEdit(emp)} title="Edit Employee">
                            <Edit3 size={16} />
                          </button>
                          {emp.is_active && (
                            <button className="btn-icon text-danger" onClick={() => handleDeactivate(emp.id)} title="Deactivate Employee">
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards View */}
          <div className="show-on-mobile">
            <div className="mobile-card-list">
              {filteredEmployees.map((emp) => (
                <div key={`memp_${emp.id}`} className="mobile-record-card" style={{ borderLeft: `4px solid ${emp.is_active ? '#0D8A6B' : '#A89F9E'}` }}>
                  <div className="mobile-card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img
                        src={getEmployeeAvatar(emp.employee_id)}
                        alt={emp.name}
                        style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', border: '2px solid #0D8A6B', flexShrink: 0 }}
                        onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
                      />
                      <div>
                        <div className="mobile-card-title">{emp.name}</div>
                        <div className="mobile-card-subtitle">{emp.employee_id} • {emp.designation || 'Staff'}</div>
                      </div>
                    </div>
                    <span className={`badge badge-${
                      emp.role === 'admin' ? 'purple' :
                      emp.role === 'boss' ? 'red' :
                      emp.role === 'controller' ? 'orange' :
                      emp.role === 'manager' ? 'blue' : 'green'
                    }`} style={{ textTransform: 'capitalize', fontSize: 10 }}>
                      {emp.role}
                    </span>
                  </div>

                  <div className="mobile-card-grid">
                    <div className="mobile-card-cell">
                      <span className="mobile-card-label">Department</span>
                      <span className="mobile-card-value">{emp.department || 'Operations'}</span>
                    </div>
                    <div className="mobile-card-cell">
                      <span className="mobile-card-label">Status</span>
                      <span className="mobile-card-value" style={{ color: emp.is_active ? '#0D8A6B' : '#A89F9E' }}>
                        {emp.is_active ? '● Active' : '○ Inactive'}
                      </span>
                    </div>
                    {emp.phone && (
                      <div className="mobile-card-cell" style={{ gridColumn: 'span 2' }}>
                        <span className="mobile-card-label">Phone</span>
                        <span className="mobile-card-value">📞 {emp.phone}</span>
                      </div>
                    )}
                  </div>

                  <div className="mobile-card-footer">
                    <button className="btn btn-ghost btn-sm" onClick={() => { setResetEmp(emp); setNewPassword(''); }} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Key size={14} /> Reset PW
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOpenEdit(emp)} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Edit3 size={14} /> Edit
                    </button>
                    {emp.is_active && (
                      <button className="btn btn-ghost btn-sm text-danger" onClick={() => handleDeactivate(emp.id)} style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#DC2626' }}>
                        <Trash2 size={14} /> Deactivate
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Employee Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content card-elevated" style={{ maxWidth: 500, width: '100%', padding: 24 }}>
            <h3>{editingEmp ? 'Edit Employee' : 'Add New Employee'}</h3>
            <form onSubmit={handleSubmit} style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="form-label">Employee ID</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.employee_id}
                  onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                  disabled={!!editingEmp}
                  required
                />
              </div>

              <div>
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  className="input-field"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  disabled={!!editingEmp}
                  required
                />
              </div>

              <div>
                <label className="form-label">Phone Number</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="form-label">Role</label>
                  <select
                    className="input-select"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="controller">Controller</option>
                    <option value="boss">Boss</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Department</label>
                  <input
                    type="text"
                    className="input-field"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Designation</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                />
              </div>

              {editingEmp && (
                <div>
                  <label className="form-label">Account Status</label>
                  <select
                    className="input-select"
                    value={formData.is_active ? 'active' : 'inactive'}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.value === 'active' })}
                  >
                    <option value="active">Active (Can Login)</option>
                    <option value="inactive">Inactive (Deactivated)</option>
                  </select>
                </div>
              )}

              {!editingEmp && (
                <div>
                  <label className="form-label">Initial Password</label>
                  <input
                    type="text"
                    className="input-field"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : editingEmp ? 'Update Employee' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Reset Password & Activate Account Modal (Management Only) */}
      {resetEmp && (
        <div className="modal-overlay" onClick={() => !resetting && setResetEmp(null)}>
          <div className="modal-content glass-card" style={{ maxWidth: 420, width: '100%', padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0, color: '#000000' }}>
              <Key size={20} color="#4F46E5" /> Reset Password
            </h3>
            <p style={{ fontSize: 13, color: '#18181F', marginTop: 6, marginBottom: 14 }}>
              Set a new password for <strong>{resetEmp.name}</strong> ({resetEmp.employee_id}) and ensure the account is <strong>Active</strong>.
            </p>
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="form-label">Login Email / Employee ID</label>
                <div style={{ fontSize: 13, fontWeight: 700, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.65)', color: '#000000' }}>
                  {resetEmp.email} ({resetEmp.employee_id})
                </div>
              </div>
              <div>
                <label className="form-label">New Password (min 6 characters)</label>
                <input
                  type="text"
                  className="input-field"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  minLength={6}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setResetEmp(null)} disabled={resetting}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={resetting}>
                  {resetting ? 'Saving...' : 'Save & Activate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

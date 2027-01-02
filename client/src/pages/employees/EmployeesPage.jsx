import { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import {
  Users, UserPlus, Search, Filter, Mail, Phone, Shield,
  Building, CheckCircle, XCircle, Edit3, Trash2, Key, RefreshCw, Camera, X, Upload
} from 'lucide-react';

import { getEmployeeAvatar } from '../../utils/avatarHelper';

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export default function EmployeesPage() {
  const { user, updateUser } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [photoEmp, setPhotoEmp] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const photoInputRef = useRef(null);
  const [formData, setFormData] = useState({
    employee_id: '',
    name: '',
    email: '',
    phone: '',
    designation: '',
    department: 'Operations',
    role: 'employee',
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
          role: formData.role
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

  function handleOpenPhotoModal(emp) {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoEmp(emp);
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoError(null);
  }

  function handleClosePhotoModal() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoEmp(null);
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoError(null);
  }

  function handleSelectEmpPhoto(e) {
    const file = e.target.files?.[0];
    setPhotoError(null);
    if (!file) return;
    if (!ALLOWED_PHOTO_TYPES.includes(file.type.toLowerCase())) {
      setPhotoError('Only JPG, PNG, and WebP images are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Image must be smaller than 5 MB.');
      e.target.value = '';
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handleUploadEmpPhoto() {
    if (!photoEmp || !photoFile) return;
    setPhotoUploading(true);
    setPhotoError(null);
    try {
      const fd = new FormData();
      fd.append('avatar', photoFile);
      const res = await api.post(`/employees/${photoEmp.id}/avatar`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (user?.id === photoEmp.id && res?.avatar_url) {
        updateUser({ avatar_url: res.avatar_url });
      }
      window.dispatchEvent(new Event('app:data-sync'));
      setMessage({ type: 'success', text: `Profile photo updated for ${photoEmp.name}` });
      handleClosePhotoModal();
      fetchEmployees();
    } catch (err) {
      setPhotoError(err.error || err.message || 'Failed to upload profile photo');
    } finally {
      setPhotoUploading(false);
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
                          <div style={{ position: 'relative', flexShrink: 0 }}>
                            <div style={{ width: 46, height: 46, borderRadius: 14, padding: 2, background: 'rgba(255,255,255,0.8)', border: '1.5px solid #FFFFFF', boxShadow: '0 4px 12px rgba(31,41,55,0.12)' }}>
                              <img
                                src={getEmployeeAvatar(emp.employee_id, emp.avatar_url)}
                                alt={emp.name}
                                style={{ width: '100%', height: '100%', borderRadius: 11, objectFit: 'cover' }}
                                onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
                              />
                            </div>
                            <span style={{ position: 'absolute', bottom: -1, right: -1, width: 11, height: 11, borderRadius: '50%', background: emp.is_active ? '#10B981' : '#94A3B8', border: '2px solid #FFFFFF' }} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#000000', fontSize: 14 }}>{emp.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#18181F', fontWeight: 700 }}>{emp.employee_id}</div>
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
                          <button className="btn-icon" onClick={() => handleOpenPhotoModal(emp)} title="Change Profile Photo">
                            <Camera size={16} />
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
                      <div style={{ width: 48, height: 48, borderRadius: 15, padding: 2, background: 'rgba(255,255,255,0.85)', border: '1.5px solid #FFFFFF', boxShadow: '0 4px 12px rgba(31,41,55,0.12)', flexShrink: 0 }}>
                        <img
                          src={getEmployeeAvatar(emp.employee_id, emp.avatar_url)}
                          alt={emp.name}
                          style={{ width: '100%', height: '100%', borderRadius: 12, objectFit: 'cover' }}
                          onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
                        />
                      </div>
                      <div>
                        <div className="mobile-card-title" style={{ color: '#000000', fontWeight: 800 }}>{emp.name}</div>
                        <div className="mobile-card-subtitle" style={{ color: '#18181F', fontWeight: 700 }}>{emp.employee_id} • {emp.designation || 'Staff'}</div>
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
                    <button className="btn btn-ghost btn-sm" onClick={() => handleOpenPhotoModal(emp)} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Camera size={14} /> Photo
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

      {/* Employee Profile Photo Upload Modal (Boss / Manager / Controller / Admin) */}
      {photoEmp && (
        <div className="modal-overlay" onClick={handleClosePhotoModal}>
          <div className="modal-content glass-card" style={{ maxWidth: 420, width: '100%', padding: 28, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 16 }}>
              <h3 className="modal-title" style={{ color: '#000000', fontWeight: 900 }}>Update Profile Photo</h3>
              <button type="button" className="btn-icon" onClick={handleClosePhotoModal} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div style={{ width: 120, height: 120, margin: '0 auto 14px', borderRadius: 28, padding: 5, background: 'rgba(255,255,255,0.8)', border: '2px solid #FFFFFF', boxShadow: '0 12px 28px rgba(31,41,55,0.14)' }}>
              <img
                src={photoPreview || getEmployeeAvatar(photoEmp.employee_id, photoEmp.avatar_url)}
                alt={photoEmp.name}
                style={{ width: '100%', height: '100%', borderRadius: 22, objectFit: 'cover' }}
                onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
              />
            </div>

            <div style={{ fontWeight: 900, fontSize: 17, color: '#000000' }}>{photoEmp.name}</div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#18181F', marginBottom: 16 }}>
              {photoEmp.employee_id} • {photoEmp.designation || 'Staff'}
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSelectEmpPhoto}
              style={{ display: 'none' }}
            />

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => photoInputRef.current?.click()}
              style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
            >
              <Upload size={16} /> {photoFile ? 'Choose Another Photo' : 'Select Photo (JPG / PNG / WebP)'}
            </button>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#2D2D3A', marginBottom: 14 }}>
              Maximum file size: 5 MB • Old photo is kept until save succeeds
            </div>

            {photoError && (
              <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 12, background: 'rgba(252,231,243,0.92)', color: '#9D174D', fontWeight: 700, fontSize: 12.5 }}>
                {photoError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button type="button" className="btn btn-ghost" onClick={handleClosePhotoModal} disabled={photoUploading}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleUploadEmpPhoto}
                disabled={!photoFile || photoUploading}
              >
                <CheckCircle size={16} /> {photoUploading ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

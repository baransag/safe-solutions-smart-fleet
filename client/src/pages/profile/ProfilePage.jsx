import { useState, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';
import { getEmployeeAvatar } from '../../utils/avatarHelper';
import { User, Mail, Phone, Camera, CheckCircle, AlertCircle, X, Upload, ShieldCheck } from 'lucide-react';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function ProfilePage() {
  const { user, updateUser } = useAuth();

  // Profile photo upload states
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoMsg, setPhotoMsg] = useState(null);

  const currentAvatarSrc = previewUrl || getEmployeeAvatar(user?.employee_id, user?.avatar_url);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    setPhotoMsg(null);
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      setPhotoMsg({ type: 'error', text: 'Only JPG, PNG, and WebP images are allowed.' });
      e.target.value = '';
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setPhotoMsg({ type: 'error', text: 'Image must be smaller than 5 MB.' });
      e.target.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleCancelPhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setPhotoMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSavePhoto() {
    if (!selectedFile || !user?.id) return;
    setPhotoUploading(true);
    setPhotoMsg(null);
    try {
      const formData = new FormData();
      formData.append('avatar', selectedFile);
      const res = await api.post(`/employees/${user.id}/avatar`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res?.avatar_url) {
        updateUser({ avatar_url: res.avatar_url });
        window.dispatchEvent(new Event('app:data-sync'));
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(null);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setPhotoMsg({ type: 'success', text: 'Profile photo updated successfully!' });
    } catch (err) {
      setPhotoMsg({ type: 'error', text: err.error || err.message || 'Failed to upload profile photo.' });
    } finally {
      setPhotoUploading(false);
    }
  }

  return (
    <div className="page animate-fade-in" style={{ maxWidth: 540, margin: '0 auto' }}>
      <div className="page-header" style={{ marginBottom: 24, textAlign: 'center', justifyContent: 'center' }}>
        <div>
          <h1 style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: '1.75rem', fontWeight: 900, color: '#000000' }}>
            <User size={28} color="#4F46E5" />
            My Profile
          </h1>
          <p style={{ marginTop: 4, color: '#18181F', fontWeight: 600 }}>
            Update your profile photo and review your employee details
          </p>
        </div>
      </div>

      {/* Premium Frosted Glass Employee Profile Card */}
      <div className="glass-card" style={{ padding: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 22 }}>
          {/* Glass Photo Frame */}
          <div style={{ position: 'relative', marginBottom: 16 }}>
            <div
              style={{
                width: 124,
                height: 124,
                borderRadius: 30,
                padding: 5,
                background: 'rgba(255, 255, 255, 0.72)',
                border: '2px solid rgba(255, 255, 255, 0.96)',
                boxShadow: '0 14px 32px rgba(31, 41, 55, 0.14), inset 0 1px 0 #FFFFFF',
                overflow: 'hidden'
              }}
            >
              <img
                src={currentAvatarSrc}
                alt={user?.name || 'Employee'}
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 24 }}
                onError={(e) => { e.currentTarget.src = '/assets/images/logo.jpeg'; }}
              />
            </div>

            {/* Active Status Dot */}
            <span
              title="Active"
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: '#10B981',
                border: '3px solid #FFFFFF',
                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.4)'
              }}
            />

            {/* Floating Camera Upload Trigger */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Change Profile Photo"
              aria-label="Change Profile Photo"
              style={{
                position: 'absolute',
                bottom: -4,
                right: -4,
                width: 40,
                height: 40,
                borderRadius: 14,
                background: '#4F46E5',
                color: '#FFFFFF',
                border: '2.5px solid #FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(79, 70, 229, 0.35)'
              }}
            >
              <Camera size={18} />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />

          <h2 style={{ margin: 0, fontWeight: 900, fontSize: 24, color: '#000000', letterSpacing: '-0.02em' }}>
            {user?.name}
          </h2>
          <p style={{ margin: '4px 0 10px', fontSize: 14, fontWeight: 700, color: '#18181F' }}>
            {user?.designation || 'Staff Member'}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span className="status-badge badge-blue">{user?.employee_id}</span>
            <span className={`status-badge badge-${user?.role === 'boss' ? 'red' : user?.role === 'controller' ? 'orange' : user?.role === 'manager' ? 'purple' : 'green'}`}>
              {user?.role}
            </span>
          </div>

          {/* Photo Selection / Preview Actions */}
          <div style={{ marginTop: 18, width: '100%' }}>
            {!selectedFile ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                style={{ width: '100%', justifyContent: 'center', gap: 8 }}
              >
                <Upload size={15} /> Change Profile Photo
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleCancelPhoto}
                  disabled={photoUploading}
                >
                  <X size={15} /> Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSavePhoto}
                  disabled={photoUploading}
                >
                  <CheckCircle size={15} /> {photoUploading ? 'Saving...' : 'Save Photo'}
                </button>
              </div>
            )}
            <div style={{ fontSize: 11.5, color: '#2D2D3A', fontWeight: 600, marginTop: 6 }}>
              JPG, PNG, or WebP • Max 5 MB
            </div>
          </div>

          {photoMsg && (
            <div
              style={{
                marginTop: 14,
                width: '100%',
                padding: '11px 14px',
                borderRadius: 12,
                fontSize: 12.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                textAlign: 'left',
                background: photoMsg.type === 'success' ? 'rgba(209, 250, 229, 0.92)' : 'rgba(252, 231, 243, 0.92)',
                color: photoMsg.type === 'success' ? '#047857' : '#9D174D',
                border: '1px solid rgba(255,255,255,0.9)'
              }}
            >
              {photoMsg.type === 'success' ? <CheckCircle size={16} style={{ flexShrink: 0 }} /> : <AlertCircle size={16} style={{ flexShrink: 0 }} />}
              <span>{photoMsg.text}</span>
            </div>
          )}
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid rgba(24, 24, 31, 0.10)', margin: '20px 0' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#2D2D3A', display: 'block', marginBottom: 3, letterSpacing: '0.05em' }}>
              EMAIL ADDRESS
            </label>
            <div style={{ fontWeight: 700, color: '#000000', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Mail size={16} color="#4F46E5" /> {user?.email}
            </div>
          </div>
          {user?.phone && (
            <div>
              <label style={{ fontSize: 11, fontWeight: 800, color: '#2D2D3A', display: 'block', marginBottom: 3, letterSpacing: '0.05em' }}>
                PHONE
              </label>
              <div style={{ fontWeight: 700, color: '#000000', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Phone size={16} color="#4F46E5" /> {user.phone}
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#2D2D3A', display: 'block', marginBottom: 3, letterSpacing: '0.05em' }}>
              DEPARTMENT
            </label>
            <div style={{ fontWeight: 700, color: '#000000', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={16} color="#047857" /> {user?.department || 'Operations'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

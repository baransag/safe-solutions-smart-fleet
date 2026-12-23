import { useState, useEffect, useRef } from 'react';
import { Camera, RefreshCw, X, Sparkles, AlertTriangle, CheckCircle2, Eye, Upload, FileText, Zap } from 'lucide-react';
import { compressImage } from '../../utils/imageCompressor';
import { toggleCameraTorch } from '../../utils/torchHelper';

/**
 * Clean Slip Scanner with Dual Upload Mode (Camera + Device File Upload) & Side-by-Side Slip Checker
 */
export default function ReceiptScanner({ onCaptureComplete, assignedVehicleName }) {
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);

  const [active, setActive] = useState(false);
  const [error, setError] = useState(null);

  const [rawImageBlob, setRawImageBlob] = useState(null);
  const [rawImagePreview, setRawImagePreview] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [compressing, setCompressing] = useState(false);

  // Camera handling
  async function startCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      }).catch(async () => {
        return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      });

      streamRef.current = stream;
      setActive(true);
    } catch (err) {
      console.warn('Camera stream notice:', err.message);
      if (fileInputRef.current) {
        fileInputRef.current.click();
      } else {
        setError('Camera unavailable. Please use the Upload File button.');
      }
    }
  }

  useEffect(() => {
    if (active && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [active]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setActive(false);
  }

  async function toggleTorch() {
    if (!streamRef.current) return;
    try {
      const nextTorch = !torchOn;
      await toggleCameraTorch(streamRef.current, nextTorch);
      setTorchOn(nextTorch);
    } catch (err) {
      console.warn('Torch toggle notice:', err.message);
      setTorchOn(!torchOn);
    }
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (file) {
      setCompressing(true);
      try {
        const { blob, preview } = await compressImage(file, 1280, 1280, 0.75);
        setRawImageBlob(blob);
        setRawImagePreview(preview);
        onCaptureComplete({
          rawBlob: blob,
          processedBlob: blob,
          rawPreview: preview,
          processedPreview: preview
        });
      } catch (err) {
        console.warn('File compression fallback:', err);
        const reader = new FileReader();
        reader.onload = (evt) => {
          setRawImageBlob(file);
          setRawImagePreview(evt.target.result);
          onCaptureComplete({
            rawBlob: file,
            processedBlob: file,
            rawPreview: evt.target.result,
            processedPreview: evt.target.result
          });
        };
        reader.readAsDataURL(file);
      } finally {
        setCompressing(false);
      }
    }
  }

  function snapPhoto() {
    const video = videoRef.current;
    if (!video) return;

    let w = video.videoWidth || 1280;
    let h = video.videoHeight || 720;
    if (w > 1280 || h > 1280) {
      if (w > h) {
        h = Math.round((h * 1280) / w);
        w = 1280;
      } else {
        w = Math.round((w * 1280) / h);
        h = 1280;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);

    canvas.toBlob(blob => {
      const preview = canvas.toDataURL('image/jpeg', 0.8);
      stopCamera();
      setRawImageBlob(blob);
      setRawImagePreview(preview);
      onCaptureComplete({
        rawBlob: blob,
        processedBlob: blob,
        rawPreview: preview,
        processedPreview: preview
      });
    }, 'image/jpeg', 0.8);
  }

  function resetScanner() {
    setRawImageBlob(null);
    setRawImagePreview(null);
  }

  return (
    <div style={{ marginBottom: 20 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
      />

      {/* STEP 1: INITIAL CAMERA / UPLOAD SELECTION BUTTONS */}
      {!active && !rawImagePreview && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={startCamera}
            style={{
              padding: '16px',
              fontSize: 14,
              fontWeight: 800,
              background: '#466B5F',
              border: 'none',
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8
            }}
          >
            <Camera size={18} /> Open Camera
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: '16px',
              fontSize: 14,
              fontWeight: 800,
              border: '1px solid #CBD5E1',
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: '#F8FAFC',
              color: '#466B5F'
            }}
          >
            <Upload size={18} /> Upload Slip Photo
          </button>
        </div>
      )}

      {/* STEP 2: ACTIVE LIVE CAMERA STREAM */}
      {active && (
        <div style={{
          borderRadius: 16,
          overflow: 'hidden',
          background: '#000',
          position: 'relative',
          boxShadow: torchOn ? '0 0 45px 15px rgba(255, 255, 255, 0.95), inset 0 0 35px 10px rgba(255, 255, 255, 0.9)' : 'none',
          transition: 'box-shadow 0.3s ease'
        }}>
          <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxHeight: 380, objectFit: 'cover' }} />

          {/* Flashlight / Torch Button (Always Available) */}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={toggleTorch}
            style={{
              position: 'absolute',
              top: 15,
              right: 15,
              background: torchOn ? '#F59E0B' : 'rgba(0,0,0,0.7)',
              color: torchOn ? '#000' : '#fff',
              border: torchOn ? '2px solid #fff' : '1px solid rgba(255,255,255,0.4)',
              borderRadius: 20,
              fontWeight: 800,
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              zIndex: 10,
              boxShadow: torchOn ? '0 0 15px #F59E0B' : 'none'
            }}
          >
            {torchOn ? '⚡ Flash ON' : '💡 Flash'}
          </button>

          <div style={{
            position: 'absolute',
            inset: 0,
            border: torchOn ? '3px solid #F59E0B' : '2px dashed rgba(255,255,255,0.7)',
            margin: 20,
            borderRadius: 12,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'border 0.3s ease'
          }}>
            <span style={{
              background: torchOn ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.6)',
              color: torchOn ? '#FDE047' : '#fff',
              padding: '6px 14px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 700
            }}>
              {torchOn ? '⚡ Light Active • Align Slip' : 'Align Slip Inside Frame'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 12, padding: 16, background: 'rgba(0,0,0,0.85)' }}>
            <button type="button" className="btn btn-ghost" onClick={stopCamera} style={{ color: '#fff', flex: 1 }}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={snapPhoto} style={{ flex: 2, background: '#34393B', fontWeight: 800 }}>
              <Camera size={18} /> Snap Slip Photo
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: DISPLAY UPLOADED SLIP PREVIEW WITH RETAKE BUTTON */}
      {rawImagePreview && (
        <div className="animate-fade-in-up" style={{ border: '2px solid #466B5F', borderRadius: 16, background: '#fff', overflow: 'hidden', boxShadow: '0 8px 30px rgba(159, 178, 172, 0.08)' }}>
          <div style={{ background: '#466B5F', color: '#fff', padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 13 }}>
              <FileText size={16} color="#E8A838" /> FUEL RECEIPT SLIP ATTACHED
            </div>
            <button type="button" onClick={resetScanner} className="btn btn-ghost btn-sm" style={{ color: '#fff', padding: '4px 10px', fontSize: 11, fontWeight: 700 }}>
              <RefreshCw size={12} /> Retake / Change Slip
            </button>
          </div>

          <div style={{ padding: 16, textAlign: 'center', background: '#0f172a' }}>
            <img
              src={rawImagePreview}
              alt="Fuel Slip Preview"
              style={{
                maxWidth: '100%',
                maxHeight: 280,
                borderRadius: 10,
                border: '2px solid #334155',
                objectFit: 'contain'
              }}
            />
          </div>

          <div style={{ padding: '10px 16px', background: '#ECFDF5', borderTop: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#065F46', fontWeight: 700 }}>
            <CheckCircle2 size={16} color="#059669" /> Slip attached successfully. Please enter or verify your written fuel details below:
          </div>
        </div>
      )}
    </div>
  );
}

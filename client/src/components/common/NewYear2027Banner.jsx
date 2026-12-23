/**
 * Subtle New Year 2027 Signature Banner
 * Self-contained and easily removable without affecting any dashboard logic.
 */
export default function NewYear2027Banner() {
  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 20,
        padding: '20px 26px',
        marginBottom: 24,
        background: 'linear-gradient(125deg, #0F4C5C 0%, #0F3D3A 68%, #6C151E 100%)',
        border: '1px solid rgba(124, 201, 195, 0.32)',
        boxShadow: '0 12px 32px rgba(15, 76, 92, 0.16)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16
      }}
    >
      {/* Subtle Aqua & Deep Ocean Abstract Wave SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          opacity: 0.22
        }}
      >
        <path
          d="M0,120 C160,60 320,160 520,90 C650,45 730,100 800,70 L800,180 L0,180 Z"
          fill="#78D8D0"
        />
        <path
          d="M0,145 C220,95 400,175 620,115 C710,90 760,120 800,105 L800,180 L0,180 Z"
          fill="#7CC9C3"
          opacity="0.6"
        />
      </svg>

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div
          style={{
            padding: '8px 14px',
            borderRadius: 12,
            background: 'rgba(245, 218, 191, 0.16)',
            border: '1px solid rgba(245, 218, 191, 0.42)',
            color: '#F5DABF',
            fontWeight: 900,
            fontSize: 15,
            letterSpacing: '0.08em'
          }}
        >
          2027
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
            Welcome to 2027 — SAFE SOLUTIONS Smart Fleet
          </div>
          <div style={{ fontSize: 12.5, color: '#E5EFEB', marginTop: 2, opacity: 0.9 }}>
            Aqua &amp; Deep Ocean Signature Edition • Precision Fleet, Attendance &amp; Field Operations
          </div>
        </div>
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '6px 14px',
          borderRadius: 9999,
          background: '#78D8D0',
          color: '#0F3D3A',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.04em',
          textTransform: 'uppercase'
        }}
      >
        New Year Edition
      </div>
    </div>
  );
}

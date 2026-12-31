import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import AppRouter from './router';
import './styles/design-system.css';
import './styles/components.css';
import './styles/layouts.css';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <div className="ambient-glass-bg" aria-hidden="true">
          <span className="glass-orb orb-lavender" />
          <span className="glass-orb orb-aqua" />
          <span className="glass-orb orb-pink" />
          <span className="glass-orb orb-peach" />
          <span className="glass-orb orb-mint" />
        </div>
        <AppRouter />
      </ToastProvider>
    </AuthProvider>
  );
}

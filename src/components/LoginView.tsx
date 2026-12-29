import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  Sun,
  Moon,
  Smartphone,
  Sparkles,
  Building2,
  UserCheck,
  GraduationCap
} from 'lucide-react';
import type { User } from '../types';
import { StudentAnimatedBackdrop } from './StudentAnimatedBackdrop';
import { subscribePwaInstall, triggerPwaInstall, type BeforeInstallPromptEvent } from '../lib/pwaInstall';
import { IS_DEMO_MODE } from '../lib/appMode';

interface LoginViewProps {
  allUsers: User[];
  onLogin: (user: User) => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  allUsers,
  onLogin,
  isDarkMode,
  onToggleTheme
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    return subscribePwaInstall(setInstallPrompt);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setError('Por favor, ingresa tu correo electrónico y contraseña.');
      return;
    }

    setLoading(true);

    // Buscar usuario por correo
    const user = allUsers.find(u => u.email.trim().toLowerCase() === cleanEmail);

    if (!user) {
      setError('No existe ningún usuario registrado con este correo.');
      setLoading(false);
      return;
    }

    // Verificar contraseña (o contraseña por defecto '123' / 'admin')
    const validPassword = user.password || (user.role === 'DEVELOPER' ? 'admin' : '123');
    if (cleanPassword !== validPassword) {
      setError('Contraseña incorrecta. Verifica tus datos e intenta nuevamente.');
      setLoading(false);
      return;
    }

    // Login exitoso
    setTimeout(() => {
      setLoading(false);
      onLogin(user);
    }, 200);
  };

  const handleQuickDemoLogin = (quickEmail: string, quickPass: string) => {
    if (!IS_DEMO_MODE) return;
    setEmail(quickEmail);
    setPassword(quickPass);
    setError(null);
    const user = allUsers.find(u => u.email.trim().toLowerCase() === quickEmail.toLowerCase());
    if (user) {
      onLogin(user);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'max(68px, env(safe-area-inset-top, 20px)) 16px max(20px, env(safe-area-inset-bottom, 20px)) 16px',
      position: 'relative',
      overflow: 'hidden',
      background: 'var(--bg-main)'
    }}>
      {/* Fondo Estudiantil Animado */}
      <StudentAnimatedBackdrop variant="fullscreen" />

      {/* Botones Flotantes Superiores (Instalar App + Tema) */}
      <div style={{ position: 'absolute', top: 'max(14px, env(safe-area-inset-top, 14px))', right: '16px', display: 'flex', alignItems: 'center', gap: '10px', zIndex: 2 }}>
        {installPrompt && (
          <button
            type="button"
            onClick={() => void triggerPwaInstall()}
            className="btn btn-primary btn-sm"
            style={{
              height: '42px',
              padding: '0 14px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              fontWeight: 700,
              fontSize: '0.82rem',
              background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
              border: 'none'
            }}
            title="Instalar ALL-IN como aplicación en tu equipo o celular"
          >
            <Smartphone size={16} />
            <span>Instalar App</span>
          </button>
        )}
        <button
          onClick={onToggleTheme}
          className="btn btn-secondary btn-sm"
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        >
          {isDarkMode ? <Sun size={20} color="#fbbf24" /> : <Moon size={20} color="#6366f1" />}
        </button>
      </div>

      {/* Contenedor Principal de Login */}
      <div className="glass-panel login-card" style={{
        width: '100%',
        maxWidth: '460px',
        padding: '36px 32px',
        borderRadius: '24px',
        boxShadow: '0 20px 40px -15px rgba(0,0,0,0.25)',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-card)',
        position: 'relative',
        zIndex: 1
      }}>
        {/* Logo y Encabezado */}
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <div style={{
            display: 'inline-block',
            borderRadius: '18px',
            overflow: 'hidden',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.35)',
            border: '2px solid rgba(99, 102, 241, 0.35)',
            background: '#2b3441',
            marginBottom: '14px',
            maxWidth: '220px'
          }}>
            <img
              src="/logo.png"
              alt="ALL-IN Logo"
              style={{
                display: 'block',
                width: '215px',
                height: 'auto',
                objectFit: 'contain'
              }}
            />
          </div>

          <p style={{
            margin: 0,
            fontSize: '0.88rem',
            fontWeight: 600,
            color: 'var(--text-muted)'
          }}>
            Sistema Integral de Evaluación y Registro Docente
          </p>

          {IS_DEMO_MODE && (
            <div style={{
              marginTop: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '999px',
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              color: '#d97706',
              fontSize: '0.74rem',
              fontWeight: 800,
              letterSpacing: '0.03em'
            }}>
              <Sparkles size={13} />
              <span>ENTORNO DE DEMOSTRACIÓN INTERACTIVO</span>
            </div>
          )}
        </div>

        {/* Alerta de Error */}
        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '10px',
            padding: '10px 14px',
            marginBottom: '18px',
            color: '#dc2626',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Formulario de Login */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Campo Correo */}
          <div>
            <label style={{
              display: 'block',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--text-main)',
              marginBottom: '6px'
            }}>
              Correo Electrónico
            </label>
            <div style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center'
            }}>
              <div style={{
                position: 'absolute',
                left: '12px',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center'
              }}>
                <Mail size={18} />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ejemplo@mep.go.cr"
                required
                style={{
                  width: '100%',
                  padding: '11px 14px 11px 40px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '0.88rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* Campo Contraseña */}
          <div>
            <label style={{
              display: 'block',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--text-main)',
              marginBottom: '6px'
            }}>
              Contraseña
            </label>
            <div style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center'
            }}>
              <div style={{
                position: 'absolute',
                left: '12px',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center'
              }}>
                <Lock size={18} />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                style={{
                  width: '100%',
                  padding: '11px 40px 11px 40px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '0.88rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '4px'
                }}
                title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Botón de Iniciar Sesión */}
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{
              padding: '12px',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '0.92rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '6px',
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            <LogIn size={18} />
            <span>{loading ? 'Verificando...' : 'Iniciar Sesión'}</span>
          </button>
        </form>

        {/* Accesos Rápidos (ÚNICAMENTE visibles cuando VITE_APP_MODE=demo) */}
        {IS_DEMO_MODE && (
          <>
            <div style={{
              margin: '22px 0 14px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }}></div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Accesos Rápidos Demo
              </span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }}></div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleQuickDemoLogin('director@colegiosrt.ed.cr', '123')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(79, 70, 229, 0.28)',
                  background: 'rgba(79, 70, 229, 0.08)',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Building2 size={16} color="#4f46e5" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 800 }}>Director Institucional</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Lic. Carlos Méndez • Colegio SRT</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#4f46e5' }}>Entrar →</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickDemoLogin('scampos@demo.allin.cr', '123')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                  background: 'rgba(16, 185, 129, 0.08)',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UserCheck size={16} color="#059669" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 800 }}>Docente Institucional</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Prof. Sofía Campos • Secciones 12-1 y 11-2</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#059669' }}>Entrar →</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickDemoLogin('marcos.tutor@gmail.com', '123')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(14, 165, 233, 0.3)',
                  background: 'rgba(14, 165, 233, 0.08)',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <GraduationCap size={16} color="#0284c7" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 800 }}>Docente Independiente</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Prof. Marcos Varela • Tutoría Particular</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0284c7' }}>Entrar →</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickDemoLogin('admin@allin.com', 'admin')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(124, 58, 237, 0.3)',
                  background: 'rgba(124, 58, 237, 0.08)',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={16} color="#7c3aed" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 800 }}>Panel Desarrollador (Demo)</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>admin@allin.com • Control multi-institución</div>
                  </div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#7c3aed' }}>Entrar →</span>
              </button>
            </div>
          </>
        )}

        {/* Nota informativa */}
        <div style={{
          marginTop: '24px',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-subtle)',
          textAlign: 'center',
          fontSize: '0.74rem',
          color: 'var(--text-muted)'
        }}>
          <span>
            {IS_DEMO_MODE
              ? '🧪 Datos de demostración aislados en tu navegador (no afectan producción).'
              : '🔒 Acceso seguro • ALL-IN Plataforma de Gestión Educativa'}
          </span>
        </div>
      </div>
    </div>
  );
};

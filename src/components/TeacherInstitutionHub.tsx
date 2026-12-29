import React from 'react';
import {
  Building2,
  ArrowRight,
  LogOut,
  Sun,
  Moon,
  Users,
  BookOpen,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import type { User, Institution, Group, TeacherAssignment } from '../types';
import { StudentAnimatedBackdrop } from './StudentAnimatedBackdrop';

interface TeacherInstitutionHubProps {
  currentUser: User;
  allInstitutions: Institution[];
  groups: Group[];
  assignments: TeacherAssignment[];
  onSelectInstitution: (institutionId: string) => void;
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const TeacherInstitutionHub: React.FC<TeacherInstitutionHubProps> = ({
  currentUser,
  allInstitutions,
  groups,
  assignments,
  onSelectInstitution,
  onLogout,
  isDarkMode,
  onToggleTheme
}) => {
  // Filtrar estrictamente solo las instituciones ligadas o creadas por el docente
  const teacherLinkedInstitutions = React.useMemo(() => {
    const ids = new Set<string>();
    if (currentUser.institutionId) ids.add(currentUser.institutionId);
    if (currentUser.institutionIds && Array.isArray(currentUser.institutionIds)) {
      currentUser.institutionIds.forEach(id => {
        if (id) ids.add(id);
      });
    }
    // Instituciones creadas por el docente independiente
    allInstitutions.forEach(inst => {
      if (inst.ownerTeacherId === currentUser.id) {
        ids.add(inst.id);
      }
    });
    // Añadir instituciones donde el docente tenga asignaciones de clases o sea guía
    assignments.filter(a => a.teacherId === currentUser.id).forEach(a => {
      const grp = groups.find(g => g.id === a.groupId);
      if (grp?.institutionId) ids.add(grp.institutionId);
    });
    groups.filter(g => g.guideTeacherId === currentUser.id).forEach(g => {
      if (g.institutionId) ids.add(g.institutionId);
    });

    const list = allInstitutions.filter(inst => ids.has(inst.id));
    return list;
  }, [currentUser, allInstitutions, assignments, groups]);

  const isDirectorOrAdmin = currentUser.role === 'DIRECTOR' || currentUser.role === 'ADMIN';

  const getInstitutionTypeLabel = (type: string) => {
    switch (type) {
      case 'COLLEGE': return 'Colegio / Liceo';
      case 'SCHOOL': return 'Escuela Primaria';
      case 'UNIVERSITY': return 'Universidad / Superior';
      case 'INDEPENDENT': return 'Espacio Docente';
      default: return 'Centro Educativo';
    }
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-main)',
      color: 'var(--text-main)',
      position: 'relative',
      overflow: 'hidden'
    }}>
      <StudentAnimatedBackdrop variant="fullscreen" />
      {/* Barra Superior Minimalista */}
      <header className="hub-header" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 28px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-card)',
        backdropFilter: 'blur(10px)',
        position: 'relative',
        zIndex: 2,
        gap: '10px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '56px',
            height: '38px',
            borderRadius: '10px',
            background: '#2b3441',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            boxShadow: '0 4px 10px rgba(15, 23, 42, 0.22)',
            flexShrink: 0
          }}>
            <img src="/logo.png" alt="ALL-IN" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              ALL-IN <span style={{ color: 'var(--primary-500)', fontSize: '0.8rem', fontWeight: 700 }}>PRO</span>
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Gestión Educativa Inteligente
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Perfil del Docente */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 12px',
            borderRadius: '12px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)'
          }}>
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.75rem',
                fontWeight: 700
              }}>
                {currentUser.name.charAt(0)}
              </div>
            )}
            <div className="header-user-meta" style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                {currentUser.name}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                {currentUser.title || 'Docente'}
              </div>
            </div>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={onToggleTheme}
            className="btn btn-sm btn-secondary"
            style={{ padding: '8px', borderRadius: '10px' }}
            title={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {isDarkMode ? <Sun size={16} color="#f59e0b" /> : <Moon size={16} color="#6366f1" />}
          </button>

          {/* Cerrar Sesión */}
          <button
            onClick={onLogout}
            className="btn btn-sm btn-secondary"
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: '#ef4444',
              borderColor: 'rgba(239, 68, 68, 0.2)'
            }}
            title="Cerrar sesión"
          >
            <LogOut size={15} />
            <span className="header-btn-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Salir</span>
          </button>
        </div>
      </header>

      {/* Contenido Central: Cards por Colegio con Logo */}
      <main style={{
        position: 'relative',
        zIndex: 1,
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 24px',
        maxWidth: '1120px',
        width: '100%',
        margin: '0 auto'
      }}>
        {/* Cabecera del Hub */}
        <div style={{ textAlign: 'center', marginBottom: '36px', maxWidth: '640px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 14px',
            borderRadius: '20px',
            background: 'rgba(79, 70, 229, 0.12)',
            color: 'var(--primary-600)',
            fontSize: '0.78rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: '14px'
          }}>
            <Sparkles size={14} /> {isDirectorOrAdmin ? 'Gestión Multi-Institución' : 'Espacio de Trabajo Docente'}
          </div>

          <h1 style={{
            fontSize: '2.15rem',
            fontWeight: 900,
            letterSpacing: '-0.03em',
            marginBottom: '10px',
            lineHeight: 1.2
          }}>
            {isDirectorOrAdmin
              ? '¿Cuál institución vas a administrar hoy?'
              : '¿En qué institución vas a evaluar hoy?'}
          </h1>

          <p style={{
            fontSize: '0.96rem',
            color: 'var(--text-muted)',
            lineHeight: 1.5
          }}>
            {teacherLinkedInstitutions.length === 0
              ? 'Tu cuenta aún no tiene instituciones asignadas. Contactá al Administrador o Desarrollador para vincular tu centro educativo.'
              : teacherLinkedInstitutions.length === 1
                ? 'Selecciona tu centro educativo para cargar tus secciones, materias, asistencia y registros.'
                : 'Haz clic en la tarjeta del colegio donde vas a trabajar hoy para cargar únicamente sus secciones, materias y registros.'}
          </p>
        </div>

        {/* Estado vacío si el usuario no tiene ninguna institución asignada */}
        {teacherLinkedInstitutions.length === 0 ? (
          <div
            className="glass-panel"
            style={{
              maxWidth: '480px',
              width: '100%',
              padding: '32px 26px',
              borderRadius: '20px',
              textAlign: 'center',
              border: '1.5px solid var(--border-subtle)',
              background: 'var(--bg-card)'
            }}
          >
            <Building2 size={42} color="var(--text-muted)" style={{ marginBottom: '12px', opacity: 0.65 }} />
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.1rem', fontWeight: 800 }}>
              Sin instituciones vinculadas
            </h3>
            <p style={{ margin: '0 0 18px 0', fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Por seguridad, solo se muestran las instituciones asignadas explícitamente a tu usuario. Pedile al Desarrollador que asocie tu cuenta a tu colegio.
            </p>
            <button type="button" onClick={onLogout} className="btn btn-secondary btn-sm">
              <LogOut size={15} /> Cerrar Sesión
            </button>
          </div>
        ) : (
          /* Cuadrícula de Cards por Colegio */
          <div style={{
            display: 'grid',
            gridTemplateColumns: teacherLinkedInstitutions.length === 1
              ? 'minmax(min(100%, 300px), 480px)'
              : 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
            gap: '24px',
            width: '100%',
            justifyContent: 'center'
          }}>
            {teacherLinkedInstitutions.map((inst) => {
              const instGroups = groups.filter(g => g.institutionId === inst.id);
              const teacherAssignmentsInInst = assignments.filter(a => {
                if (!isDirectorOrAdmin && a.teacherId !== currentUser.id) return false;
                const g = groups.find(grp => grp.id === a.groupId);
                return g?.institutionId === inst.id;
              });
              const myGroupsCount = isDirectorOrAdmin
                ? instGroups.length
                : instGroups.filter(g =>
                  g.guideTeacherId === currentUser.id ||
                  teacherAssignmentsInInst.some(a => a.groupId === g.id)
                ).length;

              return (
                <div
                  key={inst.id}
                  onClick={() => onSelectInstitution(inst.id)}
                  className="glass-panel"
                  style={{
                    padding: '28px',
                    borderRadius: '22px',
                    border: '1.5px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    cursor: 'pointer',
                    transition: 'all 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: 'var(--shadow-md)',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.borderColor = 'var(--primary-500)';
                    e.currentTarget.style.boxShadow = '0 16px 32px -8px rgba(79, 70, 229, 0.25)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                    e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  }}
                >
                  {/* Decoración sutil de fondo */}
                  <div style={{
                    position: 'absolute',
                    top: '-40px',
                    right: '-40px',
                    width: '130px',
                    height: '130px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.1) 0%, rgba(124, 58, 237, 0.02) 100%)',
                    pointerEvents: 'none'
                  }} />

                  <div>
                    {/* Logo de la Institución y Badge de Tipo */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '20px' }}>
                      <div style={{
                        width: '62px',
                        height: '62px',
                        borderRadius: '16px',
                        background: inst.logoUrl
                          ? 'var(--bg-card-solid)'
                          : 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                        border: inst.logoUrl ? '1.5px solid var(--border-subtle)' : 'none',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        flexShrink: 0,
                        boxShadow: inst.logoUrl
                          ? '0 4px 12px rgba(0, 0, 0, 0.12)'
                          : '0 6px 18px rgba(79, 70, 229, 0.32)'
                      }}>
                        {inst.logoUrl ? (
                          <img
                            src={inst.logoUrl}
                            alt={inst.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <Building2 size={30} />
                        )}
                      </div>

                      <span className="badge" style={{
                        background: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)'
                      }}>
                        {getInstitutionTypeLabel(inst.type)}
                      </span>
                    </div>

                    {/* Nombre del Colegio */}
                    <h2 style={{
                      fontSize: '1.3rem',
                      fontWeight: 800,
                      marginBottom: '6px',
                      letterSpacing: '-0.02em',
                      lineHeight: 1.25,
                      color: 'var(--text-main)'
                    }}>
                      {inst.name}
                    </h2>

                    <div style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-muted)',
                      fontWeight: 600,
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap'
                    }}>
                      {inst.code && (
                        <span>
                          Código: <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-main)' }}>{inst.code}</strong>
                        </span>
                      )}
                      {inst.circuit && (
                        <>
                          <span>•</span>
                          <span>{inst.circuit}</span>
                        </>
                      )}
                    </div>

                    {/* Estadísticas rápidas en la tarjeta */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      padding: '14px',
                      background: 'var(--bg-surface)',
                      borderRadius: '14px',
                      marginBottom: '22px',
                      border: '1px solid var(--border-subtle)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Users size={16} color="#4f46e5" />
                        <div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Mis Secciones</div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>
                            {myGroupsCount} {myGroupsCount === 1 ? 'Sección' : 'Secciones'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <BookOpen size={16} color="#06b6d4" />
                        <div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Materias</div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>
                            {teacherAssignmentsInInst.length > 0 ? `${teacherAssignmentsInInst.length} a cargo` : 'Sin asignar'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botón de Entrada */}
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      padding: '12px 18px',
                      borderRadius: '12px',
                      fontWeight: 800,
                      fontSize: '0.92rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '10px',
                      boxShadow: '0 4px 14px rgba(79, 70, 229, 0.25)'
                    }}
                  >
                    <span>{isDirectorOrAdmin ? 'Ingresar a Administrar' : 'Ingresar a Evaluar'}</span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Informativo */}
        <div style={{
          marginTop: '36px',
          textAlign: 'center',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}>
          <ShieldCheck size={14} color="#10b981" />
          <span>Acceso seguro y filtrado por instituciones asignadas o registradas</span>
        </div>
      </main>
    </div>
  );
};

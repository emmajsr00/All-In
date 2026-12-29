import React, { useState } from 'react';
import {
  Building2,
  Users,
  Layers,
  GraduationCap,
  TrendingUp,
  Clock,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  LogOut,
  Sparkles,
  ExternalLink,
  Settings,
  ArrowLeft,
  BellRing,
  Terminal
} from 'lucide-react';
import type { User, Institution } from '../types';

export type DirectorTab = 'ACADEMIC' | 'SUPERVISION' | 'STAFF' | 'SCHEDULES' | 'STUDENTS_REGISTRY' | 'ALERTS';
export type DeveloperTab = 'INSTITUTIONS' | 'USERS' | 'MEMBERSHIPS' | 'LOGS';

interface AdminSidebarProps {
  mode: 'DIRECTOR' | 'DEVELOPER';
  currentUser: User;
  currentInstitution: Institution;
  allInstitutions: Institution[];
  // Director state
  directorActiveTab: DirectorTab;
  onSelectDirectorTab: (tab: DirectorTab) => void;
  groupsCount: number;
  studentsCount: number;
  assignmentsCount: number;
  staffCount: number;
  alertsCount?: number;
  unitPlural: string;
  onOpenManageInstitution?: () => void;
  // Developer state
  developerActiveTab: DeveloperTab;
  onSelectDeveloperTab: (tab: DeveloperTab) => void;
  usersCount: number;
  activeMembershipsCount: number;
  // Switching
  onSelectInstitution: (institutionId: string) => void;
  onGoToDeveloperPanel: () => void;
  // Collapse & utils
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  mode,
  currentUser,
  currentInstitution,
  allInstitutions,
  directorActiveTab,
  onSelectDirectorTab,
  groupsCount,
  studentsCount,
  assignmentsCount,
  staffCount,
  alertsCount = 0,
  unitPlural,
  onOpenManageInstitution,
  developerActiveTab,
  onSelectDeveloperTab,
  usersCount,
  activeMembershipsCount,
  onSelectInstitution,
  onGoToDeveloperPanel,
  isCollapsed,
  onToggleCollapse,
  onLogout,
  isDarkMode,
  onToggleTheme
}) => {
  const [quickInstId, setQuickInstId] = useState<string>(
    currentInstitution?.id || allInstitutions[0]?.id || ''
  );

  const isDevRole = currentUser.role === 'DEVELOPER';
  const accentGradient = mode === 'DEVELOPER'
    ? 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)'
    : 'linear-gradient(135deg, #4f46e5 0%, #0ea5e9 100%)';

  const directorNavItems = [
    {
      id: 'ACADEMIC' as DirectorTab,
      label: `${unitPlural} y Cargas`,
      icon: Layers,
      count: groupsCount,
      accent: '#4f46e5'
    },
    {
      id: 'STUDENTS_REGISTRY' as DirectorTab,
      label: 'Padrón Estudiantil',
      icon: GraduationCap,
      count: studentsCount,
      accent: '#0284c7'
    },
    {
      id: 'SUPERVISION' as DirectorTab,
      label: 'Supervisión de Notas',
      icon: TrendingUp,
      count: assignmentsCount,
      accent: '#10b981'
    },
    {
      id: 'STAFF' as DirectorTab,
      label: 'Personal Institucional',
      icon: Users,
      count: staffCount,
      accent: '#8b5cf6'
    },
    {
      id: 'SCHEDULES' as DirectorTab,
      label: 'Creador de Horarios',
      icon: Clock,
      accent: '#f59e0b'
    },
    {
      id: 'ALERTS' as DirectorTab,
      label: 'Alertas a Padres',
      icon: BellRing,
      count: alertsCount > 0 ? alertsCount : undefined,
      isAlertBadge: alertsCount > 0,
      accent: '#ef4444'
    }
  ];

  const developerNavItems = [
    {
      id: 'INSTITUTIONS' as DeveloperTab,
      label: 'Instituciones',
      icon: Building2,
      count: allInstitutions.length,
      accent: '#7c3aed'
    },
    {
      id: 'USERS' as DeveloperTab,
      label: 'Personal y Usuarios',
      icon: Users,
      count: usersCount,
      accent: '#4f46e5'
    },
    {
      id: 'MEMBERSHIPS' as DeveloperTab,
      label: 'Membresías',
      icon: ShieldCheck,
      count: activeMembershipsCount,
      accent: '#059669'
    },
    {
      id: 'LOGS' as DeveloperTab,
      label: 'Consola de Acciones',
      icon: Terminal,
      accent: '#0284c7'
    }
  ];

  const roleDisplay =
    currentUser.role === 'DEVELOPER'
      ? 'Desarrollador Master'
      : currentUser.role === 'DIRECTOR'
      ? 'Director(a)'
      : 'Administrador';

  return (
    <aside
      className="no-print"
      style={{
        width: isCollapsed ? '74px' : '272px',
        minWidth: isCollapsed ? '74px' : '272px',
        height: '100dvh',
        position: 'sticky',
        top: 0,
        background: 'var(--bg-card)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: isCollapsed ? '16px 8px' : '20px 16px',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))',
        transition: 'width 0.25s cubic-bezier(0.16, 1, 0.3, 1), padding 0.25s ease',
        zIndex: 50,
        boxShadow: 'var(--shadow-sm)',
        overflowY: 'auto'
      }}
    >
      {/* Parte Superior */}
      <div>
        {/* Brand Header */}
        <div
          style={{
            display: 'flex',
            flexDirection: isCollapsed ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            gap: isCollapsed ? '8px' : '10px',
            marginBottom: '18px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <div
            onClick={isCollapsed ? onToggleCollapse : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: isCollapsed ? 'pointer' : 'default'
            }}
            title={isCollapsed ? 'Clic para expandir menú lateral' : undefined}
          >
            <div
              style={{
                width: isCollapsed ? '38px' : '48px',
                height: '34px',
                borderRadius: '9px',
                background: '#2b3441',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                boxShadow: '0 3px 10px rgba(15, 23, 42, 0.22)',
                flexShrink: 0
              }}
            >
              <img src="/logo.png" alt="ALL-IN" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            {!isCollapsed && (
              <div>
                <div style={{ fontSize: '1rem', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1 }}>
                  ALL-IN{' '}
                  <span style={{ color: mode === 'DEVELOPER' ? '#7c3aed' : 'var(--primary-500)', fontSize: '0.72rem', fontWeight: 800 }}>
                    {mode === 'DEVELOPER' ? 'DEV' : 'ADMIN'}
                  </span>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, marginTop: '3px' }}>
                  {mode === 'DEVELOPER' ? 'Panel Maestro Global' : 'Gestión Institucional'}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={onToggleCollapse}
            className="btn btn-sm btn-secondary"
            style={{
              padding: isCollapsed ? '6px 8px' : '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isCollapsed ? 'var(--bg-surface)' : 'transparent',
              border: isCollapsed ? '1px solid var(--border-subtle)' : 'none',
              cursor: 'pointer'
            }}
            title={isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
          >
            {isCollapsed ? (
              <ChevronRight size={16} color="var(--primary-600)" />
            ) : (
              <ChevronLeft size={16} color="var(--text-muted)" />
            )}
          </button>
        </div>

        {/* Workspace Context Card */}
        {!isCollapsed ? (
          mode === 'DIRECTOR' ? (
            <div
              style={{
                padding: '12px',
                background: 'var(--bg-surface)',
                borderRadius: '14px',
                border: '1px solid var(--border-subtle)',
                marginBottom: '18px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid rgba(79, 70, 229, 0.25)',
                    color: '#4f46e5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}
                >
                  {currentInstitution.logoUrl ? (
                    <img
                      src={currentInstitution.logoUrl}
                      alt={currentInstitution.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Building2 size={15} />
                  )}
                </div>
                <div style={{ overflow: 'hidden' }}>
                  <div
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--primary-600)'
                    }}
                  >
                    Institución Activa
                  </div>
                  <div
                    style={{
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      color: 'var(--text-main)',
                      lineHeight: 1.2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title={currentInstitution.name}
                  >
                    {currentInstitution.name}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {!isDevRole && allInstitutions.length > 1 && (
                  <div style={{ marginBottom: '2px' }}>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        marginBottom: '4px'
                      }}
                    >
                      Cambiar de Institución ({allInstitutions.length})
                    </label>
                    <select
                      value={currentInstitution.id}
                      onChange={(e) => onSelectInstitution(e.target.value)}
                      className="input-field"
                      style={{
                        width: '100%',
                        padding: '6px 8px',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        borderRadius: '8px'
                      }}
                    >
                      {allInstitutions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {onOpenManageInstitution && (
                  <button
                    type="button"
                    onClick={onOpenManageInstitution}
                    className="btn btn-sm btn-secondary"
                    style={{
                      width: '100%',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '6px 8px',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <Settings size={13} color="#4f46e5" />
                    <span>Configurar Institución</span>
                  </button>
                )}

                {isDevRole && (
                  <button
                    type="button"
                    onClick={onGoToDeveloperPanel}
                    className="btn btn-sm btn-secondary"
                    style={{
                      width: '100%',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      padding: '6px 8px',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      borderColor: 'rgba(124, 58, 237, 0.3)',
                      color: '#7c3aed'
                    }}
                  >
                    <ArrowLeft size={13} />
                    <span>Volver a Panel Maestro</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Developer Quick Institution Access Card */
            <div
              style={{
                padding: '12px',
                background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.08), rgba(79, 70, 229, 0.05))',
                borderRadius: '14px',
                border: '1px solid rgba(124, 58, 237, 0.25)',
                marginBottom: '18px'
              }}
            >
              <div
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: '#7c3aed',
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Building2 size={13} />
                <span>Administrar en Vivo</span>
              </div>
              <select
                value={quickInstId}
                onChange={(e) => setQuickInstId(e.target.value)}
                className="input-field"
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  marginBottom: '8px',
                  borderRadius: '8px'
                }}
              >
                {allInstitutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => quickInstId && onSelectInstitution(quickInstId)}
                className="btn btn-sm btn-primary"
                style={{
                  width: '100%',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '6px 10px',
                  borderRadius: '8px',
                  background: accentGradient
                }}
              >
                <span>Entrar a Institución</span>
                <ExternalLink size={12} />
              </button>
            </div>
          )
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
            {mode === 'DIRECTOR' && isDevRole ? (
              <button
                type="button"
                onClick={onGoToDeveloperPanel}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'rgba(124, 58, 237, 0.12)',
                  border: '1px solid rgba(124, 58, 237, 0.3)',
                  color: '#7c3aed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Volver a Panel Maestro Desarrollador"
              >
                <Sparkles size={18} />
              </button>
            ) : (
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--primary-600)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title={mode === 'DIRECTOR' ? currentInstitution.name : 'Panel Desarrollador'}
              >
                <Building2 size={18} />
              </div>
            )}
          </div>
        )}

        {/* Título de Sección de Menú */}
        {!isCollapsed && (
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: 'var(--text-muted)',
              padding: '0 8px',
              marginBottom: '8px'
            }}
          >
            {mode === 'DIRECTOR' ? 'Módulos Institucionales' : 'Control del Sistema'}
          </div>
        )}

        {/* Lista de Navegación */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          {mode === 'DIRECTOR'
            ? directorNavItems.map((item) => {
                const isActive = directorActiveTab === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDirectorTab(item.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isCollapsed ? 'center' : 'space-between',
                      gap: '10px',
                      padding: isCollapsed ? '11px' : '10px 12px',
                      borderRadius: '12px',
                      border: isActive ? `1px solid ${item.accent}44` : '1px solid transparent',
                      background: isActive ? `${item.accent}18` : 'transparent',
                      color: isActive ? item.accent : 'var(--text-muted)',
                      cursor: 'pointer',
                      fontWeight: isActive ? 800 : 600,
                      fontSize: '0.85rem',
                      transition: 'all 0.16s ease',
                      textAlign: 'left'
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'var(--bg-surface)';
                        e.currentTarget.style.color = 'var(--text-main)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }
                    }}
                    title={isCollapsed ? item.label : undefined}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <Icon size={17} color={isActive ? item.accent : 'currentColor'} style={{ flexShrink: 0 }} />
                      {!isCollapsed && (
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.label}
                        </span>
                      )}
                    </div>
                    {!isCollapsed && item.count !== undefined && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '10px',
                          background: (item as any).isAlertBadge
                            ? '#ef4444'
                            : isActive
                              ? item.accent
                              : 'var(--bg-surface)',
                          color: (item as any).isAlertBadge || isActive ? '#ffffff' : 'var(--text-muted)',
                          boxShadow: (item as any).isAlertBadge ? '0 2px 8px rgba(239, 68, 68, 0.35)' : undefined,
                          flexShrink: 0
                        }}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })
            : developerNavItems.map((item) => {
                const isActive = developerActiveTab === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDeveloperTab(item.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isCollapsed ? 'center' : 'space-between',
                      gap: '10px',
                      padding: isCollapsed ? '11px' : '10px 12px',
                      borderRadius: '12px',
                      border: isActive ? `1px solid ${item.accent}44` : '1px solid transparent',
                      background: isActive ? `${item.accent}18` : 'transparent',
                      color: isActive ? item.accent : 'var(--text-muted)',
                      cursor: 'pointer',
                      fontWeight: isActive ? 800 : 600,
                      fontSize: '0.85rem',
                      transition: 'all 0.16s ease',
                      textAlign: 'left'
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'var(--bg-surface)';
                        e.currentTarget.style.color = 'var(--text-main)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--text-muted)';
                      }
                    }}
                    title={isCollapsed ? item.label : undefined}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <Icon size={17} color={isActive ? item.accent : 'currentColor'} style={{ flexShrink: 0 }} />
                      {!isCollapsed && (
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.label}
                        </span>
                      )}
                    </div>
                    {!isCollapsed && item.count !== undefined && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '10px',
                          background: (item as any).isAlertBadge
                            ? '#ef4444'
                            : isActive
                              ? item.accent
                              : 'var(--bg-surface)',
                          color: (item as any).isAlertBadge || isActive ? '#ffffff' : 'var(--text-muted)',
                          boxShadow: (item as any).isAlertBadge ? '0 2px 8px rgba(239, 68, 68, 0.35)' : undefined,
                          flexShrink: 0
                        }}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
        </nav>
      </div>

      {/* Parte Inferior: Perfil, Tema y Salir */}
      <div
        style={{
          paddingTop: '14px',
          marginTop: '16px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        {isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="btn btn-sm btn-secondary"
            style={{ width: '100%', padding: '8px', borderRadius: '10px', display: 'flex', justifyContent: 'center' }}
            title="Expandir menú lateral"
          >
            <ChevronRight size={16} />
          </button>
        )}

        {!isCollapsed ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px',
              borderRadius: '12px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: accentGradient,
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  flexShrink: 0
                }}
              >
                {currentUser.name.charAt(0)}
              </div>
            )}
            <div style={{ overflow: 'hidden' }}>
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: 'var(--text-main)'
                }}
              >
                {currentUser.name}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                {currentUser.title || roleDisplay}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: accentGradient,
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.85rem',
                fontWeight: 800
              }}
              title={`${currentUser.name} (${roleDisplay})`}
            >
              {currentUser.name.charAt(0)}
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            gap: '6px',
            justifyContent: isCollapsed ? 'center' : 'space-between'
          }}
        >
          <button
            onClick={onToggleTheme}
            className="btn btn-sm btn-secondary"
            style={{
              flex: isCollapsed ? 'initial' : 1,
              padding: '7px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              fontSize: '0.76rem'
            }}
            title={isDarkMode ? 'Modo Claro' : 'Modo Oscuro'}
          >
            {isDarkMode ? <Sun size={15} color="#f59e0b" /> : <Moon size={15} color="#6366f1" />}
            {!isCollapsed && <span>{isDarkMode ? 'Claro' : 'Oscuro'}</span>}
          </button>

          <button
            onClick={onLogout}
            className="btn btn-sm btn-secondary"
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              color: '#ef4444',
              borderColor: 'rgba(239, 68, 68, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              fontSize: '0.76rem'
            }}
            title="Cerrar sesión"
          >
            <LogOut size={15} />
            {!isCollapsed && <span>Salir</span>}
          </button>
        </div>
      </div>
    </aside>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  Terminal,
  RefreshCw,
  Search,
  Download,
  Trash2,
  ShieldCheck,
  Clock,
  Building2,
  Loader2
} from 'lucide-react';
import type { AuditActionType, AuditLogEntry, Institution } from '../types';
import { fetchAuditLogs, pruneOldAuditLogs } from '../lib/auditLogger';
import { appConfirm, notifyToast } from '../lib/uiNotify';

interface DeveloperAuditConsoleProps {
  allInstitutions: Institution[];
}

const ACTION_STYLE: Record<AuditActionType, { label: string; color: string; bg: string }> = {
  LOGIN: { label: 'INGRESO', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.14)' },
  LOGOUT: { label: 'SALIDA', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' },
  CREATE: { label: 'CREÓ', color: '#059669', bg: 'rgba(16, 185, 129, 0.14)' },
  UPDATE: { label: 'EDITÓ', color: '#d97706', bg: 'rgba(245, 158, 11, 0.14)' },
  DELETE: { label: 'ELIMINÓ', color: '#dc2626', bg: 'rgba(239, 68, 68, 0.14)' }
};

const ROLE_LABEL: Record<string, string> = {
  DEVELOPER: 'Desarrollador',
  SUPERADMIN: 'SuperAdmin',
  DIRECTOR: 'Director',
  ADMIN: 'Administrativo',
  TEACHER: 'Docente'
};

export const DeveloperAuditConsole: React.FC<DeveloperAuditConsoleProps> = ({ allInstitutions }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [pruning, setPruning] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<AuditActionType | 'ALL'>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [instFilter, setInstFilter] = useState<string>('ALL');

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await fetchAuditLogs(300);
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter(item => {
      if (actionFilter !== 'ALL' && item.action !== actionFilter) return false;
      if (roleFilter !== 'ALL' && item.userRole !== roleFilter) return false;
      if (instFilter !== 'ALL' && (item.institutionId || '') !== instFilter) return false;
      if (q) {
        return (
          item.userName.toLowerCase().includes(q) ||
          (item.userEmail || '').toLowerCase().includes(q) ||
          item.entity.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          (item.institutionName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, searchQuery, actionFilter, roleFilter, instFilter]);

  const handlePruneOld = async () => {
    if (!(await appConfirm('¿Eliminar de la nube los registros de consola con más de 30 días de antigüedad para liberar espacio?', { title: 'Limpiar registros antiguos', confirmLabel: 'Sí, limpiar', variant: 'danger' }))) {
      return;
    }
    setPruning(true);
    try {
      const removed = await pruneOldAuditLogs(30);
      notifyToast(
        removed > 0 ? `Se limpiaron ${removed} registros antiguos.` : 'No hay registros con más de 30 días para limpiar.',
        removed > 0 ? 'success' : 'info'
      );
      await loadLogs();
    } finally {
      setPruning(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Fecha/Hora', 'Accion', 'Usuario', 'Correo', 'Rol', 'Institucion', 'Entidad', 'Detalle'];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = filteredLogs.map(l => [
      new Date(l.createdAt).toLocaleString('es-CR'),
      l.action,
      l.userName,
      l.userEmail || '',
      ROLE_LABEL[l.userRole] || l.userRole,
      l.institutionName || 'Global',
      l.entity,
      l.summary
    ].map(escapeCsv).join(','));

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ALL-IN_Consola_Acciones_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Cabecera de la Consola */}
      <div
        className="glass-panel"
        style={{
          padding: '18px 22px',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
            color: '#38bdf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Terminal size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>
                Consola de Acciones (Solo Desarrollador)
              </h3>
              <span className="badge" style={{ background: 'rgba(14, 165, 233, 0.14)', color: '#0284c7', fontWeight: 800 }}>
                {filteredLogs.length} eventos
              </span>
            </div>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Auditoría ligera en tiempo real: quién inició sesión, creó, editó o eliminó registros en cualquier colegio.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 700 }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredLogs.length === 0}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 700 }}
          >
            <Download size={14} />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePruneOld}
            disabled={pruning}
            className="btn btn-sm"
            style={{
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#dc2626',
              border: '1px solid rgba(239, 68, 68, 0.28)',
              fontWeight: 700
            }}
            title="Elimina registros con más de 30 días para ahorrar espacio"
          >
            <Trash2 size={14} />
            <span>{pruning ? 'Limpiando...' : 'Limpiar > 30 días'}</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          borderRadius: '14px',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center'
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
          <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Buscar usuario, correo, entidad o detalle..."
            className="input-field"
            style={{ width: '100%', padding: '8px 10px 8px 34px', fontSize: '0.84rem' }}
          />
        </div>

        <select
          value={actionFilter}
          onChange={e => setActionFilter(e.target.value as AuditActionType | 'ALL')}
          className="input-field"
          style={{ padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600 }}
        >
          <option value="ALL">Todas las acciones</option>
          <option value="LOGIN">Inicios de sesión</option>
          <option value="LOGOUT">Cierres de sesión</option>
          <option value="CREATE">Creaciones</option>
          <option value="UPDATE">Ediciones</option>
          <option value="DELETE">Eliminaciones</option>
        </select>

        <select
          value={roleFilter}
          onChange={e => setRoleFilter(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600 }}
        >
          <option value="ALL">Todos los roles</option>
          <option value="DEVELOPER">Desarrollador</option>
          <option value="DIRECTOR">Director</option>
          <option value="ADMIN">Administrativo</option>
          <option value="TEACHER">Docente</option>
        </select>

        <select
          value={instFilter}
          onChange={e => setInstFilter(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600, maxWidth: '220px' }}
        >
          <option value="ALL">Todas las instituciones</option>
          {allInstitutions.map(inst => (
            <option key={inst.id} value={inst.id}>{inst.name}</option>
          ))}
        </select>
      </div>

      {/* Tabla / Consola Compacta */}
      <div
        className="glass-panel"
        style={{
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          overflow: 'hidden'
        }}
      >
        {loading ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Loader2 size={24} className="animate-spin" style={{ marginBottom: '8px' }} />
            <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>Cargando consola de acciones...</div>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Terminal size={32} style={{ opacity: 0.45, marginBottom: '8px' }} />
            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Sin eventos registrados con estos filtros
            </div>
            <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>
              Cada vez que alguien inicie sesión o modifique datos, aparecerá aquí automáticamente.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto', maxHeight: '560px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-surface)', zIndex: 2, borderBottom: '1px solid var(--border-subtle)' }}>
                <tr>
                  <th style={{ textAlign: 'left', padding: '10px 14px', fontWeight: 800, whiteSpace: 'nowrap' }}>Fecha / Hora</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 800 }}>Acción</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 800 }}>Usuario</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 800 }}>Institución</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 800 }}>Módulo</th>
                  <th style={{ textAlign: 'left', padding: '10px 14px', fontWeight: 800 }}>Detalle de la Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map(log => {
                  const meta = ACTION_STYLE[log.action] || ACTION_STYLE.UPDATE;
                  const dt = new Date(log.createdAt);
                  return (
                    <tr
                      key={log.id}
                      style={{ borderBottom: '1px solid var(--border-subtle)' }}
                    >
                      <td style={{ padding: '9px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Clock size={12} />
                          {dt.toLocaleDateString('es-CR')} {dt.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </td>
                      <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                        <span
                          className="badge"
                          style={{
                            background: meta.bg,
                            color: meta.color,
                            fontWeight: 800,
                            fontSize: '0.7rem',
                            letterSpacing: '0.03em'
                          }}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td style={{ padding: '9px 12px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{log.userName}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {ROLE_LABEL[log.userRole] || log.userRole}{log.userEmail ? ` • ${log.userEmail}` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          <Building2 size={12} />
                          {log.institutionName || 'Global'}
                        </span>
                      </td>
                      <td style={{ padding: '9px 12px', fontWeight: 700, color: '#4f46e5', whiteSpace: 'nowrap' }}>
                        {log.entity}
                      </td>
                      <td style={{ padding: '9px 14px', color: 'var(--text-main)', lineHeight: 1.35 }}>
                        {log.summary}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div style={{
          padding: '10px 16px',
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-subtle)',
          fontSize: '0.74rem',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={14} color="#10b981" />
            Modo ultra-ligero: operaciones masivas (ej. 30 asistencias) se agrupan en 1 sola línea (~180 bytes).
          </span>
          <span>Mostrando hasta los últimos 300 eventos</span>
        </div>
      </div>
    </div>
  );
};

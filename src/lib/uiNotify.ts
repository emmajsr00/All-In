export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  durationMs: number;
}

export interface ConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
}

export interface ActiveConfirmRequest {
  id: string;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  variant: 'danger' | 'warning' | 'primary';
  resolve: (accepted: boolean) => void;
}

const toastListeners = new Set<(toasts: ToastItem[]) => void>();
const confirmListeners = new Set<(req: ActiveConfirmRequest | null) => void>();

let toasts: ToastItem[] = [];
let confirmQueue: ActiveConfirmRequest[] = [];
let activeConfirm: ActiveConfirmRequest | null = null;
let initialized = false;

function emitToasts() {
  const copy = [...toasts];
  toastListeners.forEach(fn => fn(copy));
}

function emitConfirm() {
  confirmListeners.forEach(fn => fn(activeConfirm));
}

function inferToastType(message: string): ToastType {
  const m = message.toLowerCase();
  if (/(error|no se pudo|falló|fallo|inválid|invalido|incorrect|no debe superar|no tiene permiso|rechaz)/.test(m)) {
    return 'error';
  }
  if (/(éxito|exito|guardad|cread|actualizad|limpiaron|restaurad|enviad|completad|listo|generaron|sincronizad)/.test(m)) {
    return 'success';
  }
  if (/(ya existe|obligatori|seleccion|completa|debe |debes |aún no|aun no|configur|advertencia|atención|atencion|aviso|sin )/.test(m)) {
    return 'warning';
  }
  return 'info';
}

function defaultTitleForType(type: ToastType): string {
  switch (type) {
    case 'success':
      return 'Listo';
    case 'error':
      return 'Atención';
    case 'warning':
      return 'Verificá este dato';
    default:
      return 'ALL-IN';
  }
}

export function dismissToast(id: string): void {
  toasts = toasts.filter(t => t.id !== id);
  emitToasts();
}

export function notifyToast(
  message: string,
  type?: ToastType,
  title?: string,
  durationMs = 4600
): string {
  const cleanMsg = String(message ?? '').trim();
  const resolvedType = type || inferToastType(cleanMsg);
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const item: ToastItem = {
    id,
    type: resolvedType,
    title: title || defaultTitleForType(resolvedType),
    message: cleanMsg || 'Operación completada.',
    durationMs
  };
  toasts = [item, ...toasts].slice(0, 5);
  emitToasts();
  return id;
}

export function subscribeToasts(listener: (items: ToastItem[]) => void): () => void {
  toastListeners.add(listener);
  listener([...toasts]);
  return () => {
    toastListeners.delete(listener);
  };
}

function pumpConfirmQueue() {
  if (!activeConfirm && confirmQueue.length > 0) {
    activeConfirm = confirmQueue.shift() || null;
    emitConfirm();
  }
}

export function appConfirm(message: string, options?: ConfirmOptions): Promise<boolean> {
  const cleanMsg = String(message ?? '').trim();
  const isDestructive =
    options?.variant === 'danger' ||
    /(eliminar|vaciar|quitar|borrar|sobrescribir|sobreescribir)/i.test(cleanMsg);

  const variant: 'danger' | 'warning' | 'primary' =
    options?.variant || (isDestructive ? 'danger' : /(reiniciar|configurar)/i.test(cleanMsg) ? 'warning' : 'primary');

  const title =
    options?.title ||
    (variant === 'danger'
      ? 'Confirmar eliminación'
      : variant === 'warning'
      ? 'Confirmar acción'
      : '¿Deseás continuar?');

  const confirmLabel =
    options?.confirmLabel ||
    (variant === 'danger' ? 'Sí, continuar' : 'Confirmar');

  const cancelLabel = options?.cancelLabel || 'Cancelar';

  return new Promise<boolean>(resolve => {
    const req: ActiveConfirmRequest = {
      id: `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      message: cleanMsg,
      confirmLabel,
      cancelLabel,
      variant,
      resolve
    };
    confirmQueue.push(req);
    pumpConfirmQueue();
  });
}

export function respondActiveConfirm(accepted: boolean): void {
  if (!activeConfirm) return;
  const current = activeConfirm;
  activeConfirm = null;
  emitConfirm();
  current.resolve(accepted);
  pumpConfirmQueue();
}

export function subscribeConfirm(listener: (req: ActiveConfirmRequest | null) => void): () => void {
  confirmListeners.add(listener);
  listener(activeConfirm);
  return () => {
    confirmListeners.delete(listener);
  };
}

/**
 * Intercepta window.alert globalmente para que ningún diálogo nativo del navegador
 * aparezca en la app; todo se renderiza como notificación flotante ALL-IN.
 */
export function initGlobalFeedback(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.alert = (message?: unknown) => {
    notifyToast(String(message ?? ''));
  };
}

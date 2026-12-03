import React, { useState, useCallback } from 'react';
import { X } from 'lucide-react';

export interface Toast {
  id: string;
  message: string;
  type: 'info' | 'error' | 'success';
  duration?: number;
}

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: 'info' | 'error' | 'success' = 'info', duration = 4000) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const toast: Toast = { id, message, type, duration };
    
    setToasts((prev) => [...prev, toast]);
    
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, addToast, removeToast };
}

export const ToastContainer: React.FC<{ toasts: Toast[]; onRemove: (id: string) => void }> = ({ toasts, onRemove }) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-center gap-3 px-4 py-3 rounded pointer-events-auto backdrop-blur-md border ${
            toast.type === 'error'
              ? 'bg-[#FF6B00]/20 border-[#FF6B00]/50 text-[#FF6B00]'
              : toast.type === 'success'
              ? 'bg-[#00FF88]/20 border-[#00FF88]/50 text-[#00FF88]'
              : 'bg-[#00F0FF]/20 border-[#00F0FF]/50 text-[#00F0FF]'
          }`}
        >
          <span className="text-xs font-mono">{toast.message}</span>
          <button
            onClick={() => onRemove(toast.id)}
            className="ml-auto hover:opacity-70 transition-opacity"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};

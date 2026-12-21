interface ToastOptions {
  message: string;
  type?: 'success' | 'error' | 'info';
  duration?: number;
}

// Simple console-based toast for development environment
// Replace with react-hot-toast in production
export const toast = {
  success: (message: string, options?: ToastOptions) => {
    console.log('%c✅', 'color: #10b981;', message);
    if (typeof window !== 'undefined') {
      // Show a simple alert for better UX in browser
      alert(message);
    }
  },
  error: (message: string, options?: ToastOptions) => {
    console.error('%c❌', 'color: #ef4444;', message);
    if (typeof window !== 'undefined') {
      alert(`Error: ${message}`);
    }
  },
  info: (message: string, options?: ToastOptions) => {
    console.log('%cℹ️', 'color: #60a5fa;', message);
    if (typeof window !== 'undefined') {
      alert(message);
    }
  },
};

// Export individual functions for convenience
export const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
  switch (type) {
    case 'success':
      toast.success(message);
      break;
    case 'error':
      toast.error(message);
      break;
    default:
      toast.info(message);
      break;
  }
};

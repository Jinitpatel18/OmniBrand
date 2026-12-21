import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "brand" | "glass" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "glass", size = "md", isLoading, children, disabled, ...props }, ref) => {
    const variantStyles = {
      brand:
        "app-btn-primary bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ff8a3d)] text-[#ffffff] font-bold border border-transparent active:scale-[0.98]",
      glass:
        "bg-white dark:bg-[#ffffff07] hover:bg-slate-50 dark:hover:bg-[#ffffff0f] text-slate-800 dark:text-[#e9e6ff] border border-slate-200 dark:border-[#ffffff14] hover:border-[#8b5cf6]/50 dark:hover:border-[#c4b5fd]/40 backdrop-blur-md active:scale-[0.98] shadow-sm dark:shadow-none",
      outline:
        "bg-white dark:bg-[#ffffff05] text-slate-700 dark:text-[#e4dcff] border border-slate-200 dark:border-[#ffffff14] hover:border-[#8b5cf6]/60 dark:hover:border-[#c4b5fd]/50 hover:bg-slate-50 dark:hover:bg-[#ffffff0d] hover:text-slate-900 dark:hover:text-[#ffffff] active:scale-[0.98] shadow-sm dark:shadow-none",
      ghost:
        "bg-transparent text-slate-600 dark:text-[#a6a3c2] hover:text-slate-900 dark:hover:text-[#f6f3ff] hover:bg-slate-100 dark:hover:bg-[#ffffff0a] active:scale-[0.98]",
      danger:
        "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40 hover:bg-rose-100 dark:hover:bg-rose-500/25 active:scale-[0.98]",
    };

    const sizeStyles = {
      sm: "h-8 px-3 text-xs rounded-xl",
      md: "h-9.5 px-4 text-sm rounded-xl",
      lg: "h-11 px-6 text-base rounded-2xl",
      icon: "h-9 w-9 p-0 rounded-xl flex items-center justify-center",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          "relative inline-flex items-center justify-center gap-2 font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed select-none",
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading && (
          <svg className="animate-spin -ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";


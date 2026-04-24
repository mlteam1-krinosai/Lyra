import React from 'react';
import { cn } from '@/lib/utils';

interface LyraButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  isProcessing?: boolean;
  variant?: 'primary' | 'secondary';
  size?: 'default' | 'lg';
}

export const LyraButton: React.FC<LyraButtonProps> = ({
  children,
  isProcessing = false,
  variant = 'primary',
  size = 'default',
  className,
  disabled,
  ...props
}) => {
  return (
    <button
      className={cn(
        'relative inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-300',
        'focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
        size === 'default' && 'px-6 py-2.5 text-sm',
        size === 'lg' && 'px-8 py-3.5 text-base',
        variant === 'primary' && [
          'bg-primary text-primary-foreground',
          !disabled && !isProcessing && 'hover:bg-primary/90',
          isProcessing && 'lyra-glow',
        ],
        variant === 'secondary' && [
          'bg-blue-gray text-card',
          !disabled && 'hover:bg-blue-gray/80',
        ],
        (disabled || isProcessing) && 'cursor-not-allowed opacity-70',
        className
      )}
      disabled={disabled || isProcessing}
      {...props}
    >
      {isProcessing && (
        <div className="absolute inset-0 overflow-hidden rounded-lg">
          <div className="lyra-shimmer absolute inset-0" />
        </div>
      )}
      <span className="relative z-10 flex items-center gap-2">
        {isProcessing && (
          <svg
            className="h-4 w-4 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </span>
    </button>
  );
};

export default LyraButton;

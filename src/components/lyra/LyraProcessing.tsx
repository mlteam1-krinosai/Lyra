import React from "react";
import { cn } from "@/lib/utils";

interface LyraProcessingProps {
  message?: string;
  className?: string;
}

export const LyraProcessing: React.FC<LyraProcessingProps> = ({
  message = "Lyra is analyzing plan information…",
  className,
}) => {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-blue-gray/30 bg-card p-12",
        "lyra-processing",
        className
      )}
    >
      {/* Lyra logo with glow */}
      <div className="relative mb-8 lyra-glow flex items-center justify-center">
        <img
          src="/Lyra-logo.svg"
          alt="Lyra"
          className="h-28 w-auto max-w-[280px] object-contain md:h-32 md:max-w-[320px]"
        />
        {/* Floating particles */}
        <div className="absolute -inset-6 pointer-events-none">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="absolute h-2 w-2 rounded-full bg-mint-glow"
              style={{
                left: `${20 + i * 12}%`,
                top: `${10 + (i % 3) * 30}%`,
                animation: `float-particle ${
                  2 + i * 0.3
                }s ease-in-out infinite`,
                animationDelay: `${i * 0.2}s`,
              }}
            />
          ))}
        </div>
      </div>

      <p className="text-center text-base font-medium text-charcoal">
        {message}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        This usually takes 10-30 seconds
      </p>
    </div>
  );
};

export default LyraProcessing;

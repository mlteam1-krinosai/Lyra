import React from 'react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface ConfidenceBadgeProps {
  level: number;
  className?: string;
}

export const ConfidenceBadge: React.FC<ConfidenceBadgeProps> = ({ level, className }) => {
  const getColor = () => {
    if (level >= 90) return 'bg-primary text-primary-foreground';
    if (level >= 75) return 'bg-soft-aqua text-charcoal';
    if (level >= 60) return 'bg-secondary text-secondary-foreground';
    return 'bg-muted text-muted-foreground';
  };

  return (
    <Badge className={cn('font-medium', getColor(), className)}>
      {level}% Confidence
    </Badge>
  );
};

export default ConfidenceBadge;

import {
  BarChart3,
  BookMarked,
  Brain,
  ShieldCheck,
  Target,
  Zap,
} from "lucide-react";

interface TeosferIconProps {
  size?: number;
  className?: string;
  isActive?: boolean;
}

export function TeosferDuelIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <Zap
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

export function TeosferBrainIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <Brain
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

export function TeosferTargetIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <Target
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

export function TeosferReviewIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <BarChart3
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

export function TeosferShieldIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <ShieldCheck
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

export function TeosferNotebookIcon({
  size = 18,
  className = "",
}: TeosferIconProps) {
  return (
    <BookMarked
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}

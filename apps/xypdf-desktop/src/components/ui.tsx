import { clsx } from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export function cn(...parts: Parameters<typeof clsx>) {
  return twMerge(clsx(parts));
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" };

export function Button({ variant = "secondary", className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50",
        variant === "primary" && "bg-brand text-white hover:bg-brand-hover",
        variant === "secondary" && "border border-line bg-surface hover:bg-panel",
        variant === "ghost" && "hover:bg-black/5 dark:hover:bg-white/10",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({ label, className, children, ...props }: ButtonProps & { label: string; children: ReactNode }) {
  return (
    <Button variant="ghost" aria-label={label} title={label} className={cn("h-8 w-8 px-0", className)} {...props}>
      {children}
    </Button>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#0B5FCC" />
      <rect x="112" y="84" width="208" height="272" rx="22" fill="#5E9BEA" />
      <path d="M212 156H332L392 216V408a22 22 0 0 1-22 22H212a22 22 0 0 1-22-22V178a22 22 0 0 1 22-22Z" fill="#FFFFFF" />
      <path d="M332 156L392 216H352a20 20 0 0 1-20-20Z" fill="#A9C8F5" />
      <rect x="226" y="300" width="130" height="40" rx="8" fill="#FFC83D" />
      <path d="M236 320H346" stroke="#0B5FCC" strokeWidth="16" strokeLinecap="round" />
    </svg>
  );
}

import type { FormEvent, ReactNode } from "react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { EnvBadge } from "./EnvMarker";

/** Centered card used by every auth screen. */
export function AuthLayout({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center px-4 py-10">
      <p className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold">
        {t("app.name")}
        <EnvBadge />
      </p>
      <h1 className="mb-4 text-xl font-semibold">{title}</h1>
      {children}
      {footer && <div className="mt-6 space-y-2 text-sm">{footer}</div>}
    </div>
  );
}

export function AuthForm({
  onSubmit,
  children,
}: {
  onSubmit: () => void | Promise<void>;
  children: ReactNode;
}) {
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      {children}
    </form>
  );
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  hint,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  hint?: string;
  inputMode?: "numeric" | "email" | "text";
}) {
  const { t } = useTranslation();
  const id = useId();
  const isPassword = type === "password";
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          value={value}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoCapitalize={isPassword ? "none" : undefined}
          autoCorrect={isPassword ? "off" : undefined}
          spellCheck={isPassword ? false : undefined}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`w-full rounded border border-neutral-300 bg-white py-2 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-neutral-700 dark:bg-neutral-900 ${isPassword ? "pe-11 ps-3" : "px-3"}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-controls={id}
            aria-pressed={visible}
            aria-label={t(visible ? "auth.hidePassword" : "auth.showPassword")}
            title={t(visible ? "auth.hidePassword" : "auth.showPassword")}
            data-testid="password-toggle"
            className="absolute inset-y-0 end-0 flex w-10 items-center justify-center rounded text-neutral-500 outline-none hover:text-neutral-800 focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            <EyeIcon crossed={visible} />
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Open eye: "show the password". Crossed: it is shown, press to hide it again. */
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M3 3l18 18" />}
    </svg>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full rounded bg-indigo-600 px-3 py-2 font-medium text-white outline-none hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:focus-visible:ring-offset-neutral-950"
    >
      {children}
    </button>
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={
        kind === "error"
          ? "rounded bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          : "rounded bg-indigo-50 px-3 py-2 text-sm text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
      }
    >
      {children}
    </p>
  );
}

export const linkClass =
  "text-indigo-600 underline-offset-2 hover:underline focus-visible:underline dark:text-indigo-400";

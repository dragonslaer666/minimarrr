import { Mark, Hills } from "./Workspace";
import React, { useState } from "react";

/**
 * Экран входа / регистрации.
 * props:
 *  - onAuth(token, user) — успешная авторизация
 *  - initialError — сообщение об ошибке (например, пришло из URL после OAuth)
 */
export default function AuthPage({ startDemo, onAuth, initialError }) {
  const [mode, setMode] = useState("login"); // 'login' | 'register'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [company, setCompany] = useState(""),
    [invite, setInvite] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState(initialError || "");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError("");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Введите корректный email");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть не короче 6 символов");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/auth/${mode === "login" ? "login" : "register"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "login"
              ? { email, password }
              : {
                  email,
                  password,
                  company,
                  invite: invite.trim(),
                  name: name.trim() || undefined,
                },
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.detail === "string"
            ? data.detail
            : "Что-то пошло не так. Попробуйте ещё раз.",
        );
        return;
      }
      onAuth(null, data.user);
    } catch {
      setError("Нет связи с сервером. Проверьте подключение.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-bg min-h-screen flex flex-col text-ink">
      <main className="login">
        <section className="poster">
          <Mark />
          <h1>
            От первого
            <br />
            сообщения
            <br />
            до доставки.
          </h1>
          <Hills />
        </section>
        <div className="access">
          <Mark />
          {/* карточка входа по центру экрана */}
          <div className="card p-6 md:p-7 shadow-[0_30px_80px_rgba(3,10,20,0.55)]">
            <h2 className="text-[20px] font-bold tracking-tight">
              {mode === "login"
                ? "Вход в MinimaCRM"
                : "Регистрация в MinimaCRM"}
            </h2>
            <p className="text-[12.5px] text-ink-dim mt-1">
              {mode === "login"
                ? "Рады видеть снова! Войдите, чтобы продолжить."
                : "Создайте аккаунт — это займёт меньше минуты."}
            </p>

            {/* соцкнопки */}
            <div className="mt-5 space-y-2.5">
              <a
                href="/auth/google/login"
                className="w-full h-[46px] flex items-center justify-center gap-3 rounded-xl border border-line bg-surface-2 hover:bg-surface-3 hover:border-[#4285F4]/50 transition text-[13.5px] font-semibold"
              >
                <svg viewBox="0 0 48 48" className="w-[18px] h-[18px]">
                  <path
                    fill="#FFC107"
                    d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
                  />
                  <path
                    fill="#FF3D00"
                    d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                  />
                  <path
                    fill="#4CAF50"
                    d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
                  />
                  <path
                    fill="#1976D2"
                    d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
                  />
                </svg>
                Продолжить с Google
              </a>
              <a
                href="/auth/vk/login"
                className="w-full h-[46px] flex items-center justify-center gap-3 rounded-xl border border-line bg-surface-2 hover:bg-surface-3 hover:border-[#0077FF]/50 transition text-[13.5px] font-semibold"
              >
                <svg viewBox="0 0 48 48" className="w-[18px] h-[18px]">
                  <rect width="48" height="48" rx="10" fill="#0077FF" />
                  <path
                    fill="#fff"
                    d="M25.5 34.5c-10.4 0-16.3-7.1-16.5-18.9h5.2c.2 8.6 4 12.3 7 13V15.6h4.9v7.9c3-.3 6.1-3.7 7.1-7.9h4.9c-.8 5.2-4.2 8.6-6.6 10.1 2.4 1.2 6.3 4.2 7.7 8.8h-5.4c-1.1-3.5-3.9-6.2-7.7-6.6v6.6h-.6z"
                  />
                </svg>
                Продолжить с VK
              </a>
            </div>

            {/* разделитель */}
            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-[1px] bg-line-soft" />
              <span className="text-[11px] text-ink-dim">или по email</span>
              <div className="flex-1 h-[1px] bg-line-soft" />
            </div>

            {/* форма */}
            <form onSubmit={submit} className="space-y-3">
              {mode === "register" && (
                <>
                  <input
                    className="field"
                    placeholder="Название новой компании"
                    disabled={!!invite.trim()}
                    maxLength={160}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                  <input
                    className="field"
                    aria-label="Код приглашения (если есть)"
                    placeholder="Код приглашения (если есть)"
                    value={invite}
                    onChange={(e) => setInvite(e.target.value)}
                  />
                  <p className="text-xs text-ink-soft">
                    Чтобы создать свою компанию, оставьте поле приглашения пустым.
                  </p>
                </>
              )}
              {mode === "register" && (
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ваше имя"
                  className="field"
                  autoComplete="name"
                />
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="field"
                autoComplete="email"
                required
              />
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register"
                      ? "Придумайте пароль (от 6 символов)"
                      : "Пароль"
                  }
                  className="field pr-11"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-ink-dim hover:text-ink hover:bg-surface-3 transition"
                  title={showPassword ? "Скрыть пароль" : "Показать пароль"}
                >
                  {showPassword ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      className="w-4 h-4"
                    >
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      className="w-4 h-4"
                    >
                      <path d="M17.9 17.9A10.5 10.5 0 0 1 12 19c-6.5 0-10-7-10-7a18.4 18.4 0 0 1 4.4-5.2M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.4 3.3M3 3l18 18" />
                    </svg>
                  )}
                </button>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/25 text-[12px] text-[#FF9E9E] leading-snug">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-[46px] gradient-brand text-white font-bold text-[14px] rounded-xl shadow-[0_8px_24px_rgba(14,143,224,0.35)] hover:opacity-95 transition disabled:opacity-60"
              >
                {loading
                  ? "Подождите…"
                  : mode === "login"
                    ? "Войти"
                    : "Создать аккаунт"}
              </button>
            </form>

            <div className="text-center text-[12.5px] text-ink-dim mt-4">
              {mode === "login" ? (
                <>
                  Нет аккаунта?{" "}
                  <button
                    onClick={() => {
                      setMode("register");
                      setError("");
                    }}
                    className="font-bold text-brand hover:underline"
                  >
                    Зарегистрироваться
                  </button>
                </>
              ) : (
                <>
                  Уже есть аккаунт?{" "}
                  <button
                    onClick={() => {
                      setMode("login");
                      setError("");
                    }}
                    className="font-bold text-brand hover:underline"
                  >
                    Войти
                  </button>
                </>
              )}
            </div>

            <button className="try" onClick={startDemo} type="button">
              Открыть демоверсию →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

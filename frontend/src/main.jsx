import "@fontsource/open-sans/400.css";
import "@fontsource/open-sans/500.css";
import "@fontsource/open-sans/600.css";
import "@fontsource/open-sans/700.css";
import "./index.css";
import "./minima.css";
import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import AuthPage from "./AuthPage.jsx";

function Entry() {
  const [demo, setDemo] = useState(
    location.hash === "#demo" || location.protocol === "file:",
  );
  if (demo)
    return (
      <App
        demo
        user={{ name: "Анна Миронова", email: "Деморежим" }}
        onLogout={() => {
          location.hash = "";
          setDemo(false);
        }}
      />
    );
  return <AuthGate startDemo={() => setDemo(true)} />;
}

function AuthGate({ startDemo }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let alive = true;

    (async () => {
      const params = new URLSearchParams(window.location.search);
      const urlError = params.get("auth_error");
      if (urlError) {
        setAuthError(
          {
            google_denied: "Вход через Google отменён.",
            vk_denied: "Вход через VK отменён.",
          }[urlError] || "Не удалось войти через соцсеть. Попробуйте ещё раз.",
        );
        window.history.replaceState({}, "", window.location.pathname);
      }

      try {
        const res = await fetch("/auth/me");
        if (res.ok) {
          const profile = await res.json();
          if (alive) setUser(profile);
        }
      } catch {}
      if (alive) setBooting(false);
    })();

    return () => {
      alive = false;
    };
  }, []);

  const handleAuth = (_, u) => setUser(u);
  const handleLogout = async () => {
    try {
      await fetch("/auth/logout", { method: "POST" });
    } catch {}
    setUser(null);
  };

  if (booting) {
    return (
      <div className="app-bg min-h-screen flex flex-col items-center justify-center gap-4 text-ink">
        <svg
          width="44"
          height="44"
          viewBox="0 0 32 32"
          className="animate-pulse"
        >
          <defs>
            <linearGradient id="bootlogo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2FC7F7" />
              <stop offset="1" stopColor="#0B66C3" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="9" fill="url(#bootlogo)" />
          <path
            d="M9 21.5V13.2c0-2.6 2.1-4.7 4.7-4.7h4.6c2.6 0 4.7 2.1 4.7 4.7v8.3"
            fill="none"
            stroke="white"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <div className="text-[12.5px] text-ink-dim">Загружаем MinimaCRM…</div>
      </div>
    );
  }

  if (!user)
    return (
      <AuthPage
        startDemo={startDemo}
        onAuth={handleAuth}
        initialError={authError}
      />
    );
  return <App user={user} onLogout={handleLogout} />;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Entry />
  </React.StrictMode>,
);

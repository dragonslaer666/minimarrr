import { Studio, Copilot } from "./Studio";
import { createPortal } from "react-dom";
import React, { useState, useEffect } from "react";
import { Workspace } from "./Workspace";
import { sampleOrders } from "./demo";

// Пусто = запросы идут на тот же origin и проксируются Vite на FastAPI
const API_BASE_URL = import.meta.env.VITE_API_URL || "";

const COLUMNS = [
  { key: "new", title: "Новые", dot: "#5785dd" },
  { key: "processing", title: "В работе", dot: "#ce8a2d" },
  { key: "ready_to_ship", title: "К отправке", dot: "#8d70cb" },
  { key: "shipped", title: "В пути", dot: "#458ad2" },
  { key: "delivered", title: "Доставлено", dot: "#2354b6" },
];

const CHANNEL_META = {
  telegram: {
    label: "Telegram",
    text: "text-[#2379ad]",
    bg: "bg-[#2379ad]/10",
    border: "border-[#2379ad]/25",
    dot: "#2379ad",
  },
  instagram: {
    label: "Instagram",
    text: "text-[#b54e76]",
    bg: "bg-[#b54e76]/10",
    border: "border-[#b54e76]/25",
    dot: "#b54e76",
  },
  whatsapp: {
    label: "WhatsApp",
    text: "text-[#3461ab]",
    bg: "bg-[#3461ab]/10",
    border: "border-[#3461ab]/25",
    dot: "#3461ab",
  },
  web: {
    label: "Web",
    text: "text-ink-soft",
    bg: "bg-white/5",
    border: "border-white/10",
    dot: "#9DB0C6",
  },
};

const NAV_ITEMS = [
  { key: "kanban", label: "Заказы", icon: KanbanIcon },
  { key: "chat", label: "Диалоги", icon: ChatIcon },
  { key: "settings", label: "Интеграции", icon: GearIcon },
];

function KanbanIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      {...props}
    >
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="13" rx="1.5" />
    </svg>
  );
}
function ChatIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.3 9.3 0 0 1-3.4-.6L3 21l1.7-4.6A8.3 8.3 0 0 1 3.6 11.5a8.4 8.4 0 0 1 8.4-8.4h.5a8.4 8.4 0 0 1 8.5 8.4Z" />
    </svg>
  );
}
function GearIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z" />
    </svg>
  );
}
function SearchIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      {...props}
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.4-3.4" />
    </svg>
  );
}
function SendIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="m21.5 2.5-10 10M21.5 2.5l-6.8 19-3.2-9-9-3.2 19-6.8Z" />
    </svg>
  );
}
function BotIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 8V4M9 4h6M9 14v1.5M15 14v1.5M2 13v3M22 13v3" />
    </svg>
  );
}
function TrashIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}
function Avatar({ name, size = 34, channel, src }) {
  const palette = [
    "#458ad2",
    "#8d70cb",
    "#3461ab",
    "#ce8a2d",
    "#b54e76",
    "#4DA3FF",
  ];
  const hash = (name || "?").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const color = palette[hash % palette.length];
  const initials = (name || "?")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {src ? (
        <img
          src={src}
          alt={name || ""}
          referrerPolicy="no-referrer"
          className="w-full h-full rounded-full object-cover select-none"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <div
          className="w-full h-full rounded-full flex items-center justify-center font-semibold text-white select-none"
          style={{
            background: `linear-gradient(135deg, ${color}, ${color}99)`,
            fontSize: size * 0.38,
          }}
        >
          {initials}
        </div>
      )}
      {channel && CHANNEL_META[channel] && (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-[11px] h-[11px] rounded-full border-2 border-surface"
          style={{ background: CHANNEL_META[channel].dot }}
        />
      )}
    </div>
  );
}

function ChannelBadge({ channel }) {
  const meta = CHANNEL_META[channel] || CHANNEL_META.web;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.bg} ${meta.text} ${meta.border}`}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: meta.dot }}
      />
      {meta.label}
    </span>
  );
}

export default function App({ user, onLogout, demo = false }) {
  const [orders, setOrders] = useState(() => (demo ? sampleOrders() : []));
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [newMessageText, setNewMessageText] = useState("");
  const history = React.useRef({});
  const currentOrder = React.useRef(null);
  currentOrder.current = selectedOrder?.id;
  const pending = React.useRef(Promise.resolve());
  const revision = React.useRef(0);
  const fmt = (n) => Number(n || 0).toLocaleString("ru-RU");
  async function request(path, method = "GET", data) {
    const res = await fetch(API_BASE_URL + "/orders/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    return res;
  }
  async function refresh() {
    if (demo) return;
    const at = revision.current;
    try {
      await pending.current;
      const data = await (await request("")).json();
      if (at === revision.current && Array.isArray(data)) {
        setOrders(data);
        setError("");
      }
    } catch {
      setError("Не удалось загрузить заказы.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (selectedOrder || demo) return;
    refresh();
    const timer = setInterval(() => {
      if (!selectedOrder) refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [selectedOrder?.id]);
  useEffect(() => {
    function escape(e) {
      if (e.key === "Escape") {
        if (deleteTarget) setDeleteTarget(null);
        else setSelectedOrder(null);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [deleteTarget]);
  const id = selectedOrder?.id;
  useEffect(() => {
    let live = true;
    setMessages([]);
    setNewMessageText("");
    if (!id) return;
    if (demo) {
      const sample = selectedOrder.escalation_reason;
      const text = sample?.includes("дату")
        ? "Добрый день! Получится доставить заказ в пятницу после 16 часов?"
        : sample
          ? "Можно увидеть оттенок ткани при дневном свете?"
          : "Здравствуйте! Подскажите, пожалуйста, на каком этапе мой заказ?";
      setMessages(
        history.current[id] ||
          (selectedOrder.channel === "web"
            ? []
            : [
                {
                  id: 1,
                  text,
                  direction: "in",
                  created_at: selectedOrder.created_at,
                },
              ]),
      );
    } else
      request(id + "/messages")
        .then((r) => r.json())
        .then((data) => {
          if (live) setMessages(data);
        })
        .catch(() => {
          if (live) setError("Не удалось загрузить переписку.");
        });
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    if (!id || demo) return;
    let live = true;
    const timer = setInterval(async () => {
      try {
        const list = await (await request(id + "/messages")).json();
        if (live) setMessages(list);
      } catch {
        if (live) setError("Нет связи с чатом");
      }
    }, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, demo]);
  async function create(data) {
    const order = demo
      ? {
          ...data,
          id: Math.max(1048, ...orders.map((o) => o.id)) + 1,
          status: "new",
          channel: "web",
          created_at: new Date().toISOString(),
        }
      : await (await request("", "POST", data)).json();
    revision.current++;
    setOrders((list) => [order, ...list.filter((o) => o.id !== order.id)]);
  }
  function change(key, patch) {
    const update = (o) => (o?.id === key ? { ...o, ...patch } : o);
    setOrders((list) => list.map(update));
    setSelectedOrder(update);
    if (demo) return;
    revision.current++;
    pending.current = pending.current
      .then(() => request(key + "/status", "PATCH", patch))
      .catch(() =>
        setError(
          "Изменения не сохранены. Закройте карточку и обновите данные.",
        ),
      );
  }
  const handleUpdateOrderField = (field, value) =>
    change(id, { [field]: value });
  const handleToggleAI = () =>
    change(id, {
      is_ai_active: !selectedOrder.is_ai_active,
      ...(!selectedOrder.is_ai_active
        ? { needs_manager_attention: false }
        : {}),
    });
  async function confirmDelete() {
    setDeleting(true);
    try {
      if (!demo) {
        await pending.current;
        await request(deleteTarget.id, "DELETE");
      }
      revision.current++;
      setOrders((list) => list.filter((o) => o.id !== deleteTarget.id));
      delete history.current[deleteTarget.id];
      setSelectedOrder(null);
      setDeleteTarget(null);
    } catch {
      setError("Не удалось удалить заказ.");
    } finally {
      setDeleting(false);
    }
  }
  async function handleSendMessage(e) {
    e.preventDefault();
    if (sending || !newMessageText.trim()) return;
    setSending(true);
    try {
      const text = newMessageText.trim();
      if (demo) {
        history.current[id] = [
          ...messages,
          {
            id: Date.now(),
            text,
            direction: "out",
            created_at: new Date().toISOString(),
          },
        ];
        setMessages(history.current[id]);
      } else {
        await request(id + "/send-message", "POST", { text });
        const sent = await (await request(id + "/messages")).json();
        if (currentOrder.current === id) setMessages(sent);
      }
      const replied = (o) =>
        o?.id === id
          ? { ...o, needs_manager_attention: false, is_ai_active: false }
          : o;
      setOrders((list) => list.map(replied));
      setSelectedOrder(replied);
      if (currentOrder.current === id) setNewMessageText("");
    } catch {
      setError("Не удалось отправить сообщение.");
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="app-bg h-dvh flex flex-col text-ink overflow-hidden">
      <Studio
        orders={orders}
        user={user}
        demo={demo}
        logout={onLogout}
        open={setSelectedOrder}
        problem={error}
        removeError={() => setError("")}
        updateContact={(cid, v) =>
          setOrders((list) =>
            list.map((o) =>
              (o.client_id || o.id) === cid
                ? { ...o, client_name: v.name, phone: v.phone }
                : o,
            ),
          )
        }
        inject={({ name, text }, hot) => {
          const key = Math.max(1048, ...orders.map((o) => o.id)) + 1;
          const created_at = new Date().toISOString();
          history.current[key] = [
            { id: key, text, direction: "in", created_at },
          ];
          setOrders((list) => [
            {
              id: key,
              client_name: name,
              items_description: text,
              channel: "telegram",
              status: "new",
              created_at,
              total_amount: 0,
              needs_manager_attention: hot,
              is_ai_active: !hot,
              escalation_reason: hot ? "Нужен ответ менеджера" : "",
            },
            ...list,
          ]);
          return key;
        }}
      >
        <Workspace
          {...{
            orders,
            user,
            demo,
            loading,
            error,
            create,
            Avatar,
            SearchIcon,
          }}
          columns={COLUMNS}
          channels={CHANNEL_META}
          nav={NAV_ITEMS}
          logout={onLogout}
          open={setSelectedOrder}
          move={(key, status) => change(key, { status })}
          retry={refresh}
        />
      </Studio>
      {error && selectedOrder && (
        <button role="alert" className="toast" onClick={() => setError("")}>
          {error} ×
        </button>
      )}
      {/* ======= МОДАЛЬНОЕ ОКНО ЗАКАЗА ======= */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#050A13]/70 backdrop-blur-sm flex items-center justify-center p-4 fade-in"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="modal-in bg-surface border border-line rounded-2xl shadow-[0_30px_90px_rgba(0,0,0,0.6)] w-full max-w-[1000px] h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Шапка модалки */}
            <div className="px-5 py-3.5 border-b border-line-soft flex items-center gap-3 shrink-0 bg-surface-2/60">
              <Avatar
                name={selectedOrder.client_name}
                size={36}
                channel={selectedOrder.channel}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-bold text-[15px] truncate">
                    {selectedOrder.client_name}
                  </h2>
                  <ChannelBadge channel={selectedOrder.channel} />
                </div>
                <div className="text-[11px] text-ink-dim font-mono">
                  Заказ #{selectedOrder.id}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-[15px] font-bold">
                  {fmt(selectedOrder.total_amount)} ₽
                </span>
                <button
                  onClick={() => setDeleteTarget(selectedOrder)}
                  title="Удалить заказ"
                  className="ml-1 px-2.5 h-9 rounded-lg flex items-center gap-1.5 text-[12px] font-semibold text-ink-soft hover:text-[#FF8B8B] hover:bg-[#FF5C5C]/10 transition border border-transparent hover:border-[#FF5C5C]/30"
                >
                  <TrashIcon className="w-4 h-4" />
                  Удалить
                </button>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="icon-btn"
                  title="Закрыть"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="w-5 h-5"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0">
              {/* Левая часть: карточка заказа */}
              <div className="p-5 overflow-y-auto border-r border-line-soft space-y-4 min-h-0">
                {/* Блок ИИ / менеджер */}
                <div
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    selectedOrder.needs_manager_attention
                      ? "bg-[#FF5C5C]/[0.08] border-[#FF5C5C]/30"
                      : "bg-surface-2 border-line"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                        selectedOrder.is_ai_active
                          ? "bg-[#2FC7F7]/12 text-brand"
                          : "bg-[#6b93ec]/10 text-brand"
                      }`}
                    >
                      <BotIcon className="w-[19px] h-[19px]" />
                    </div>
                    <div>
                      <div className="font-bold text-[13px]">
                        {selectedOrder.is_ai_active
                          ? "Автоквалификация"
                          : "Диалог ведёт менеджер"}
                      </div>
                      <div className="text-[11px] text-ink-dim">
                        {selectedOrder.needs_manager_attention
                          ? "Требуется вмешательство"
                          : "Настройки диалога"}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleToggleAI}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-bold transition ${
                      selectedOrder.is_ai_active
                        ? "bg-[#F5A623]/15 text-[#885212] border border-[#F5A623]/35 hover:bg-[#F5A623]/25"
                        : "gradient-brand text-white hover:opacity-95"
                    }`}
                  >
                    {selectedOrder.is_ai_active
                      ? "Перехватить диалог"
                      : "Вернуть агенту"}
                  </button>
                </div>

                {selectedOrder.needs_manager_attention &&
                  selectedOrder.escalation_reason && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/25 text-[12px] text-[#a33636] leading-snug">
                      <b>Причина вызова менеджера:</b>{" "}
                      {selectedOrder.escalation_reason}
                    </div>
                  )}

                {/* Поля */}
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-ink-dim mb-1.5">
                    Этап заказа
                  </label>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) =>
                      handleUpdateOrderField("status", e.target.value)
                    }
                    className="field font-semibold appearance-none cursor-pointer"
                    style={{
                      backgroundImage:
                        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239DB0C6' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "right 12px center",
                    }}
                  >
                    {COLUMNS.map((c) => (
                      <option
                        key={c.key}
                        value={c.key}
                        className="bg-surface-2"
                      >
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-ink-dim mb-1.5">
                    Состав заказа
                  </label>
                  <textarea
                    rows={2}
                    value={selectedOrder.items_description || ""}
                    onChange={(e) =>
                      handleUpdateOrderField(
                        "items_description",
                        e.target.value,
                      )
                    }
                    className="field resize-none leading-snug"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-ink-dim mb-1.5">
                    Адрес доставки
                  </label>
                  <input
                    type="text"
                    value={selectedOrder.delivery_address || ""}
                    onChange={(e) =>
                      handleUpdateOrderField("delivery_address", e.target.value)
                    }
                    placeholder="Не указан"
                    className="field"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-bold uppercase tracking-wider text-ink-dim mb-1.5">
                      Сумма, ₽
                    </label>
                    <input
                      type="number"
                      value={selectedOrder.total_amount || 0}
                      onChange={(e) =>
                        handleUpdateOrderField(
                          "total_amount",
                          Number(e.target.value),
                        )
                      }
                      className="field font-bold [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold uppercase tracking-wider text-ink-dim mb-1.5">
                      Трек-номер
                    </label>
                    <input
                      type="text"
                      value={selectedOrder.tracking_number || ""}
                      onChange={(e) =>
                        handleUpdateOrderField(
                          "tracking_number",
                          e.target.value,
                        )
                      }
                      placeholder="—"
                      className="field font-mono !text-[12.5px]"
                    />
                  </div>
                </div>
              </div>

              {/* Правая часть: чат */}
              <div className="flex flex-col min-h-0 bg-surface-2/40">
                <div className="px-4 py-2.5 border-b border-line-soft flex items-center gap-2 shrink-0">
                  <ChatIcon className="w-4 h-4 text-ink-dim" />
                  <span className="text-[11.5px] font-bold text-ink-soft uppercase tracking-wider">
                    Переписка
                  </span>
                  <ChannelBadge channel={selectedOrder.channel} />
                </div>

                <div className="flex-1 p-4 overflow-y-auto space-y-2.5 min-h-0">
                  <Copilot
                    key={id}
                    order={selectedOrder}
                    messages={messages}
                    draft={setNewMessageText}
                    demo={demo}
                  />
                  {messages.length === 0 && (
                    <div className="text-center text-[12px] text-ink-dim mt-10">
                      Сообщений пока нет — напишите первым
                    </div>
                  )}
                  {messages.map((m) => {
                    const mine = m.direction === "out";
                    return (
                      <div
                        key={m.id}
                        className={`flex ${mine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[78%] px-3.5 py-2.5 text-[12.5px] leading-snug rounded-2xl ${
                            mine
                              ? "gradient-brand text-white rounded-br-md shadow-[0_4px_16px_rgba(14,143,224,0.25)]"
                              : "bg-surface-3 text-ink rounded-bl-md border border-line"
                          }`}
                        >
                          {m.text}
                          <div
                            className={`text-[9.5px] mt-1 ${mine ? "text-white/60" : "text-ink-dim"}`}
                          >
                            {m.created_at
                              ? new Date(m.created_at).toLocaleString("ru-RU", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-line-soft bg-surface shrink-0 flex gap-2"
                >
                  <input
                    type="text"
                    disabled={!demo && selectedOrder.channel === "web"}
                    placeholder={
                      demo
                        ? "Сообщение в деморежиме"
                        : selectedOrder.channel === "web"
                          ? "Нет подключённого канала"
                          : "Написать клиенту…"
                    }
                    value={newMessageText}
                    onChange={(e) => setNewMessageText(e.target.value)}
                    className="field flex-1"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending || (!demo && selectedOrder.channel === "web")
                    }
                    className="gradient-brand text-white px-4 rounded-xl font-bold text-[13px] flex items-center gap-2 shadow-[0_6px_20px_rgba(14,143,224,0.3)] hover:opacity-95 transition disabled:opacity-60 shrink-0"
                  >
                    <SendIcon className="w-4 h-4" />
                    <span className="hidden sm:inline">Отправить</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======= ДИАЛОГ ПОДТВЕРЖДЕНИЯ УДАЛЕНИЯ ======= */}
      {deleteTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#050A13]/70 backdrop-blur-sm flex items-center justify-center p-4 fade-in"
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <div
              className="modal-in bg-surface border border-line rounded-2xl shadow-[0_30px_90px_rgba(0,0,0,0.65)] w-full max-w-[420px] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#FF5C5C]/12 border border-[#FF5C5C]/25 flex items-center justify-center text-[#FF8B8B] shrink-0">
                    <TrashIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-[15px] leading-tight">
                      Удалить заказ #{deleteTarget.id}?
                    </h3>
                    <p className="text-[12.5px] text-ink-dim mt-1.5 leading-relaxed">
                      <b className="text-ink-soft">
                        {deleteTarget.client_name}
                      </b>{" "}
                      — {deleteTarget.items_description || "без описания"}.
                      Заказ будет удалён с канбан-доски без возможности
                      восстановления.
                    </p>
                  </div>
                </div>
              </div>
              <div className="px-5 py-3.5 bg-surface-2/60 border-t border-line-soft flex items-center justify-end gap-2">
                <button
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  className="px-4 py-2 rounded-xl text-[12.5px] font-semibold text-ink-soft hover:bg-surface-2 hover:text-ink transition disabled:opacity-50"
                >
                  Отмена
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={deleting}
                  className="px-4 py-2 rounded-xl text-[12.5px] font-bold text-white bg-[#E5484D] hover:bg-[#F2555A] shadow-[0_6px_18px_rgba(229,72,77,0.35)] transition disabled:opacity-60 flex items-center gap-2"
                >
                  {deleting ? "Удаляем…" : "Удалить заказ"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

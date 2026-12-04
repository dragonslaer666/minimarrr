import React, { useState, useRef, useEffect } from "react";

export function Mark() {
  return (
    <span className="word">
      <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="11" fill="#2055c8" />
        <path
          d="M7 25V14q0-3 3-3t3 3v8q0 3 3 3t3-3v-8q0-3 3-3t3 3v11"
          fill="none"
          stroke="#e4f3ff"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="29" cy="9" r="2.3" fill="#ffb786" />
      </svg>
      Minima<span>CRM</span>
    </span>
  );
}
export function Hills() {
  return (
    <svg
      className="hills"
      viewBox="0 0 600 280"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <circle cx="410" cy="104" r="65" fill="#ffbf89" />
      <path fill="#bbd6f7" d="M0 145Q125 25 266 134T600 68V280H0Z" />
      <path fill="#7ca9dd" d="M0 110C215 92 245 280 600 82V280H0Z" />
      <path fill="#4678ba" d="M0 245Q142 128 293 191T600 132V280H0Z" />
      <path fill="#2055c8" d="M0 182Q152 169 260 243T600 172V280H0Z" />
      <path
        fill="#f0f7ff"
        d="M350 159Q520 168 377 191T380 280H248Q208 217 357 190T350 159"
      />
      {[70, 100, 126, 490, 520, 543].map((x, i) => (
        <g
          key={x}
          transform={"translate(" + x + " " + (195 + (i % 3) * 10) + ")"}
        >
          <path d="M0 12V-60" stroke="#142f67" strokeWidth="4" />
          <ellipse
            cy="-53"
            rx={10 + (i % 3)}
            ry={38 - (i % 3) * 6}
            fill="#142f67"
          />
        </g>
      ))}
      <path
        d="M220 58q9-3 15 6 4-10 15-11m10-16q7-2 11 5 4-8 11-8"
        stroke="#2055c8"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
const money = (n) => Number(n || 0).toLocaleString("ru-RU") + " ₽";
const sum = (rows) => rows.reduce((a, o) => a + Number(o.total_amount || 0), 0);
const date = (d) =>
  d
    ? new Date(d).toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
      })
    : "";
export function Workspace({
  orders,
  columns,
  channels,
  open,
  move,
  create,
  user,
  logout,
  demo,
  loading,
  error,
  retry,
  nav,
  Avatar,
  SearchIcon,
}) {
  const [tab, setTab] = useState("kanban"),
    [view, setView] = useState("board");
  const [query, setQuery] = useState(""),
    [channel, setChannel] = useState(""),
    [status, setStatus] = useState("");
  const [urgent, setUrgent] = useState(false),
    [over, setOver] = useState("");
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  const dialog = useRef(),
    search = useRef();
  useEffect(() => {
    function key(e) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "k" &&
        search.current &&
        !document.querySelector(".modal-in,dialog[open]")
      ) {
        e.preventDefault();
        search.current.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const rows = orders.filter(
    (o) =>
      (!channel || o.channel === channel) &&
      (!urgent || o.needs_manager_attention) &&
      (!status || status === o.status) &&
      [
        o.client_name,
        o.items_description,
        o.tracking_number,
        o.delivery_address,
        "#" + o.id,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const reset = () => {
    setQuery("");
    setStatus("");
    setChannel("");
    setUrgent(false);
  };
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      data = Object.fromEntries(new FormData(form));
    if (!data.client_name.trim() || !data.items_description.trim()) {
      setFailure("Укажите имя и состав заказа.");
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      await create({ ...data, total_amount: Number(data.total_amount) });
      reset();
      form.reset();
      dialog.current.close();
    } catch {
      setFailure(
        "Не удалось сохранить заказ. Проверьте соединение и попробуйте ещё раз.",
      );
    } finally {
      setBusy(false);
    }
  }
  const attention = orders.filter((o) => o.needs_manager_attention).length;
  return (
    <>
      <main className="desk">
        <>
          <section className="heading">
            <div>
              <h1>
                {tab === "chat" ? "Диалоги" : "Заказы"} <sup>{rows.length}</sup>
              </h1>
              <p>
                {tab === "chat"
                  ? "Выберите заказ, чтобы открыть переписку"
                  : rows.filter((o) => o.status !== "delivered").length +
                    " в работе · " +
                    money(sum(rows)) +
                    " всего"}
              </p>
            </div>
            {tab !== "chat" && (
              <button
                className="primary"
                onClick={() => {
                  setFailure("");
                  dialog.current.showModal();
                }}
              >
                <span>＋</span> Новый заказ
              </button>
            )}
          </section>
          <section className="tools">
            <label className="find">
              <SearchIcon className="size-4" />
              <input
                type="search"
                ref={search}
                placeholder="Клиент, товар или номер"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>Ctrl K</kbd>
            </label>
            <select
              aria-label="Канал"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="">Все каналы</option>
              {Object.entries(channels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Этап"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Все этапы</option>
              {columns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              className="attention"
              aria-pressed={urgent}
              onClick={() => setUrgent(!urgent)}
            >
              Нужен ответ <b>{attention}</b>
            </button>
            {tab !== "chat" && (
              <div className="views">
                {["board", "list"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    >
                      <path
                        d={
                          i ? "M2 3h12M2 8h12M2 13h12" : "M3 3v10M8 3v6M13 3v8"
                        }
                      />
                    </svg>
                    {i ? "Список" : "Доска"}
                  </button>
                ))}
              </div>
            )}
          </section>
          {error && (
            <div role="alert" className="issue">
              {error} <button onClick={retry}>Обновить</button>
            </div>
          )}
          {!rows.length ? (
            <section className="empty">
              <h2>
                {loading
                  ? "Загружаем заказы…"
                  : error
                    ? "Нет данных"
                    : orders.length
                      ? "Ничего не найдено"
                      : "Здесь появятся заказы"}
              </h2>
              {orders.length > 0 && (
                <button onClick={reset}>Сбросить фильтры</button>
              )}
              <Hills />
            </section>
          ) : view === "list" || tab === "chat" ? (
            <div className="orderlist">
              {rows.map((o) => (
                <button key={o.id} onClick={() => open(o)}>
                  <Avatar name={o.client_name} />
                  <b>{o.client_name}</b>
                  <span>
                    #{o.id} · {o.items_description}
                  </span>
                  <span>{channels[o.channel]?.label}</span>
                  <span>{columns.find((c) => c.key === o.status)?.title}</span>
                  <strong>{money(o.total_amount)}</strong>
                </button>
              ))}
            </div>
          ) : (
            <section className="lanes">
              {columns
                .filter((c) => !status || status === c.key)
                .map((c) => {
                  const group = rows.filter((o) => o.status === c.key);
                  return (
                    <section
                      key={c.key}
                      className={"lane " + (over === c.key ? "over" : "")}
                      style={{ "--tone": c.dot }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setOver(c.key);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setOver("");
                        const id = Number(e.dataTransfer.getData("text/plain"));
                        if (rows.some((o) => o.id === id && o.status !== c.key))
                          move(id, c.key);
                      }}
                    >
                      <h2>
                        <i />
                        {c.title}
                        <small>{group.length}</small>
                      </h2>
                      <p>{money(sum(group))}</p>
                      <div className="stack">
                        {group.map((o) => (
                          <button
                            key={o.id}
                            className="ticket"
                            draggable
                            onDragEnd={() => setOver("")}
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", String(o.id))
                            }
                            onClick={() => open(o)}
                          >
                            <div className="meta">
                              <span>#{o.id}</span>
                              <time>{date(o.created_at)}</time>
                            </div>
                            <div className="who">
                              <Avatar name={o.client_name} size={32} />
                              <b>{o.client_name}</b>
                            </div>
                            <p>{o.items_description || "Без описания"}</p>
                            {o.needs_manager_attention && (
                              <em>{o.escalation_reason || "Нужен ответ"}</em>
                            )}
                            {o.tracking_number && (
                              <code>{o.tracking_number}</code>
                            )}
                            <footer>
                              <strong>{money(o.total_amount)}</strong>
                              <span data-channel={o.channel}>
                                {channels[o.channel]?.label || "Web"}
                              </span>
                            </footer>
                          </button>
                        ))}
                        {!group.length && (
                          <div className="drop">Нет заказов</div>
                        )}
                      </div>
                    </section>
                  );
                })}
            </section>
          )}
        </>
      </main>
      <dialog ref={dialog} onCancel={(e) => busy && e.preventDefault()}>
        <form onSubmit={submit}>
          <h2>Новый заказ</h2>
          <label>
            Имя клиента
            <input
              name="client_name"
              required
              maxLength="150"
              className="field"
              placeholder="Имя и фамилия"
            />
          </label>
          <label>
            Состав заказа
            <textarea
              name="items_description"
              required
              className="field"
              rows="3"
            />
          </label>
          <label>
            Сумма, ₽
            <input
              type="number"
              min="0"
              max="99999999.99"
              step="0.01"
              name="total_amount"
              required
              className="field"
            />
          </label>
          <label>
            Адрес доставки
            <input
              name="delivery_address"
              className="field"
              placeholder="Можно указать позже"
            />
          </label>
          {failure && <p role="alert">{failure}</p>}
          <footer>
            <button
              disabled={busy}
              type="button"
              onClick={() => dialog.current.close()}
            >
              Отмена
            </button>
            <button className="primary" disabled={busy}>
              {busy ? "Сохраняем…" : "Создать заказ"}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}

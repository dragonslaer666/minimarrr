import Company from "./Company";
import React, { useEffect, useRef, useState } from "react";
import { Mark } from "./Workspace";
import {
  api,
  seed,
  model,
  rub,
  total,
  localTime,
  nowPlus,
  stages,
  insight,
} from "./sales";
import "./studio.css";

const pages = [
  "Обзор",
  "Сделки",
  "Клиенты",
  "Telegram Inbox",
  "Задачи",
  "Заказы",
  "Аналитика",
  "Автоматизация",
  "Настройки",
  "AI Assistant",
  "AI Agents",
  "Лиды",
];
const glyphs = [
  "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "M3 5h18l-7 8v6l-4 2v-8z",
  "M15 21v-2a6 6 0 00-12 0v2 M9 3a4 4 0 1 0 .01 0 M16 4a4 4 0 0 1 0 7 M18 14q4 1 4 7",
  "M2 10L22 3l-4 18-7-6-4 3v-5z M7 13l10-6-6 8",
  "M20 12v8H4V4h11 M9 10l3 3 9-9",
  "M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10",
  "M4 20V9m7 11V4m7 16v-7",
  "M14 2L4 14h7l-1 8 10-12h-7z",
  "M12 13a5 5 0 1 0-.01 0 M3 21a9 7 0 0 1 18 0",
];
glyphs.push(
  "M4 4h16v12H9l-5 4z M8 9h8 M8 12h5",
  "M4 7h16v13H4z M12 7V3 M8 12v2 M16 12v2",
  "M4 21v-3a6 6 0 0 1 12 0v3 M10 4a4 4 0 1 0 .01 0 M19 5v6 M16 8h6",
);
const tones = ["#9ac0fa", "#6394ea", "#326bd8", "#17449e", "#daa280"];
const dt = (t) =>
  localTime(t).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const localField = () => {
  const d = new Date(Date.now() + 3600000);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
function Owners({ team }) {
  return (
    <>
      <option value="">Не назначен</option>
      {team
        .filter((t) => t.role !== "pending")
        .map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
    </>
  );
}

export function Studio({
  orders,
  open,
  user,
  demo,
  logout,
  children,
  problem,
  inject,
  updateContact,
  removeError,
}) {
  const [page, go] = useState(0),
    [data, set] = useState(() => (demo ? seed(orders) : model)),
    [error, warn] = useState(""),
    [q, query] = useState(""),
    [filter, by] = useState(""),
    [focus, select] = useState(null),
    [tick, clock] = useState(Date.now());
  const dialog = useRef(),
    version = useRef(0),
    reminders = useRef(new Set());
  const { team, tasks, events, rules, role } = data;
  async function reload() {
    if (demo) return;
    const v = ++version.current;
    try {
      const d = await api();
      if (v === version.current) {
        set(d);
        warn("");
      }
    } catch (e) {
      if (v === version.current) warn(e.message);
    }
  }
  useEffect(() => {
    reload();
    const timer = setInterval(() => {
      clock(Date.now());
      reload();
    }, 30000);
    return () => clearInterval(timer);
  }, []);
  const rows = orders.map((o) => ({
    ...o,
    stage: o.status === "delivered" ? "won" : "lead",
    ...data.deals.find((d) => d.order_id === o.id),
    ...data.leads?.find((l) => l.order_id === o.id),
    ...data.contacts.find((c) => c.client_id === (o.client_id || o.id)),
  }));
  const find = (id) => rows.find((o) => o.id === id);
  const person = (id) => team.find((t) => t.id === id)?.name || "Не назначен";
  const todos = tasks
    .filter((t) => find(t.order_id) && !t.done)
    .sort((a, b) => localTime(a.due) - localTime(b.due));
  const due = todos.filter((t) => +localTime(t.due) <= tick);
  const [notice, notify] = useState(null);
  useEffect(() => {
    const next = due.find((t) => !reminders.current.has(t.id));
    if (notice && !due.some((t) => t.id === notice.id)) notify(null);
    if (next && !notice) {
      reminders.current.add(next.id);
      notify(next);
    }
  }, [tick, tasks, notice, orders]);
  const groups = Object.keys(stages).map((k) =>
    rows.filter((o) => o.stage === k),
  );
  const [leads, qualified, offers, won, lost] = groups,
    active = [...leads, ...qualified, ...offers];
  const forecast =
    total(leads) * 0.15 + total(qualified) * 0.4 + total(offers) * 0.7;
  const winRate =
    won.length + lost.length
      ? Math.round((100 * won.length) / (won.length + lost.length)) + "%"
      : "—";
  const clientRows = [
    ...new Map(
      [...rows].reverse().map((o) => [o.client_id || o.id, o]),
    ).values(),
  ].reverse();
  const filtered = (page === 2 ? clientRows : rows).filter(
    (o) =>
      (page !== 11 || o.category || o.stage === "lead") &&
      (page !== 3 || o.channel === "telegram") &&
      (!filter || filter === String(o.owner)) &&
      [o.client_name, o.company, o.phone, o.items_description, o.id]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const edit = (kind, o) => {
    select({ kind, o });
    dialog.current.showModal();
  };
  const goto = (i) => {
    go(i);
    query("");
    by("");
  };
  const [busy, wait] = useState(false);
  async function save(path, body, transform, method) {
    if (busy) return false;
    wait(true);
    warn("");
    version.current++;
    try {
      if (demo) set(transform);
      else {
        await api(path, body, method);
        await reload();
      }
      return true;
    } catch (e) {
      warn(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  function stage(o, patch) {
    const d = { stage: o.stage, owner: o.owner || null, ...patch };
    return save("/deal/" + o.id, d, (s) => ({
      ...s,
      deals: [
        { ...d, order_id: o.id },
        ...s.deals.filter((x) => x.order_id !== o.id),
      ],
      events: [
        {
          id: Date.now(),
          label: "Сделка · " + stages[d.stage],
          order_id: o.id,
          at: nowPlus(0),
        },
        ...s.events,
      ],
      tasks:
        d.stage === "offer" && o.stage !== "offer" && rules.follow
          ? [
              ...s.tasks,
              {
                id: Date.now(),
                order_id: o.id,
                owner: d.owner,
                title: "Уточнить решение по предложению",
                due: nowPlus(1440),
              },
            ]
          : s.tasks,
    }));
  }
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      v = Object.fromEntries(form),
      o = focus.o;
    let ok = false;
    if (focus.kind === "Задача") {
      const task = {
        ...v,
        order_id: +v.order_id,
        owner: +v.owner || null,
        due: new Date(v.due).toISOString(),
      };
      ok = await save(
        "/tasks",
        task,
        (s) => ({ ...s, tasks: [...s.tasks, { ...task, id: Date.now() }] }),
        "POST",
      );
    } else if (focus.kind === "Контакт") {
      const cid = o.client_id || o.id;
      ok = await save("/contact/" + o.id, v, (s) => ({
        ...s,
        contacts: [
          { client_id: cid, company: v.company },
          ...s.contacts.filter((c) => c.client_id !== cid),
        ],
      }));
      if (ok) updateContact(cid, v);
    } else {
      const hot =
        /оплат|беру|менеджер|готов купить|срочно/i.test(v.text) ||
        !rules.qualify;
      const id = inject(v, hot);
      const load = (t) => active.filter((o) => o.owner === t.id).length;
      const owner =
        team
          .filter((t) => t.role === "manager")
          .sort((a, b) => load(a) - load(b))[0]?.id || 1;
      const category = /возврат|проблем|ошибк/i.test(v.text)
        ? "поддержка"
        : hot || /цен|тариф|купить|стоим/i.test(v.text)
          ? "продажи"
          : "прочее";
      set((s) => ({
        ...s,
        leads: [
          { order_id: id, category, need: v.text, origin: "rules" },
          ...(s.leads || []),
        ],
        deals: [
          {
            order_id: id,
            owner,
            stage: hot && rules.qualify ? "qualified" : "lead",
          },
          ...s.deals,
        ],
        tasks: [
          {
            id,
            order_id: id,
            owner,
            title: hot ? "Ответить в Telegram" : "Уточнить потребности клиента",
            due: nowPlus(hot ? 15 : 60),
          },
          ...s.tasks,
        ],
        events: [
          {
            id,
            order_id: id,
            label: "Telegram · " + category + " · " + person(owner),
            at: nowPlus(0),
          },
          ...s.events,
        ],
      }));
      ok = true;
      goto(3);
    }
    if (ok) {
      dialog.current.close();
      select(null);
    }
  }
  const taskRow = (t) => (
    <div className="todoLine" key={t.id}>
      <input
        aria-label={t.title}
        type="checkbox"
        checked={!!t.done}
        disabled={busy}
        onChange={() =>
          save("/tasks/" + t.id, { done: !t.done }, (s) => ({
            ...s,
            tasks: s.tasks.map((x) =>
              x.id === t.id ? { ...t, done: !t.done } : x,
            ),
          }))
        }
      />
      <button onClick={() => open(find(t.order_id))}>
        <b>{t.title}</b>
        <small>
          {find(t.order_id)?.client_name} · {person(t.owner)}
        </small>
      </button>
      <time className={!t.done && +localTime(t.due) < tick ? "late" : ""}>
        {dt(t.due)}
      </time>
    </div>
  );
  const stats = (
    <div className="metrics">
      {[
        ["Выиграно", rub(total(won)), won.length + " сделок"],
        ["В работе", rub(total(active)), active.length + " сделок"],
        ["Доля побед", winRate, "Из закрытых сделок"],
        ["Просрочено", due.length, "Открытых задач · " + todos.length],
      ].map(([title, note, info], i) => (
        <button key={title} onClick={() => goto([6, 1, 6, 4][i])}>
          <span>{title}</span>
          <strong>{note}</strong>
          <small>{info}</small>
        </button>
      ))}
    </div>
  );
  const chart = (
    <article>
      <h2>Сделки по этапам</h2>
      {groups.map((g, i) => (
        <button className="stageLine" key={i} onClick={() => goto(1)}>
          <span>{Object.values(stages)[i]}</span>
          <i>
            <u
              style={{
                width:
                  (100 * g.length) /
                    Math.max(1, ...groups.map((x) => x.length)) +
                  "%",
                background: tones[i],
              }}
            />
          </i>
          <b>{g.length}</b>
          <span>{rub(total(g))}</span>
        </button>
      ))}
    </article>
  );
  return (
    <div className="studio">
      <aside>
        <Mark />
        <nav>
          {[0, 2, 11, 1, 5, 3, 9, 10, 7, 4, 6, 8].map((i) => {
            const p = pages[i];
            return (
              <button
                key={p}
                aria-current={page === i ? "page" : undefined}
                onClick={() => goto(i)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={glyphs[i]} />
                </svg>
                {p}
                {i === 4 && !!due.length && <b>{due.length}</b>}
              </button>
            );
          })}
        </nav>
        <div className="identity">
          <b>{user.name}</b>
          <small>
            {demo
              ? "Демоверсия"
              : role === "admin"
                ? "Администратор"
                : role === "manager"
                  ? "Менеджер"
                  : "Ожидает доступа"}
          </small>
          <button onClick={logout}>Выйти</button>
        </div>
      </aside>
      <div className="studioBody">
        <header className="crumb">
          <span>
            {data.organization || "MinimaCRM"}　 /　 {pages[page]}
          </span>
          <button onClick={() => goto(4)}>
            {due.length
              ? "Просрочено · " + due.length
              : "Задачи · " + todos.length}
          </button>
          <button onClick={logout}>{demo ? "Выйти из демо" : "Выйти"}</button>
        </header>
        {(error || problem) && (
          <button
            className="issue"
            onClick={() => {
              warn("");
              removeError();
            }}
          >
            {error || problem} ×
          </button>
        )}
        {notice && page !== 4 && due.some((t) => t.id === notice.id) && (
          <div role="status" className="remind">
            <button
              onClick={() => {
                goto(4);
                notify(null);
              }}
            >
              Срок прошёл · {notice.title} —{" "}
              {find(notice.order_id)?.client_name}
            </button>
            <button
              aria-label="Скрыть напоминание"
              onClick={() => notify(null)}
            >
              ×
            </button>
          </div>
        )}
        {page === 5 ? (
          children
        ) : (
          <div className="sheet">
            <div className="pageTitle">
              <h1>{page === 0 ? "Обзор продаж" : pages[page]}</h1>
              {page === 3 && demo ? (
                <button
                  className="primary"
                  onClick={() => edit("Входящее сообщение")}
                >
                  ＋ Входящее
                </button>
              ) : page === 4 ? (
                <button
                  className="primary"
                  disabled={!orders.length}
                  onClick={() => edit("Задача")}
                >
                  ＋ Задача
                </button>
              ) : (
                page < 4 && (
                  <button className="primary" onClick={() => goto(5)}>
                    Открыть заказы →
                  </button>
                )
              )}
            </div>
            {[8, 9, 10].includes(page) && (
              <Company
                key={page}
                {...{ page, data, demo, reload, rows, open, set }}
              />
            )}
            {page === 0 && (
              <>
                <div className="brief">
                  <div>
                    <b>✦　План на сегодня</b>
                    <p>
                      {due.length
                        ? "Сначала закройте просроченные задачи. "
                        : ""}
                      {rows.filter((o) => o.needs_manager_attention).length
                        ? "Ждут менеджера · " +
                          rows.filter((o) => o.needs_manager_attention).length
                        : "Нет запросов на передачу менеджеру"}
                      {offers.length
                        ? "　·　Предложений на " + rub(total(offers))
                        : ""}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      todos[0] ? open(find(todos[0].order_id)) : goto(1)
                    }
                  >
                    {todos[0] ? "К первой задаче" : "К сделкам"} ↗
                  </button>
                </div>
                {stats}
                <div className="twins">
                  {chart}
                  <article>
                    <h2>Ближайшие задачи</h2>
                    {todos.slice(0, 4).map(taskRow)}
                    {!todos.length && <p>Все задачи выполнены</p>}
                  </article>
                  <article>
                    <h2>Активность</h2>
                    {events
                      .filter((e) => find(e.order_id))
                      .slice(0, 5)
                      .map((e) => (
                        <button
                          className="eventLine"
                          key={e.id}
                          onClick={() => open(find(e.order_id))}
                        >
                          <span>
                            {e.label}
                            <small>{find(e.order_id).client_name}</small>
                          </span>
                          <time>{dt(e.at)}</time>
                        </button>
                      ))}
                    {!events.length && <p>Пока нет событий</p>}
                  </article>
                  <article>
                    <h2>Нужен менеджер</h2>
                    {rows
                      .filter((o) => o.needs_manager_attention)
                      .map((o) => (
                        <button
                          className="eventLine"
                          key={o.id}
                          onClick={() => open(o)}
                        >
                          <span>
                            {o.client_name}
                            <small>{o.escalation_reason}</small>
                          </span>
                          ↗
                        </button>
                      ))}
                    {!rows.some((o) => o.needs_manager_attention) && (
                      <p>Нет ожидающих диалогов</p>
                    )}
                  </article>
                </div>
              </>
            )}
            {[1, 2, 3, 11].includes(page) && (
              <>
                <div className="barTools">
                  <input
                    className="field"
                    placeholder="Поиск по имени, компании, телефону…"
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                  <select
                    aria-label="Ответственный"
                    className="field"
                    value={filter}
                    onChange={(e) => by(e.target.value)}
                  >
                    <option value="">Все менеджеры</option>
                    {team
                      .filter((t) => t.role !== "pending")
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </div>
                {page === 3 && (
                  <p className="hint">
                    {demo
                      ? "Смоделируйте входящее сообщение. Ответы остаются в этой вкладке."
                      : data.telegram
                        ? "Параметры бота заданы. Откройте диалог для ответа."
                        : "Для подключения бота укажите токен и секрет вебхука на сервере."}
                  </p>
                )}
                {!filtered.length && <article>Нет подходящих записей</article>}
                {page === 1 ? (
                  <div className="pipeline">
                    {Object.entries(stages).map(([k, title], i) => (
                      <section
                        key={k}
                        style={{ "--accent": tones[i] }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const o = find(+e.dataTransfer.getData("text/plain"));
                          if (o && o.stage !== k) stage(o, { stage: k });
                        }}
                      >
                        <h3>
                          {title} ·{" "}
                          {filtered.filter((o) => o.stage === k).length}
                        </h3>
                        {filtered
                          .filter((o) => o.stage === k)
                          .map((o) => (
                            <article
                              key={o.id}
                              draggable
                              onDragStart={(e) =>
                                e.dataTransfer.setData("text/plain", o.id)
                              }
                            >
                              <button onClick={() => open(o)}>
                                <b>{o.client_name}</b>
                                <small>{o.items_description}</small>
                                <strong>{rub(o.total_amount)}</strong>
                              </button>
                              <select
                                aria-label="Этап"
                                value={k}
                                onChange={(e) =>
                                  stage(o, { stage: e.target.value })
                                }
                              >
                                {Object.entries(stages).map(([k, l]) => (
                                  <option key={k} value={k}>
                                    {l}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="Назначить менеджера"
                                value={o.owner || ""}
                                onChange={(e) =>
                                  stage(o, { owner: +e.target.value || null })
                                }
                              >
                                <Owners team={team} />
                              </select>
                              <button onClick={() => edit("Задача", o)}>
                                ＋ Задача
                              </button>
                            </article>
                          ))}
                      </section>
                    ))}
                  </div>
                ) : (
                  filtered.map((o) => (
                    <article key={o.id} className="clientLine">
                      <button onClick={() => open(o)}>
                        <b>{o.client_name}</b>
                        <small>
                          {page === 3 || page === 11
                            ? [
                                o.category,
                                o.need || o.items_description,
                                person(o.owner),
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : [o.company, o.phone]
                                .filter(Boolean)
                                .join(" · ") || "Добавьте компанию и телефон"}
                        </small>
                      </button>
                      <span>
                        {page === 3 && o.needs_manager_attention
                          ? "Нужен ответ"
                          : stages[o.stage]}
                      </span>
                      <button onClick={() => edit("Задача", o)}>
                        ＋ Задача
                      </button>
                      <button
                        onClick={() =>
                          page === 2 ? edit("Контакт", o) : open(o)
                        }
                      >
                        {page === 2 ? "Изменить" : "Диалог →"}
                      </button>
                    </article>
                  ))
                )}
              </>
            )}
            {page === 4 && (
              <article>
                <h2>Открытые · {todos.length}</h2>
                {todos.map(taskRow)}
                {!todos.length && (
                  <p>
                    Нет открытых задач. Создайте задачу для существующей сделки.
                  </p>
                )}
                <h2>Выполненные</h2>
                {tasks.filter((t) => t.done && find(t.order_id)).map(taskRow)}
              </article>
            )}
            {page === 6 && (
              <>
                {stats}
                <div className="twins">
                  {chart}
                  <article>
                    <h2>Взвешенный прогноз</h2>
                    <strong className="forecast">{rub(forecast)}</strong>
                    <p>
                      Заявки × 15%, квалификация × 40%, предложения × 70%.
                      Оценка открытых сделок по фиксированным весам.
                    </p>
                    <p>
                      {offers.length
                        ? "Проверьте предложения без следующего шага · " +
                          offers.filter(
                            (o) => !todos.some((t) => t.order_id === o.id),
                          ).length
                        : "Пока нет открытых предложений."}
                    </p>
                  </article>
                </div>
                <article>
                  <h2>Результаты команды</h2>
                  {[
                    ...team.filter((t) => t.role !== "pending"),
                    { id: null, name: "Не назначен" },
                  ].map((t) => {
                    const all = rows.filter((o) => (o.owner || null) === t.id),
                      wins = all.filter((o) => o.stage === "won");
                    return (
                      <div className="eventLine" key={t.name + t.id}>
                        <b>{t.name}</b>
                        <span>
                          {all.length} сделок · {wins.length} побед ·{" "}
                          {rub(total(wins))}
                        </span>
                      </div>
                    );
                  })}
                </article>
              </>
            )}
            {page === 7 && (
              <article>
                <h2>Правила обработки</h2>
                {[
                  [
                    "qualify",
                    "Квалификация Telegram",
                    "Намерение купить или запрос человека → передача менеджеру. Остальные обращения остаются у менеджера при выключенном правиле.",
                  ],
                  [
                    "follow",
                    "Контроль предложения",
                    "Переход в «Предложение» → задача на следующий день.",
                  ],
                  [
                    "notify",
                    "Оповещения в Telegram",
                    demo
                      ? "Доступно на сервере с подключённым ботом."
                      : data.manager
                        ? "Передача диалога → уведомление менеджеру."
                        : "Задайте TELEGRAM_MANAGER_CHAT_ID на сервере.",
                  ],
                ].map(([k, label, info]) => (
                  <label key={k} className="eventLine">
                    <span>
                      <b>{label}</b>
                      <small>{info}</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={rules[k]}
                      disabled={
                        role !== "admin" ||
                        busy ||
                        (k === "notify" &&
                          (demo || !data.manager || !data.telegram))
                      }
                      onChange={() => {
                        const next = { ...rules, [k]: !rules[k] };
                        save("/rules", next, (s) => ({ ...s, rules: next }));
                      }}
                    />
                  </label>
                ))}
                <p>
                  {data.ai
                    ? "Модель настроена. Составление ответов доступно в карточке."
                    : "В карточке доступны локальные подсказки. Для генерации подключите модель на сервере."}
                </p>
              </article>
            )}
            {page === 8 && (
              <article>
                <h2>Участники и права</h2>
                {team.map((t) => (
                  <div className="eventLine" key={t.id}>
                    <span>
                      {t.name} · №{t.id}
                      <small>{t.email}</small>
                    </span>
                    <select
                      value={t.role}
                      disabled={
                        busy ||
                        role !== "admin" ||
                        t.id === (data.owner_id || 1) ||
                        t.id === user.id
                      }
                      onChange={(e) => {
                        const r = e.target.value;
                        save("/team/" + t.id, { role: r }, (s) => ({
                          ...s,
                          team: s.team.map((x) =>
                            x.id === t.id ? { ...x, role: r } : x,
                          ),
                        }));
                      }}
                    >
                      <option value="admin">Администратор</option>
                      <option value="manager">Менеджер</option>
                      <option value="pending">Без доступа</option>
                    </select>
                  </div>
                ))}
                <p>
                  Менеджеры работают с общими клиентами и сделками.
                  Администраторы также управляют правилами и доступом.
                </p>
              </article>
            )}
          </div>
        )}
      </div>
      <dialog ref={dialog} onCancel={() => select(null)}>
        {focus && (
          <form onSubmit={submit}>
            <h2>{focus.kind}</h2>
            {focus.kind === "Задача" ? (
              <>
                <label>
                  Сделка
                  <select
                    className="field"
                    name="order_id"
                    defaultValue={focus.o?.id}
                  >
                    {rows.map((o) => (
                      <option key={o.id} value={o.id}>
                        #{o.id} · {o.client_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Что сделать
                  <input
                    className="field"
                    required
                    maxLength="250"
                    name="title"
                  />
                </label>
                <label>
                  Срок
                  <input
                    name="due"
                    className="field"
                    type="datetime-local"
                    required
                    defaultValue={localField()}
                  />
                </label>
                <label>
                  Ответственный
                  <select
                    className="field"
                    name="owner"
                    defaultValue={focus.o?.owner || user.id || 1}
                  >
                    <Owners team={team} />
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Имя
                  <input
                    className="field"
                    name="name"
                    required
                    maxLength="150"
                    defaultValue={focus.o?.client_name}
                  />
                </label>
                {focus.o ? (
                  <>
                    <label>
                      Телефон
                      <input
                        name="phone"
                        className="field"
                        maxLength="30"
                        defaultValue={focus.o.phone}
                      />
                    </label>
                    <label>
                      Компания
                      <input
                        name="company"
                        maxLength="160"
                        className="field"
                        defaultValue={focus.o.company}
                      />
                    </label>
                  </>
                ) : (
                  <label>
                    Сообщение
                    <textarea
                      className="field"
                      required
                      name="text"
                      defaultValue="Готов купить, как оплатить?"
                    />
                  </label>
                )}
              </>
            )}
            {error && <p>{error}</p>}
            <footer>
              <button
                type="button"
                onClick={() => {
                  dialog.current.close();
                  select(null);
                }}
              >
                Отмена
              </button>
              <button className="primary" disabled={busy}>
                Сохранить
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </div>
  );
}

export function Copilot({ order, messages, draft, demo }) {
  const local = insight(order, messages);
  const [review, setReview] = useState(null);
  useEffect(() => {
    if (demo || !messages.length) return;
    let live = true;
    api("/review/" + order.id)
      .then((r) => {
        if (live) setReview(r?.message_id === messages.at(-1)?.id ? r : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [messages, order.id]);
  const [answer, show] = useState(""),
    [question, ask] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function run(prompt) {
    wait(true);
    warn("");
    try {
      show((await api("/ask/" + order.id, { question: prompt }, "POST")).text);
    } catch {
      warn("Модель недоступна. Можно воспользоваться шаблонами.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="copilot" open>
      <summary>✦ Помощник по сделке</summary>
      {review ? (
        <>
          <p>Анализ ИИ · {review.summary}</p>
          <button onClick={() => draft(review.draft)}>
            Вставить черновик ИИ
          </button>
        </>
      ) : (
        <p>По правилам · {local.summary}</p>
      )}
      <div>
        <button onClick={() => draft(local.draft)}>Черновик</button>
        <button onClick={() => draft(local.offer)}>Предложение</button>
        {!demo && (
          <button
            disabled={busy}
            onClick={() =>
              run(
                "Оцени интерес, возражения и вероятность покупки качественно, обоснуй и предложи следующий шаг. Если данных мало, скажи об этом.",
              )
            }
          >
            Анализ ИИ
          </button>
        )}
      </div>
      {!demo && (
        <div>
          <button
            disabled={busy}
            onClick={() =>
              run(
                "Предложи краткий ответ на последнее сообщение клиента с одним квалификационным вопросом. Только текст ответа.",
              )
            }
          >
            Ответ ИИ
          </button>
          <button
            disabled={busy}
            onClick={() =>
              run(
                "Составь персональное коммерческое предложение по этой сделке. Не выдумывай недостающие условия.",
              )
            }
          >
            КП с ИИ
          </button>
        </div>
      )}
      {!demo && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(question);
          }}
        >
          <input
            placeholder="Спросить о клиенте или подготовить ответ"
            value={question}
            required
            maxLength="1600"
            onChange={(e) => ask(e.target.value)}
          />
          <button disabled={busy}>{busy ? "…" : "↗"}</button>
        </form>
      )}
      {error && <p>{error}</p>}
      {answer && (
        <>
          <p>{answer}</p>
          <button onClick={() => draft(answer)}>Вставить в ответ</button>
        </>
      )}
    </details>
  );
}

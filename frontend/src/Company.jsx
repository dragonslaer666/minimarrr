import React, { useState } from "react";
import { api, rub, stages } from "./sales";

export default function Company({ page, data, demo, reload, rows, open, set }) {
  const [status, say] = useState(""),
    [busy, wait] = useState(false),
    [code, show] = useState(""),
    [answer, respond] = useState(""),
    [selected, pick] = useState("");
  const admin = data.role === "admin";
  const docs = data.documents || [];
  async function action(path, body, method = "POST") {
    say("");
    show("");
    wait(true);
    try {
      const result = await api(path, body, method);
      if (result.code) show(result.code);
      else if (result.text) respond(result.text);
      else say("Сохранено");
      await reload();
      return true;
    } catch (e) {
      say(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  async function ask(e) {
    e.preventDefault();
    const o = rows.find((o) => o.id === +selected) || rows[0];
    const question = new FormData(e.currentTarget).get("question");
    if (demo) {
      const hit = docs.find((d) =>
        question
          .toLowerCase()
          .split(/\s+/)
          .some(
            (w) => w.length > 3 && (d.title + d.body).toLowerCase().includes(w),
          ),
      );
      respond(
        hit
          ? hit.title + " · " + hit.body
          : [
              o.client_name,
              stages[o.stage],
              o.items_description,
              rub(o.total_amount),
              o.need,
            ]
              .filter(Boolean)
              .join(" · "),
      );
    } else await action("/ask/" + o.id, { question });
  }
  return (
    <div className="companyPanels">
      {page === 9 && (
        <>
          <article>
            <h2>Помощник по клиенту</h2>
            <p>
              {demo
                ? "В демо поиск работает по словам из базы знаний и данным карточки."
                : "Задайте вопрос по сделке, попросите составить предложение или разобрать переписку."}
            </p>
            {rows.length ? (
              <form onSubmit={ask}>
                <select
                  className="field"
                  aria-label="Сделка"
                  value={selected || rows[0].id}
                  onChange={(e) => {
                    pick(e.target.value);
                    respond("");
                  }}
                >
                  {rows.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} · {o.client_name}
                    </option>
                  ))}
                </select>
                <textarea
                  className="field"
                  name="question"
                  required
                  maxLength={1600}
                  placeholder="Что предложить этому клиенту?"
                />
                <button disabled={busy} className="primary">
                  {busy ? "Подготовка…" : "Спросить"}
                </button>
              </form>
            ) : (
              <p>Добавьте заказ для работы с помощником.</p>
            )}
            {answer && <p className="aiAnswer">{answer}</p>}
          </article>
          <article>
            <h2>База знаний</h2>
            {docs.map((d) => (
              <details key={d.id}>
                <summary>{d.title}</summary>
                <p>{d.body}</p>
                {admin && (
                  <button
                    onClick={() => {
                      if (confirm("Удалить документ?"))
                        demo
                          ? set((s) => ({
                              ...s,
                              documents: docs.filter((x) => x.id !== d.id),
                            }))
                          : action("/documents/" + d.id, {}, "DELETE");
                    }}
                  >
                    Удалить
                  </button>
                )}
              </details>
            ))}
            {admin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    v = Object.fromEntries(new FormData(form));
                  if (demo)
                    set((s) => ({
                      ...s,
                      documents: [...docs, { ...v, id: Date.now() }],
                    }));
                  if (demo || (await action("/documents", v))) form.reset();
                }}
              >
                <input
                  required
                  className="field"
                  name="title"
                  maxLength={160}
                  placeholder="Название материала"
                />
                <textarea
                  required
                  name="body"
                  className="field"
                  maxLength={12000}
                  placeholder="Условия, цены или ответы на частые вопросы"
                />
                <button className="primary" disabled={busy}>
                  Добавить материал
                </button>
              </form>
            )}
          </article>
        </>
      )}
      {page === 10 && (
        <>
          <article>
            <h2>Маршрутизация обращений</h2>
            {[
              ["Продажи", "Квалификация, потребность и черновик ответа"],
              ["Поддержка", "Запросы о проблемах, возвратах и ошибках"],
              ["Менеджер", "Подготовка ответов и предложений по запросу"],
              ["Аналитик", "Разбор переписки по запросу менеджера"],
            ].map(([title, info]) => (
              <div className="eventLine" key={title}>
                <span>
                  <b>{title}</b>
                  <small>{info}</small>
                </span>
              </div>
            ))}
            <p>
              {demo
                ? "Деморежим · локальные правила"
                : data.ai
                  ? "Модель настроена · " + data.model
                  : "Модель не подключена"}{" "}
              ·{" "}
              {data.auto && data.auto_allowed
                ? "Фоновый анализ включён"
                : "Без фонового анализа"}
            </p>
          </article>
          <article>
            <h2>Последние обращения</h2>
            {rows
              .filter((o) => o.category)
              .map((o) => (
                <button
                  key={o.id}
                  className="eventLine"
                  onClick={() => open(o)}
                >
                  <span>
                    {o.client_name}
                    <small>{o.need}</small>
                  </span>
                  {o.category} · {o.origin === "ai" ? "ИИ" : "правила"}
                </button>
              ))}
          </article>
        </>
      )}
      {page === 8 && (
        <>
          <article>
            <h2>{data.organization || "Моя компания"}</h2>
            {demo ? (
              <p>
                Демоверсия работает без внешних подключений. Приглашения и
                личные коды доступны после входа на сервере.
              </p>
            ) : (
              <>
                <p>
                  Отправьте команду с одноразовым кодом своему боту в личном
                  чате в течение 10 минут.
                </p>
                <div className="codeButtons">
                  <button
                    disabled={busy || !data.telegram}
                    onClick={() => action("/link", {})}
                  >
                    Код для Telegram
                  </button>
                  {data.connected && (
                    <button onClick={() => action("/link", {}, "DELETE")}>
                      Отключить мой чат
                    </button>
                  )}
                  {admin && (
                    <button
                      disabled={busy}
                      onClick={() => action("/invite", {})}
                    >
                      Пригласить сотрудника
                    </button>
                  )}
                </div>
                {code && (
                  <>
                    <pre>{code}</pre>
                    <p>
                      {code.startsWith("/link")
                        ? "Скопируйте строку целиком."
                        : "Код для регистрации одного сотрудника действует сутки. Выдача нового кода отменяет предыдущий."}
                    </p>
                  </>
                )}
              </>
            )}
            <p>
              Команды бота · /deals · /deal 42 · /stage 42 offer · /tasks ·
              /done 5 · /unlink
            </p>
          </article>
          {!demo && admin && (
            <article>
              <h2>Бот и модели</h2>
              <p>Вебхук компании</p>
              <pre>
                {location.origin}/webhooks/telegram/{data.hook}
              </pre>
              <form
                key={data.hook + data.model + data.limit}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget,
                    b = Object.fromEntries(new FormData(f));
                  b.auto = !!b.auto;
                  b.limit = +b.limit;
                  if (await action("/config", b, "PUT"))
                    f.querySelectorAll("[type=password]").forEach(
                      (x) => (x.value = ""),
                    );
                }}
              >
                {Object.entries({
                  bot: "Токен Telegram",
                  secret: "Секрет вебхука · 16–256 символов",
                  model: "Основная модель",
                  api_key: "API-ключ модели",
                  backup_model: "Резервная модель",
                  backup_key: "Ключ резервного провайдера",
                  limit: "Запросов в месяц",
                }).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      className="field"
                      type={
                        k === "limit"
                          ? "number"
                          : k.includes("model")
                            ? "text"
                            : "password"
                      }
                      min={0}
                      max={100000}
                      name={k}
                      autoComplete="off"
                      defaultValue={data[k] ?? ""}
                    />
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    name="auto"
                    defaultChecked={data.auto}
                    disabled={!data.auto_allowed}
                  />{" "}
                  Анализировать новые сообщения{" "}
                  {data.auto_allowed ? "" : "· отключено на сервере"}
                </label>
                <p>
                  Пустые поля паролей сохраняют прежние ключи. Для сброса всех
                  подключений используйте кнопку ниже.
                </p>
                <button className="primary" disabled={busy}>
                  Сохранить
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Удалить ключи бота и моделей и сменить адрес вебхука?",
                      )
                    )
                      action(
                        "/config",
                        { disconnect: true, limit: data.limit },
                        "PUT",
                      );
                  }}
                >
                  Сбросить подключения
                </button>
              </form>
            </article>
          )}
          {admin && !!data.audit?.length && (
            <article>
              <h2>Журнал событий</h2>
              {data.audit.map((a) => (
                <div key={a.id} className="eventLine">
                  <span>
                    {a.topic} {a.key ? "· №" + a.key : ""}
                    <small>
                      {a.at} UTC {a.actor ? "· сотрудник №" + a.actor : ""}
                    </small>
                  </span>
                  {a.state}
                </div>
              ))}
            </article>
          )}
        </>
      )}
      {status && (
        <button role="status" className="toast" onClick={() => say("")}>
          {status} ×
        </button>
      )}
    </div>
  );
}

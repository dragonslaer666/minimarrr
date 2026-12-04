export const stages = {
  lead: "Заявка",
  qualified: "Квалификация",
  offer: "Предложение",
  won: "Выиграно",
  lost: "Отказ",
};
export const nowPlus = (min) =>
  new Date(Date.now() + min * 60000).toISOString();
export const localTime = (value) =>
  new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : value + "Z");
export const rub = (n) => Math.round(n).toLocaleString("ru-RU") + " ₽";
export const total = (rows) =>
  rows.reduce((s, o) => s + Number(o.total_amount || 0), 0);
export const model = {
  team: [],
  tasks: [],
  deals: [],
  contacts: [],
  events: [],
  rules: { follow: true, notify: false, qualify: true },
};
export function seed(orders) {
  const names = ["Анна Миронова", "Максим Левин", "Дарья Ким"];
  return {
    ...model,
    role: "admin",
    organization: "Студия Minima",
    documents: [
      {
        id: 1,
        title: "Доставка",
        body: "Доставка по городу занимает 2–4 рабочих дня. Точный интервал согласует менеджер.",
      },
    ],
    leads: orders
      .filter((o) => o.channel === "telegram")
      .map((o) => ({
        order_id: o.id,
        category: "продажи",
        need: o.items_description,
        origin: "rules",
      })),
    team: names.map((name, i) => ({
      id: i + 1,
      name,
      role: i ? "manager" : "admin",
    })),
    deals: orders.map((o, i) => ({
      order_id: o.id,
      owner: (i % 3) + 1,
      stage: [
        "qualified",
        "offer",
        "offer",
        "won",
        "won",
        "lead",
        "qualified",
        "offer",
        "won",
        "won",
        "lead",
        "lost",
      ][i],
    })),
    contacts: [
      { client_id: 1048, company: "Студия «Форма»" },
      { client_id: 1047, company: "Бюро «Линия»" },
    ],
    tasks: [
      "Подтвердить дату доставки",
      "Обсудить предложение",
      "Проверить комплектацию",
      "Уточнить оттенок ткани",
    ].map((title, i) => ({
      title,
      id: i + 1,
      order_id: [1048, 1047, 1046, 1042][i],
      owner: (i % 3) + 1,
      due: nowPlus([-25, 45, 135, 1440][i]),
      done: false,
    })),
    events: [
      "Telegram · новая заявка",
      "Отправлено предложение",
      "Назначена встреча",
      "Сделка выиграна",
    ].map((label, i) => ({
      id: i,
      order_id: 1048 - i,
      label,
      at: nowPlus(-12 - i * 38),
    })),
  };
}
export async function api(path = "", data, method = "PUT") {
  const response = await fetch(
    "/orders/studio" + path,
    data === undefined
      ? {}
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: method === "DELETE" ? undefined : JSON.stringify(data),
        },
  );
  if (!response.ok)
    throw Error(
      response.status === 403
        ? "Доступ ограничен. Обратитесь к администратору."
        : "Действие не выполнено. Проверьте подключение и настройки сервера.",
    );
  return response.json();
}
export function insight(o, messages) {
  const text = messages
    .filter((m) => m.direction === "in")
    .slice(-5)
    .map((m) => m.text)
    .join(" ")
    .toLowerCase();
  const cost = /дорог|скидк|дешев|бюджет/.test(text),
    time = /достав|срок|когда|пятниц/.test(text),
    shade = /цвет|оттен|ткан/.test(text);
  const hot =
    /готов.{0,12}(купить|оплатить)|как оплатить|беру\b|оформляем/.test(text);
  const next = cost
    ? "Уточнить бюджет"
    : time
      ? "Согласовать срок доставки"
      : shade
        ? "Подобрать образцы"
        : "Уточнить потребности";
  const draft = cost
    ? "Какой бюджет вы планируете? Подберу варианты в этом диапазоне."
    : time
      ? "Подскажите, пожалуйста, город и удобное время доставки. Проверю доступные интервалы."
      : shade
        ? "Какой оттенок вам ближе? Могу подобрать несколько образцов для сравнения."
        : hot
          ? "Уточните, пожалуйста, количество и город доставки, чтобы я подготовила заказ."
          : "Что для вас важнее при выборе и к какому сроку нужен заказ?";
  return {
    next,
    draft: "Здравствуйте! " + draft,
    summary: !text
      ? "Пока нет входящих сообщений."
      : (hot ? "Высокий интерес. " : "") +
        (cost
          ? "Есть возражение по цене. "
          : time
            ? "Вопрос о доставке. "
            : shade
              ? "Клиент выбирает оттенок. "
              : "") +
        next +
        ".",
    offer:
      "Здравствуйте, " +
      o.client_name +
      "! Предлагаем " +
      o.items_description +
      " на сумму " +
      rub(o.total_amount) +
      ". Уточните, пожалуйста, количество и желаемый срок доставки.",
  };
}

export interface Mock {
  slug: string;
  title: string;
  states: ReadonlyArray<readonly [value: string, label: string]>;
}

export const mocks: Mock[] = [
  {
    slug: "landing",
    title: "Главный экран",
    states: [
      ["empty", "Пусто"],
      ["filled", "Введено"],
      ["loading", "Загрузка"],
      ["done", "Построен"],
      ["stale", "По копии"],
      ["error", "Ошибка"],
    ],
  },
  {
    slug: "states",
    title: "Сбои и загрузка",
    states: [
      ["missing", "Нет страницы"],
      ["repo", "Репозиторий не найден"],
      ["large", "Слишком большой"],
      ["server", "Сервер не отвечает"],
      ["crash", "Сбой приложения"],
      ["empty", "Нет коммитов"],
      ["loading", "Загрузка"],
    ],
  },
];

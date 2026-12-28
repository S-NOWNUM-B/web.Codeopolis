<h1 align="center">Чужой код и ассеты</h1>

Свой код Codeopolis распространяется по [MIT](LICENSE). Перечисленное ниже принадлежит другим авторам и остаётся под их лицензиями.

<h2 align="center">Код в репозитории</h2>

### Untitled UI React

Лицензия MIT, источник: <https://github.com/untitleduico/react>. Из кита взяты, частично с правками:

- `frontend/src/components/base/`
- `frontend/src/components/application/`
- `frontend/src/components/foundations/dot-icon.tsx`
- `frontend/src/styles/theme.css` и части `frontend/src/styles/globals.css`
- `frontend/src/utils/cx.ts` и `frontend/src/utils/is-react-component.ts`

Тесты в этих папках написаны в проекте и относятся к нему.

```text
MIT License

Copyright (c) 2025 Untitled UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Gradle Wrapper

`backend/gradlew`, `backend/gradlew.bat` и `backend/gradle/wrapper/gradle-wrapper.jar`: Gradle, Inc., лицензия [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

<h2 align="center">Зависимости, попадающие в сборку</h2>

Этих файлов нет в репозитории, они ставятся при сборке. Тот, кто раздаёт готовую сборку или образ, соблюдает и их условия. Названы те, чьи условия заметно отличаются от MIT, BSD и Apache-2.0; список не заменяет проверку лицензий при раздаче сборки.

### Шрифты

Обе гарнитуры под [SIL Open Font License 1.1](https://openfontlicense.org), полный текст лежит в пакетах `@fontsource-variable/*`.

- Inter: Copyright 2016 The Inter Project Authors (<https://github.com/rsms/inter>)
- Nunito: Copyright 2014 The Nunito Project Authors (<https://github.com/googlefonts/nunito>)

### Бэкенд и образы

- Logback: [EPL-2.0 или LGPL-2.1](https://logback.qos.ch/license.html)
- Jakarta Annotations: [EPL-2.0 или GPL-2.0 с Classpath Exception](https://github.com/jakartaee/common-annotations-api)
- Eclipse Temurin (Java в образе бэкенда): [GPL-2.0 с Classpath Exception](https://adoptium.net/docs/faq/)

### Иконки Untitled UI

Пакет `@untitledui/icons`, © 2025 Untitled UI, [условия](https://www.untitledui.com/license). Использовать значки в проектах можно; продавать, распространять их отдельно и делать из них свои наборы нельзя. Лицензия MIT этого репозитория на значки не распространяется.

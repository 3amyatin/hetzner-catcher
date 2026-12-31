/**
 * The texts the pages write, in English, German and Russian. A text is looked up by its English
 * wording, so the code and the tests stay readable; `Key` makes the compiler check that every
 * text a page or an answer uses is in the table. Notifications, log lines and the errors of the
 * validator and of the Hetzner API stay English: they are not in here.
 */

export const LANGS = ["en", "de", "ru"] as const;
export type Lang = (typeof LANGS)[number];

const TEXTS = {
  "0 tells each offer once per search.": {
    de: "0 meldet jedes Angebot einmal pro Suche.",
    ru: "0 — сообщать о каждом предложении один раз за поиск.",
  },
  "15 seconds: fast enough to win a free server, well within Hetzner's request limit": {
    de: "15 Sekunden: schnell genug für einen frei werdenden Server, deutlich unter Hetzners Anfragelimit",
    ru: "15 секунд: достаточно быстро, чтобы успеть к освободившемуся серверу, и с запасом в пределах лимита запросов Hetzner",
  },
  "A bot of your own writes to you; good when you live in Telegram anyway.": {
    de: "Ein eigener Bot schreibt dir; gut, wenn du ohnehin in Telegram bist.",
    ru: "Ваш собственный бот пишет вам; удобно, если вы и так живёте в Telegram.",
  },
  "A daily report while watching: still running, and what Hetzner offers now": {
    de: "Ein täglicher Bericht während der Beobachtung: läuft noch, und was Hetzner gerade anbietet",
    ru: "Ежедневный отчёт во время слежения: всё работает, и что Hetzner предлагает сейчас",
  },
  "A lowercase hostname, like web-2.": {
    de: "Ein Hostname in Kleinbuchstaben, etwa web-2.",
    ru: "Имя хоста строчными буквами, например web-2.",
  },
  "A number, or @channelname.": { de: "Eine Zahl oder @kanalname.", ru: "Число или @имяканала." },
  "A server that already exists in this project": {
    de: "Ein Server, den es in diesem Projekt schon gibt",
    ru: "Сервер, который уже есть в этом проекте",
  },
  "A server was bought: clear the result first.": {
    de: "Ein Server wurde gekauft: setze zuerst das Ergebnis zurück.",
    ru: "Сервер уже куплен: сначала сбросьте результат.",
  },
  "API token of your application": { de: "API-Token deiner Anwendung", ru: "API-токен вашего приложения" },
  "Access token of your ntfy account": {
    de: "Zugangstoken deines ntfy-Kontos",
    ru: "Токен доступа вашего аккаунта ntfy",
  },
  Add: { de: "Hinzufügen", ru: "Добавить" },
  "Add to catch list": { de: "Zur Beobachtungsliste", ru: "Добавить в список" },
  "Address of your topic": { de: "Adresse deines Topics", ru: "Адрес вашего топика" },
  "An order is running; try again in a minute.": {
    de: "Eine Bestellung läuft; versuch es in einer Minute nochmal.",
    ru: "Идёт заказ; попробуйте через минуту.",
  },
  "Available now": { de: "Jetzt verfügbar", ru: "Доступен сейчас" },
  "Available, but above your limit:": {
    de: "Verfügbar, aber über deinem Limit:",
    ru: "Доступен, но дороже вашего лимита:",
  },
  Back: { de: "Zurück", ru: "Назад" },
  Bought: { de: "Gekauft", ru: "Куплен" },
  "Bought servers": { de: "Gekaufte Server", ru: "Купленные серверы" },
  CPU: { de: "CPU", ru: "CPU" },
  "Catch list": { de: "Beobachtungsliste", ru: "В списке" },
  "Change limit": { de: "Limit ändern", ru: "Изменить лимит" },
  "Change the notifications": { de: "Benachrichtigungen ändern", ru: "Изменить уведомления" },
  "Chat id": { de: "Chat-ID", ru: "ID чата" },
  "Checked {polls} times, last {ago} ago.": {
    de: "{polls}-mal geprüft, zuletzt vor {ago}.",
    ru: "Проверено {polls} раз, последний раз {ago} назад.",
  },
  Checks: { de: "Prüfungen", ru: "Проверок" },
  "Checks and reports": { de: "Prüfungen und Berichte", ru: "Проверки и отчёты" },
  "Choose server types, a price limit and where to be told. Nothing is ordered by that.": {
    de: "Wähle Servertypen, ein Preislimit und wie du benachrichtigt wirst. Dadurch wird nichts bestellt.",
    ru: "Выберите типы серверов, лимит цены и куда присылать уведомления. Это ничего не заказывает.",
  },
  "Choose the server types you want, in the order you want them: 1 is tried first. The limit is the most you pay per month, net in {currency}; it starts at today's price.":
    {
      de: "Wähle die Servertypen, die du willst, in der Reihenfolge, in der du sie willst: 1 wird zuerst versucht. Das Limit ist das Höchste, was du pro Monat zahlst, netto in {currency}; es beginnt beim heutigen Preis.",
      ru: "Выберите нужные типы серверов в нужном порядке: 1 пробуется первым. Лимит — максимум, который вы платите в месяц, без НДС, в {currency}; сначала он равен сегодняшней цене.",
    },
  "Clear result": { de: "Ergebnis zurücksetzen", ru: "Сбросить результат" },
  "Clear selection": { de: "Auswahl leeren", ru: "Очистить выбор" },
  "Cleared. Ready for the next search.": {
    de: "Zurückgesetzt. Bereit für die nächste Suche.",
    ru: "Сброшено. Можно начинать новый поиск.",
  },
  "Cloud-init user data for the new server": {
    de: "Cloud-init-Benutzerdaten für den neuen Server",
    ru: "Пользовательские данные cloud-init для нового сервера",
  },
  "Cloudflare API token with the permission Email Sending: Edit": {
    de: "Cloudflare-API-Token mit der Berechtigung Email Sending: Edit",
    ru: "API-токен Cloudflare с правом Email Sending: Edit",
  },
  "Cloudflare account id": { de: "Cloudflare-Konto-ID", ru: "ID аккаунта Cloudflare" },
  Columns: { de: "Spalten", ru: "Колонки" },
  "Compare all servers, with filters": {
    de: "Alle Server vergleichen, mit Filtern",
    ru: "Сравнить все серверы, с фильтрами",
  },
  Continue: { de: "Weiter", ru: "Дальше" },
  "Copy the token and paste it here.": {
    de: "Kopiere den Token und füge ihn hier ein.",
    ru: "Скопируйте токен и вставьте его сюда.",
  },
  Cores: { de: "Kerne", ru: "Ядра" },
  "Cores at least": { de: "Kerne mindestens", ru: "Ядер не меньше" },
  "Create a bot with @BotFather": { de: "Bot mit @BotFather anlegen", ru: "Создать бота через @BotFather" },
  "Create action: {status}. Look at the server in the Hetzner Console.": {
    de: "Erstellung: {status}. Sieh dir den Server in der Hetzner Console an.",
    ru: "Создание: {status}. Проверьте сервер в Hetzner Console.",
  },
  "Create an application": { de: "Anwendung anlegen", ru: "Создать приложение" },
  Created: { de: "Erstellt", ru: "Создан" },
  "Delete settings": { de: "Einstellungen löschen", ru: "Удалить настройки" },
  Disk: { de: "Festplatte", ru: "Диск" },
  "E-mail, sent by Cloudflare": { de: "E-Mail, versandt über Cloudflare", ru: "E-mail через Cloudflare" },
  "Enter the Hetzner API token first.": {
    de: "Gib zuerst den Hetzner-API-Token ein.",
    ru: "Сначала введите API-токен Hetzner.",
  },
  "Enter the Hetzner token": { de: "Hetzner-Token eingeben", ru: "Ввести токен Hetzner" },
  Examples: { de: "Beispiele", ru: "Примеры" },
  "Find my chat": { de: "Meinen Chat finden", ru: "Найти мой чат" },
  "Finish the settings": { de: "Einstellungen abschließen", ru: "Завершите настройку" },
  "Fix these Worker secrets, then open this page again.": {
    de: "Korrigiere diese Worker-Secrets und öffne die Seite dann erneut.",
    ru: "Исправьте эти секреты Worker, затем откройте страницу снова.",
  },
  "For a record in your mailbox; it rarely wakes anybody.": {
    de: "Für einen Beleg im Postfach; es weckt selten jemanden.",
    ru: "Для записи в почтовом ящике; редко кого будит.",
  },
  "Free and without an account: install the app and subscribe to the topic below.": {
    de: "Kostenlos und ohne Konto: installiere die App und abonniere das Thema unten.",
    ru: "Бесплатно и без аккаунта: установите приложение и подпишитесь на тему ниже.",
  },
  "From now on the catcher checks Hetzner and buys the first wanted server that is in stock within its limit. You can pause it any time.":
    {
      de: "Ab jetzt prüft der Catcher Hetzner und kauft den ersten gewünschten Server, der innerhalb seines Limits verfügbar ist. Du kannst jederzeit pausieren.",
      ru: "С этого момента catcher проверяет Hetzner и покупает первый нужный сервер, который есть в наличии в пределах лимита. Поставить на паузу можно в любой момент.",
    },
  "GB disk at least": { de: "GB Festplatte mindestens", ru: "ГБ диска не меньше" },
  "GB memory at least": { de: "GB Arbeitsspeicher mindestens", ru: "ГБ памяти не меньше" },
  "Give every type you want a place: 1 is tried first. A type is never bought above its limit, net per month in {currency}.":
    {
      de: "Gib jedem gewünschten Typ einen Platz: 1 wird zuerst versucht. Ein Typ wird nie über seinem Limit gekauft, netto pro Monat in {currency}.",
      ru: "Дайте каждому нужному типу место: 1 пробуется первым. Тип никогда не покупается дороже лимита, нетто в месяц в {currency}.",
    },
  "Hetzner API token": { de: "Hetzner-API-Token", ru: "API-токен Hetzner" },
  "Hetzner could not be reached: {why}. Try again.": {
    de: "Hetzner war nicht erreichbar: {why}. Versuche es noch einmal.",
    ru: "Hetzner недоступен: {why}. Попробуйте ещё раз.",
  },
  "Hetzner offers no type {type} that can be ordered.": {
    de: "Hetzner bietet keinen bestellbaren Typ {type} an.",
    ru: "У Hetzner нет заказываемого типа {type}.",
  },
  "Hetzner refused the token: {status} {code}.": {
    de: "Hetzner hat den Token abgelehnt: {status} {code}.",
    ru: "Hetzner отклонил токен: {status} {code}.",
  },
  "Hetzner refuses the stored token: {status} {code}. Enter a new one.": {
    de: "Hetzner lehnt den gespeicherten Token ab: {status} {code}. Gib einen neuen ein.",
    ru: "Hetzner отклоняет сохранённый токен: {status} {code}. Введите новый.",
  },
  "Hetzner token": { de: "Hetzner-Token", ru: "Токен Hetzner" },
  History: { de: "Verlauf", ru: "История" },
  "Hours between reminders about types available above their limit": {
    de: "Stunden zwischen Erinnerungen an Typen, die über ihrem Limit verfügbar sind",
    ru: "Часов между напоминаниями о типах, доступных дороже лимита",
  },
  "How SSH keys work at Hetzner": {
    de: "Wie SSH-Schlüssel bei Hetzner funktionieren",
    ru: "Как работают SSH-ключи в Hetzner",
  },
  "How often the catcher looks, and what it tells you while it waits. The defaults suit most people.": {
    de: "Wie oft der Catcher nachsieht und was er dir beim Warten mitteilt. Die Vorgaben passen für die meisten.",
    ru: "Как часто catcher проверяет и что сообщает, пока ждёт. Значения по умолчанию подходят большинству.",
  },
  "How to create one": { de: "So legst du einen an", ru: "Как его создать" },
  "How you hear of a purchase, of types above your limit and of the daily report. Saving sends one test message, and nothing changes when it does not arrive.":
    {
      de: "Wie du von einem Kauf, von Typen über deinem Limit und vom täglichen Bericht erfährst. Speichern schickt eine Testnachricht, und nichts ändert sich, wenn sie nicht ankommt.",
      ru: "Как вы узнаёте о покупке, о типах дороже лимита и о ежедневном отчёте. При сохранении отправляется одно тестовое сообщение; если оно не дошло, ничего не меняется.",
    },
  "I understand: one server is bought for real money as soon as one is available.": {
    de: "Ich verstehe: Sobald einer verfügbar ist, wird ein Server für echtes Geld gekauft.",
    ru: "Понимаю: как только сервер появится, он будет куплен за настоящие деньги.",
  },
  "I understand: this costs the price of a few minutes of the cheapest matching server.": {
    de: "Ich verstehe: Das kostet den Preis einiger Minuten des günstigsten passenden Servers.",
    ru: "Понимаю: это стоит как несколько минут самого дешёвого подходящего сервера.",
  },
  "Install the app": { de: "Installiere die App", ru: "Установите приложение" },
  "It is checked with one read request and kept by this Worker; no page shows it again.": {
    de: "Er wird mit einer Leseanfrage geprüft und von diesem Worker aufbewahrt; keine Seite zeigt ihn wieder.",
    ru: "Он проверяется одним запросом на чтение и хранится в этом Worker; ни одна страница больше его не покажет.",
  },
  "It reloads every 5 seconds.": { de: "Sie lädt alle 5 Sekunden neu.", ru: "Она обновляется каждые 5 секунд." },
  Language: { de: "Sprache", ru: "Язык" },
  Location: { de: "Standort", ru: "Локация" },
  "Looking for": { de: "Gesucht", ru: "Что ищем" },
  "Looking for {types} for you": { de: "Suche {types} für dich", ru: "Ищу для вас {types}" },
  Memory: { de: "Arbeitsspeicher", ru: "Память" },
  More: { de: "Mehr", ru: "Ещё" },
  "Move {name} down": { de: "{name} nach unten", ru: "Переместить {name} вниз" },
  "Move {name} up": { de: "{name} nach oben", ru: "Переместить {name} вверх" },
  Name: { de: "Name", ru: "Имя" },
  "Name the cores, memory and disk of a type in every message": {
    de: "In jeder Nachricht Kerne, Arbeitsspeicher und Festplatte eines Typs nennen",
    ru: "Указывать в каждом сообщении ядра, память и диск типа",
  },
  "No location yet: add at least one.": {
    de: "Noch kein Standort: füge mindestens einen hinzu.",
    ru: "Пока нет ни одной локации: добавьте хотя бы одну.",
  },
  "No message to your bot was found: send it one and try again, or type the chat id.": {
    de: "Keine Nachricht an deinen Bot gefunden: schick ihm eine und versuch es nochmal, oder tippe die Chat-ID ein.",
    ru: "Сообщений вашему боту не найдено: отправьте ему сообщение и попробуйте снова или введите chat id.",
  },
  "No password set": { de: "Kein Passwort gesetzt", ru: "Пароль не задан" },
  "No search yet. Every time you start watching, a row appears here.": {
    de: "Noch keine Suche. Jedes Mal, wenn du die Beobachtung startest, erscheint hier eine Zeile.",
    ru: "Поисков ещё не было. Каждый запуск слежения добавит сюда строку.",
  },
  "Not at all": { de: "Gar nicht", ru: "Никуда" },
  "Not watching": { de: "Beobachtet nicht", ru: "Не слежу" },
  "Nothing is sent. The status page is the only place where you see a purchase.": {
    de: "Es wird nichts gesendet. Einen Kauf siehst du nur auf der Statusseite.",
    ru: "Ничего не отправляется. О покупке вы узнаете только на странице статуса.",
  },
  "Nothing matches these filters.": {
    de: "Nichts passt zu diesen Filtern.",
    ru: "Под эти фильтры ничего не подходит.",
  },
  "Nothing yet.": { de: "Noch nichts.", ru: "Пока ничего." },
  Notifications: { de: "Benachrichtigungen", ru: "Уведомления" },
  Now: { de: "Jetzt", ru: "Сейчас" },
  "One real order of the cheapest matching type, deleted right away. Stage: {stage}.": {
    de: "Eine echte Bestellung des günstigsten passenden Typs, sofort wieder gelöscht. Schritt: {stage}.",
    ru: "Один настоящий заказ самого дешёвого подходящего типа, сразу удаляется. Этап: {stage}.",
  },
  "Only these keys can log in to the new server; it gets no password.": {
    de: "Nur diese Schlüssel können sich am neuen Server anmelden; er bekommt kein Passwort.",
    ru: "Войти на новый сервер можно только с этими ключами; пароля у него нет.",
  },
  "Open the Hetzner Console and the project in which the server should appear.": {
    de: "Öffne die Hetzner Console und das Projekt, in dem der Server erscheinen soll.",
    ru: "Откройте Hetzner Console и проект, в котором должен появиться сервер.",
  },
  "Optional.": { de: "Optional.", ru: "Необязательно." },
  "Optional. Before every start it proves that the token belongs to the project you mean.": {
    de: "Optional. Vor jedem Start beweist er, dass der Token zu dem Projekt gehört, das du meinst.",
    ru: "Необязательно. Перед каждым запуском он доказывает, что токен от того проекта, который вы имеете в виду.",
  },
  Order: { de: "Reihenfolge", ru: "Порядок" },
  "Page made at {time}.": { de: "Seite erstellt um {time}.", ru: "Страница создана в {time}." },
  Pages: { de: "Seiten", ru: "Страницы" },
  "Paid test order": { de: "Bezahlte Testbestellung", ru: "Платный тестовый заказ" },
  "Paid test order failed": { de: "Bezahlte Testbestellung fehlgeschlagen", ru: "Платный тестовый заказ не удался" },
  "Paid test order passed": { de: "Bezahlte Testbestellung erfolgreich", ru: "Платный тестовый заказ прошёл" },
  "Paid test order started: one real order, deleted right away. The report follows.": {
    de: "Bezahlte Testbestellung gestartet: eine echte Bestellung, sofort wieder gelöscht. Der Bericht folgt.",
    ru: "Платный тестовый заказ запущен: один настоящий заказ, сразу удаляется. Отчёт будет ниже.",
  },
  Password: { de: "Passwort", ru: "Пароль" },
  Pause: { de: "Pausieren", ru: "Пауза" },
  "Pause first": { de: "Zuerst pausieren", ru: "Сначала пауза" },
  "Pause first to change a limit.": {
    de: "Pausiere zuerst, um ein Limit zu ändern.",
    ru: "Чтобы изменить лимит, сначала поставьте на паузу.",
  },
  "Pause first: a paid test order cannot run while the catcher is watching.": {
    de: "Zuerst pausieren: Eine bezahlte Testbestellung kann nicht während der Beobachtung laufen.",
    ru: "Сначала пауза: платный тестовый заказ нельзя запустить во время слежения.",
  },
  "Pause first: the settings cannot change while the catcher is watching or an order is being followed.": {
    de: "Zuerst pausieren: Die Einstellungen können sich während der Beobachtung oder einer laufenden Bestellung nicht ändern.",
    ru: "Сначала пауза: настройки нельзя менять во время слежения или пока создаётся заказ.",
  },
  "Paused. Nothing is ordered until you start watching again.": {
    de: "Pausiert. Es wird nichts bestellt, bis du die Beobachtung wieder startest.",
    ru: "На паузе. Ничего не заказывается, пока вы снова не начнёте слежение.",
  },
  "Placing a paid test order": { de: "Bezahlte Testbestellung läuft", ru: "Идёт платный тестовый заказ" },
  "Price at most": { de: "Preis höchstens", ru: "Цена не выше" },
  "Price at most, {currency}": { de: "Preis höchstens, {currency}", ru: "Цена не выше, {currency}" },
  "Prices are net per month. Types and places are tried in this order.": {
    de: "Preise netto pro Monat. Typen und Standorte werden in dieser Reihenfolge versucht.",
    ru: "Цены нетто в месяц. Типы и локации пробуются в этом порядке.",
  },
  Processor: { de: "Prozessor", ru: "Процессор" },
  "Purchases: orders, new servers, paid test orders": {
    de: "Käufe: Bestellungen, neue Server, bezahlte Testbestellungen",
    ru: "Покупки: заказы, новые серверы, платные тестовые заказы",
  },
  Ready: { de: "Bereit", ru: "Готов" },
  "Ready to start watching": { de: "Bereit zur Beobachtung", ru: "Готов начать слежение" },
  Recommended: { de: "Empfohlen", ru: "Рекомендуем" },
  "Recommended: cheapest": { de: "Empfohlen: am günstigsten", ru: "Рекомендуем: самый дешёвый" },
  "Recommended: cheapest available now": {
    de: "Empfohlen: der günstigste verfügbare",
    ru: "Рекомендуем: самый дешёвый из доступных",
  },
  Remove: { de: "Entfernen", ru: "Убрать" },
  "Remove the saved access token": {
    de: "Gespeicherten Zugangstoken entfernen",
    ru: "Удалить сохранённый токен доступа",
  },
  "Remove the saved user data": {
    de: "Gespeicherte Benutzerdaten entfernen",
    ru: "Удалить сохранённые пользовательские данные",
  },
  "Remove {name}": { de: "{name} entfernen", ru: "Убрать {name}" },
  Report: { de: "Bericht", ru: "Отчёт" },
  "Reset filters": { de: "Filter zurücksetzen", ru: "Сбросить фильтры" },
  Result: { de: "Ergebnis", ru: "Итог" },
  "Running the start checks.": { de: "Die Startprüfungen laufen.", ru: "Идут стартовые проверки." },
  "SSH keys": { de: "SSH-Schlüssel", ru: "SSH-ключи" },
  Save: { de: "Speichern", ru: "Сохранить" },
  "Saved.": { de: "Gespeichert.", ru: "Сохранено." },
  "Saved. A test message was sent by {channel}.": {
    de: "Gespeichert. Eine Testnachricht wurde über {channel} gesendet.",
    ru: "Сохранено. Тестовое сообщение отправлено через {channel}.",
  },
  "Saved. Nothing is sent from now on.": {
    de: "Gespeichert. Ab jetzt wird nichts gesendet.",
    ru: "Сохранено. Теперь ничего не отправляется.",
  },
  Search: { de: "Suche", ru: "Поиск" },
  Searches: { de: "Suchen", ru: "Поиски" },
  "Searches: checks and stock": { de: "Suchen: Prüfungen und Bestand", ru: "Поиски: проверки и наличие" },
  "Seconds between checks": { de: "Sekunden zwischen den Prüfungen", ru: "Секунд между проверками" },
  "Security, then API tokens, then Generate API token, with the permission Read & Write.": {
    de: "Sicherheit, dann API-Tokens, dann API-Token generieren, mit der Berechtigung Lesen & Schreiben.",
    ru: "Security, затем API Tokens, затем Generate API Token, с правами Read & Write.",
  },
  "Selected first": { de: "Ausgewählte zuerst", ru: "Сначала выбранные" },
  "Send your bot any message first. This saves the form.": {
    de: "Schick deinem Bot zuerst irgendeine Nachricht. Das speichert das Formular.",
    ru: "Сначала напишите боту что угодно. Это сохраняет форму.",
  },
  "Sender address on your domain": { de: "Absenderadresse auf deiner Domain", ru: "Адрес отправителя на вашем домене" },
  Servers: { de: "Server", ru: "Серверы" },
  "Set the secrets of OpenID Connect or of Cloudflare Access, not both": {
    de: "Setze die Secrets von OpenID Connect oder von Cloudflare Access, nicht beide",
    ru: "Задайте секреты OpenID Connect или Cloudflare Access, но не оба набора",
  },
  "Set the Worker secret {name} to at least 24 characters without spaces, then open this page again.": {
    de: "Setze das Worker-Secret {name} auf mindestens 24 Zeichen ohne Leerzeichen und öffne diese Seite dann erneut.",
    ru: "Задайте секрет Worker {name} длиной не меньше 24 символов без пробелов и откройте страницу снова.",
  },
  "Set up": { de: "Einrichten", ru: "Настроить" },
  "Set up what to buy": { de: "Lege fest, was gekauft wird", ru: "Настройте, что покупать" },
  Settings: { de: "Einstellungen", ru: "Настройки" },
  "Settings deleted, the Hetzner token included. Revoke the token if it is of no more use.": {
    de: "Einstellungen gelöscht, auch der Hetzner-Token. Widerrufe den Token, wenn du ihn nicht mehr brauchst.",
    ru: "Настройки удалены, включая токен Hetzner. Отзовите токен, если он больше не нужен.",
  },
  "Show outdated": { de: "Veraltete zeigen", ru: "Показать устаревшие" },
  "Shown on your Pushover dashboard": {
    de: "Steht auf deinem Pushover-Dashboard",
    ru: "Показан в вашей панели Pushover",
  },
  "Sign in": { de: "Anmelden", ru: "Войти" },
  "Sign in again": { de: "Erneut anmelden", ru: "Войти снова" },
  "Sign out": { de: "Abmelden", ru: "Выйти" },
  "Signed in": { de: "Angemeldet", ru: "Вход выполнен" },
  "Signed out": { de: "Abgemeldet", ru: "Вы вышли" },
  Size: { de: "Größe", ru: "Размер" },
  "Start a new search": { de: "Neue Suche beginnen", ru: "Начать новый поиск" },
  "Start watching": { de: "Beobachtung starten", ru: "Начать слежение" },
  Started: { de: "Gestartet", ru: "Начало" },
  State: { de: "Zustand", ru: "Состояние" },
  Status: { de: "Status", ru: "Статус" },
  "Stock appears after the first check.": {
    de: "Der Bestand erscheint nach der ersten Prüfung.",
    ru: "Наличие появится после первой проверки.",
  },
  "Stock as of {time}.": { de: "Bestand von {time}.", ru: "Наличие на {time}." },
  Stopped: { de: "Gestoppt", ru: "Остановлен" },
  "Stopped without buying": { de: "Ohne Kauf gestoppt", ru: "Остановлен без покупки" },
  System: { de: "System", ru: "Система" },
  "Technical details": { de: "Technische Details", ru: "Технические подробности" },
  Test: { de: "Testen", ru: "Проверить" },
  "Test failed": { de: "Test fehlgeschlagen", ru: "Проверка не прошла" },
  "Test failed; see the report.": { de: "Test fehlgeschlagen; siehe Bericht.", ru: "Проверка не прошла; см. отчёт." },
  "Test passed": { de: "Test bestanden", ru: "Проверка прошла" },
  "Test passed.": { de: "Test bestanden.", ru: "Проверка прошла." },
  "That is not a token: it is empty or has spaces in it.": {
    de: "Das ist kein Token: er ist leer oder enthält Leerzeichen.",
    ru: "Это не токен: он пустой или с пробелами.",
  },
  "That is not the password.": { de: "Das ist nicht das Passwort.", ru: "Это не тот пароль." },
  "The Hetzner token was deleted; your other settings are kept for the next search.": {
    de: "Der Hetzner-Token wurde gelöscht; deine übrigen Einstellungen bleiben für die nächste Suche.",
    ru: "Токен Hetzner удалён; остальные настройки сохранены для следующего поиска.",
  },
  "The catch list can be changed once the catcher is paused.": {
    de: "Die Beobachtungsliste lässt sich ändern, sobald pausiert ist.",
    ru: "Список можно менять, когда слежение на паузе.",
  },
  "The catch list is already empty.": { de: "Die Beobachtungsliste ist schon leer.", ru: "Список уже пуст." },
  "The catch list is empty now. Add a type before you start watching.": {
    de: "Die Beobachtungsliste ist jetzt leer. Füge einen Typ hinzu, bevor du die Beobachtung startest.",
    ru: "Список теперь пуст. Добавьте тип, прежде чем начинать слежение.",
  },
  "The catcher buys in the first location of this list that has a wanted type in stock. More locations give more chances; put the ones you like best on top.":
    {
      de: "Der Catcher kauft am ersten Standort dieser Liste, der einen gewünschten Typ vorrätig hat. Mehr Standorte geben mehr Chancen; setz deine liebsten nach oben.",
      ru: "Catcher покупает в первой локации этого списка, где есть нужный тип. Чем больше локаций, тем больше шансов; любимые ставьте наверх.",
    },
  "The catcher is already watching.": { de: "Die Beobachtung läuft bereits.", ru: "Слежение уже идёт." },
  "The catcher is not watching.": { de: "Es wird gerade nicht beobachtet.", ru: "Слежение не идёт." },
  "The catcher keeps watching while you change this.": {
    de: "Der Catcher beobachtet weiter, während du das änderst.",
    ru: "Catcher продолжает следить, пока вы это меняете.",
  },
  "The catcher reads prices and stock and buys with a token of the Hetzner project in which the server should appear.":
    {
      de: "Der Catcher liest Preise und Bestand und kauft mit einem Token des Hetzner-Projekts, in dem der Server erscheinen soll.",
      ru: "Catcher читает цены и наличие и покупает с токеном того проекта Hetzner, в котором должен появиться сервер.",
    },
  "The first type that is available within its limit is bought, once.": {
    de: "Der erste Typ, der innerhalb seines Limits verfügbar ist, wird gekauft, einmal.",
    ru: "Первый тип, доступный в пределах лимита, будет куплен, один раз.",
  },
  "The highest prices were in {old} and were removed: choose them again.": {
    de: "Die Höchstpreise waren in {old} und wurden entfernt: wähle sie neu.",
    ru: "Лимиты были в {old} и удалены: задайте их заново.",
  },
  "The last check failed and is retried: {why}": {
    de: "Die letzte Prüfung ist fehlgeschlagen und wird wiederholt: {why}",
    ru: "Последняя проверка не удалась, будет повтор: {why}",
  },
  "The list is read from Hetzner with your API token. Enter it in the settings first.": {
    de: "Die Liste wird mit deinem API-Token von Hetzner gelesen. Gib ihn zuerst in den Einstellungen ein.",
    ru: "Список читается из Hetzner вашим API-токеном. Сначала введите его в настройках.",
  },
  "The identity provider did not answer. Try again in a minute.": {
    de: "Der Identitätsanbieter hat nicht geantwortet. Versuche es in einer Minute erneut.",
    ru: "Провайдер входа не ответил. Попробуйте через минуту.",
  },
  "The new server": { de: "Der neue Server", ru: "Новый сервер" },
  "The new server is still being created.": {
    de: "Der neue Server wird noch erstellt.",
    ru: "Новый сервер ещё создаётся.",
  },
  "The notifications can change while it watches.": {
    de: "Die Benachrichtigungen lassen sich auch während der Beobachtung ändern.",
    ru: "Уведомления можно менять и во время слежения.",
  },
  "The paid test order is still running.": {
    de: "Die bezahlte Testbestellung läuft noch.",
    ru: "Платный тестовый заказ ещё идёт.",
  },
  "The password is the admin key you chose when you deployed this Worker.": {
    de: "Das Passwort ist der Admin-Schlüssel, den du beim Einrichten dieses Workers gewählt hast.",
    ru: "Пароль — это ключ администратора, заданный при развёртывании этого Worker.",
  },
  "The project could not be read from Hetzner: {why}. Nothing was changed.": {
    de: "Das Projekt konnte nicht von Hetzner gelesen werden: {why}. Nichts wurde geändert.",
    ru: "Не удалось прочитать проект из Hetzner: {why}. Ничего не изменено.",
  },
  "The server list could not be read from Hetzner: {why}.": {
    de: "Die Serverliste konnte nicht von Hetzner gelesen werden: {why}.",
    ru: "Не удалось прочитать список серверов из Hetzner: {why}.",
  },
  "The servers the catcher bought, and below them every search, newest first.": {
    de: "Die Server, die der Catcher gekauft hat, und darunter jede Suche, die neueste zuerst.",
    ru: "Серверы, купленные catcher'ом, а под ними все поиски, новые сверху.",
  },
  "The settings cannot change while the catcher is watching, a paid test order runs or a new server is being created.":
    {
      de: "Die Einstellungen können sich nicht ändern, während beobachtet wird, eine bezahlte Testbestellung läuft oder ein neuer Server erstellt wird.",
      ru: "Настройки нельзя менять во время слежения, платного тестового заказа или пока создаётся новый сервер.",
    },
  "The sign-in did not work. Try again.": {
    de: "Die Anmeldung hat nicht geklappt. Versuche es erneut.",
    ru: "Вход не удался. Попробуйте ещё раз.",
  },
  "The sign-in settings are wrong": {
    de: "Die Anmeldeeinstellungen sind falsch",
    ru: "Настройки входа неверны",
  },
  "This account may not use this catcher.": {
    de: "Dieses Konto darf diesen Catcher nicht benutzen.",
    ru: "Этой учётной записи нельзя пользоваться этим catcher.",
  },
  "The settings were changed meanwhile; nothing was changed. Try again.": {
    de: "Die Einstellungen wurden inzwischen geändert; nichts wurde geändert. Versuch es nochmal.",
    ru: "Настройки тем временем изменились; ничего не изменено. Попробуйте ещё раз.",
  },
  "The test message could not be sent by {channel}; nothing was changed.": {
    de: "Die Testnachricht konnte über {channel} nicht gesendet werden; nichts wurde geändert.",
    ru: "Тестовое сообщение не удалось отправить через {channel}; ничего не изменено.",
  },
  "The token could not be checked: unexpected {why}.": {
    de: "Der Token konnte nicht geprüft werden: unerwartet {why}.",
    ru: "Не удалось проверить токен: неожиданная ошибка {why}.",
  },
  "The token works. Your account is billed in {currency}.": {
    de: "Der Token funktioniert. Dein Konto wird in {currency} abgerechnet.",
    ru: "Токен работает. Ваш аккаунт оплачивается в {currency}.",
  },
  "The {channel} channel that was in force could not be told.": {
    de: "Der bisherige Kanal {channel} konnte nicht benachrichtigt werden.",
    ru: "Прежний канал {channel} уведомить не удалось.",
  },
  "The {channel} channel that was in force was told.": {
    de: "Der bisherige Kanal {channel} wurde benachrichtigt.",
    ru: "Прежний канал {channel} уведомлён.",
  },
  "There are no settings to delete.": {
    de: "Es gibt keine Einstellungen zum Löschen.",
    ru: "Удалять нечего: настроек нет.",
  },
  "There is no result to clear.": { de: "Es gibt kein Ergebnis zum Zurücksetzen.", ru: "Сбрасывать нечего." },
  "This project has no SSH key yet.": {
    de: "Dieses Projekt hat noch keinen SSH-Schlüssel.",
    ru: "В этом проекте ещё нет SSH-ключа.",
  },
  "This project has no server yet.": {
    de: "Dieses Projekt hat noch keinen Server.",
    ru: "В этом проекте пока нет серверов.",
  },
  "Tick the box to confirm an action that spends money.": {
    de: "Setze das Häkchen, um eine Aktion zu bestätigen, die Geld kostet.",
    ru: "Поставьте галочку, чтобы подтвердить действие, которое стоит денег.",
  },
  "Tick the box to confirm.": { de: "Setze das Häkchen zur Bestätigung.", ru: "Поставьте галочку для подтверждения." },
  "Time of the daily report": { de: "Uhrzeit des täglichen Berichts", ru: "Время ежедневного отчёта" },
  "Token of your bot": { de: "Token deines Bots", ru: "Токен вашего бота" },
  Took: { de: "Dauer", ru: "Длилось" },
  Traffic: { de: "Traffic", ru: "Трафик" },
  "Try again": { de: "Noch einmal versuchen", ru: "Попробовать снова" },
  Type: { de: "Typ", ru: "Тип" },
  "Upload one first": { de: "Lade zuerst einen hoch", ru: "Сначала загрузите его" },
  "Watches Hetzner for the servers you want and buys one the moment it is available.": {
    de: "Beobachtet Hetzner nach den Servern, die du willst, und kauft einen, sobald er verfügbar ist.",
    ru: "Следит за нужными вам серверами Hetzner и покупает один, как только он появится.",
  },
  Watching: { de: "Beobachtet", ru: "Слежу" },
  "Watching for {types}. Nothing is ordered until you start.": {
    de: "Beobachtet werden {types}. Nichts wird bestellt, bevor du startest.",
    ru: "Буду следить за {types}. Ничего не заказывается, пока вы не начнёте.",
  },
  "Watching. The start checks run now, before the first look at the stock.": {
    de: "Beobachtung läuft. Die Startprüfungen laufen jetzt, vor dem ersten Blick auf den Bestand.",
    ru: "Слежение началось. Сейчас идут стартовые проверки, до первого взгляда на наличие.",
  },
  "What Hetzner offers": { de: "Was Hetzner anbietet", ru: "Что предлагает Hetzner" },
  "What it needs: a domain onboarded to Email Sending": {
    de: "Was es braucht: eine Domain mit Email Sending",
    ru: "Что нужно: домен, подключённый к Email Sending",
  },
  "What the bought server is called, which system it starts with and who may log in.": {
    de: "Wie der gekaufte Server heißt, mit welchem System er startet und wer sich anmelden darf.",
    ru: "Как называется купленный сервер, с какой системой он стартует и кто может на него входить.",
  },
  "What the types mean, at Hetzner": { de: "Was die Typen bedeuten, bei Hetzner", ru: "Что означают типы, у Hetzner" },
  "What to catch": { de: "Was gefangen wird", ru: "Что ловить" },
  "What you are waiting for": { de: "Worauf du wartest", ru: "Чего вы ждёте" },
  Where: { de: "Wo", ru: "Где" },
  "Where Hetzner's locations are": { de: "Wo Hetzners Standorte sind", ru: "Где находятся локации Hetzner" },
  "Yes, empty the catch list": { de: "Ja, Beobachtungsliste leeren", ru: "Да, очистить список" },
  "Your address": { de: "Deine Adresse", ru: "Ваш адрес" },
  "Your earlier choices are kept. Only the token is asked for again, because it is deleted after every purchase.": {
    de: "Deine frühere Auswahl bleibt erhalten. Nur der Token wird neu verlangt, weil er nach jedem Kauf gelöscht wird.",
    ru: "Ваш прежний выбор сохранён. Заново нужен только токен: он удаляется после каждой покупки.",
  },
  "Your server {name} is being created": { de: "Dein Server {name} wird erstellt", ru: "Ваш сервер {name} создаётся" },
  "Your server {name} is ready": { de: "Dein Server {name} ist bereit", ru: "Ваш сервер {name} готов" },
  "Your server {name} was ordered, but its creation did not report success": {
    de: "Dein Server {name} wurde bestellt, aber seine Erstellung meldete keinen Erfolg",
    ru: "Сервер {name} заказан, но его создание не сообщило об успехе",
  },
  "Your servers could not be read from Hetzner: {why}.": {
    de: "Deine Server konnten nicht von Hetzner gelesen werden: {why}.",
    ru: "Не удалось прочитать ваши серверы из Hetzner: {why}.",
  },
  "Your user key": { de: "Dein User Key", ru: "Ваш user key" },
  "above limit": { de: "über Limit", ru: "дороже лимита" },
  "and subscribe to this topic. Whoever knows its name reads your messages.": {
    de: "und abonniere dieses Topic. Wer seinen Namen kennt, liest deine Nachrichten.",
    ru: "и подпишитесь на этот топик. Кто знает его имя, читает ваши сообщения.",
  },
  any: { de: "alle", ru: "любой" },
  available: { de: "verfügbar", ru: "есть" },
  bought: { de: "gekauft", ru: "куплен" },
  choose: { de: "wählen", ru: "выбрать" },
  cores: { de: "Kerne", ru: "ядра" },
  dedicated: { de: "dediziert", ru: "выделенный" },
  disk: { de: "Festplatte", ru: "диск" },
  "limit {cap} {currency} per month": { de: "Limit {cap} {currency} pro Monat", ru: "лимит {cap} {currency} в месяц" },
  memory: { de: "Arbeitsspeicher", ru: "память" },
  name: { de: "Name", ru: "имя" },
  "near you": { de: "in deiner Nähe", ru: "рядом с вами" },
  no: { de: "nein", ru: "нет" },
  none: { de: "keiner", ru: "нет" },
  "not offered": { de: "nicht angeboten", ru: "нет в локации" },
  now: { de: "jetzt", ru: "сейчас" },
  off: { de: "aus", ru: "выключен" },
  "on your list, limit {cap}": { de: "auf deiner Liste, Limit {cap}", ru: "в вашем списке, лимит {cap}" },
  outdated: { de: "veraltet", ru: "устарел" },
  paused: { de: "pausiert", ru: "на паузе" },
  "per month": { de: "pro Monat", ru: "в месяц" },
  price: { de: "Preis", ru: "цена" },
  "price limit for {name}": { de: "Preislimit für {name}", ru: "лимит цены для {name}" },
  running: { de: "läuft", ru: "работает" },
  "saved: leave empty to keep it": {
    de: "gespeichert: leer lassen, um es zu behalten",
    ru: "сохранено: оставьте пустым, чтобы не менять",
  },
  shared: { de: "geteilt", ru: "общий" },
  "sold out": { de: "ausverkauft", ru: "нет в наличии" },
  "started {time}": { de: "gestartet {time}", ru: "начат {time}" },
  stopped: { de: "gestoppt", ru: "остановлен" },
  "the locations near you, as your browser's time zone suggests": {
    de: "die Standorte in deiner Nähe, wie die Zeitzone deines Browsers nahelegt",
    ru: "локации рядом с вами, судя по часовому поясу браузера",
  },
  "the newest Ubuntu with long-term support": {
    de: "das neueste Ubuntu mit Langzeitunterstützung",
    ru: "самая новая Ubuntu с долгосрочной поддержкой",
  },
  "then reload this page.": { de: "dann lade diese Seite neu.", ru: "затем обновите страницу." },
  watching: { de: "läuft", ru: "идёт" },
  "when a purchase should wake you: loud, reliable, a one-time fee for the app": {
    de: "wenn ein Kauf dich wecken soll: laut, zuverlässig, eine einmalige Gebühr für die App",
    ru: "если покупка должна вас разбудить: громко, надёжно, разовая плата за приложение",
  },
  "you have {count}": { de: "du hast {count}", ru: "у вас {count}" },
  "{currency} per month": { de: "{currency} pro Monat", ru: "{currency} в месяц" },
  "{name} is missing": { de: "{name} fehlt", ru: "{name} не задан" },
  "{name} must be a host name like team.cloudflareaccess.com": {
    de: "{name} muss ein Hostname wie team.cloudflareaccess.com sein",
    ru: "{name} должен быть именем хоста, например team.cloudflareaccess.com",
  },
  "{name} must be an https URL": { de: "{name} muss eine https-URL sein", ru: "{name} должен быть URL с https" },
  "{name}: {type} in {location}": { de: "{name}: {type} in {location}", ru: "{name}: {type} в {location}" },
  "{n} days": { de: "{n} Tage", ru: "{n} дн." },
  "{n} h": { de: "{n} Std.", ru: "{n} ч" },
  "{n} min": { de: "{n} Min.", ru: "{n} мин" },
  "{n} s": { de: "{n} s", ru: "{n} с" },
  "{shown} of {all} offers. Prices are net, without VAT and without the Primary IPv4.": {
    de: "{shown} von {all} Angeboten. Preise netto, ohne MwSt. und ohne Primary IPv4.",
    ru: "{shown} из {all} предложений. Цены нетто, без НДС и без Primary IPv4.",
  },
  "{type} in {location}, {price} {currency} per month net. IPv4 {ip}.": {
    de: "{type} in {location}, {price} {currency} pro Monat netto. IPv4 {ip}.",
    ru: "{type} в {location}, {price} {currency} в месяц нетто. IPv4 {ip}.",
  },
  "{type} is already on the catch list.": {
    de: "{type} steht schon auf der Beobachtungsliste.",
    ru: "{type} уже в списке.",
  },
  "{type} is not on the catch list.": {
    de: "{type} steht nicht auf der Beobachtungsliste.",
    ru: "{type} нет в списке.",
  },
  "{type} is off the catch list.": {
    de: "{type} ist von der Beobachtungsliste entfernt.",
    ru: "{type} убран из списка.",
  },
  "{type} is the only type on the catch list: add another before removing it.": {
    de: "{type} ist der einzige Typ auf der Beobachtungsliste: füge erst einen anderen hinzu.",
    ru: "{type} — единственный тип в списке: сначала добавьте другой.",
  },
  "A server was bought: see above.": { de: "Ein Server wurde gekauft: siehe oben.", ru: "Сервер куплен: см. выше." },
  "A test message was sent by {channel}.": {
    de: "Eine Testnachricht wurde über {channel} gesendet.",
    ru: "Тестовое сообщение отправлено через {channel}.",
  },
  "A value under Checks and reports is not valid: open it to see which.": {
    de: "Ein Wert unter Prüfungen und Berichte ist ungültig: öffne sie, um zu sehen, welcher.",
    ru: "Одно из значений в разделе «Проверки и отчёты» неверно: откройте его, чтобы увидеть какое.",
  },
  "An e-mail address is not valid.": {
    de: "Eine E-Mail-Adresse ist ungültig.",
    ru: "Адрес электронной почты неверен.",
  },
  "An old setting is still set on the Worker: Technical details on the Catcher page say which.": {
    de: "Eine alte Einstellung ist noch am Worker gesetzt: die technischen Details auf der Catcher-Seite sagen, welche.",
    ru: "В Worker всё ещё задана старая настройка: какая — видно в «Технических подробностях» на странице Catcher.",
  },
  "Back to the Catcher": { de: "Zurück zum Catcher", ru: "Назад к Catcher" },
  Cancel: { de: "Abbrechen", ru: "Отмена" },
  Catcher: { de: "Catcher", ru: "Catcher" },
  "Checks and reports are saved.": {
    de: "Prüfungen und Berichte sind gespeichert.",
    ru: "Проверки и отчёты сохранены.",
  },
  "Choose a name, a system and SSH keys for the new server.": {
    de: "Wähle Namen, System und SSH-Schlüssel für den neuen Server.",
    ru: "Выберите имя, систему и SSH-ключи для нового сервера.",
  },
  "Choose a system for the new server.": {
    de: "Wähle ein System für den neuen Server.",
    ru: "Выберите систему для нового сервера.",
  },
  "Choose at least one SSH key.": {
    de: "Wähle mindestens einen SSH-Schlüssel.",
    ru: "Выберите хотя бы один SSH-ключ.",
  },
  "Choose at least one location.": { de: "Wähle mindestens einen Standort.", ru: "Выберите хотя бы одну локацию." },
  "Choose at least one server type.": {
    de: "Wähle mindestens einen Servertyp.",
    ru: "Выберите хотя бы один тип сервера.",
  },
  "Choose at most a few different SSH keys.": {
    de: "Wähle höchstens wenige verschiedene SSH-Schlüssel.",
    ru: "Выберите не больше нескольких разных SSH-ключей.",
  },
  "Choose how you are told.": { de: "Wähle, wie du benachrichtigt wirst.", ru: "Выберите, как вас уведомлять." },
  "Complete the items above first.": {
    de: "Vervollständige zuerst die Punkte darüber.",
    ru: "Сначала заполните пункты выше.",
  },
  "E-mail needs a Cloudflare API token.": {
    de: "E-Mail braucht ein Cloudflare-API-Token.",
    ru: "Для почты нужен API-токен Cloudflare.",
  },
  "E-mail needs a sender address.": {
    de: "E-Mail braucht eine Absenderadresse.",
    ru: "Для почты нужен адрес отправителя.",
  },
  "E-mail needs your Cloudflare account id.": {
    de: "E-Mail braucht deine Cloudflare-Konto-ID.",
    ru: "Для почты нужен ID вашего аккаунта Cloudflare.",
  },
  "E-mail needs your address.": { de: "E-Mail braucht deine Adresse.", ru: "Для почты нужен ваш адрес." },
  Edit: { de: "Ändern", ru: "Изменить" },
  "Enter the API token of your Hetzner project.": {
    de: "Gib das API-Token deines Hetzner-Projekts ein.",
    ru: "Введите API-токен вашего проекта Hetzner.",
  },
  "Every type needs a limit: a price like 4.99.": {
    de: "Jeder Typ braucht ein Limit: einen Preis wie 4.99.",
    ru: "Каждому типу нужен лимит: цена вроде 4.99.",
  },
  "Failed at {time}: the report below says why.": {
    de: "Fehlgeschlagen um {time}: der Bericht unten sagt, warum.",
    ru: "Не прошёл в {time}: причина — в отчёте ниже.",
  },
  "Passed at {time}.": { de: "Bestanden um {time}.", ru: "Пройден в {time}." },
  "Give the new server a name.": { de: "Gib dem neuen Server einen Namen.", ru: "Дайте новому серверу имя." },
  "No server bought by the catcher yet.": {
    de: "Der Catcher hat noch keinen Server gekauft.",
    ru: "Catcher ещё не купил ни одного сервера.",
  },
  "Not started. Start watching at the top of this page once the test passed.": {
    de: "Nicht gestartet. Starte die Beobachtung oben auf dieser Seite, sobald der Test bestanden ist.",
    ru: "Не запущено. Запустите слежение вверху этой страницы, когда тест пройдёт.",
  },
  "Not tested yet. The test buys nothing.": {
    de: "Noch nicht getestet. Der Test kauft nichts.",
    ru: "Ещё не протестировано. Тест ничего не покупает.",
  },
  "Pause to change": { de: "Zum Ändern pausieren", ru: "Поставьте на паузу, чтобы изменить" },
  "Pushover needs the API token of your application.": {
    de: "Pushover braucht das API-Token deiner Anwendung.",
    ru: "Для Pushover нужен API-токен вашего приложения.",
  },
  "Pushover needs your user key.": {
    de: "Pushover braucht deinen User Key.",
    ru: "Для Pushover нужен ваш ключ пользователя.",
  },
  "Saved, but this is not complete yet:": {
    de: "Gespeichert, aber noch nicht vollständig:",
    ru: "Сохранено, но ещё не полностью:",
  },
  "Saved; your account is billed in {currency}.": {
    de: "Gespeichert; dein Konto wird in {currency} abgerechnet.",
    ru: "Сохранён; ваш аккаунт оплачивается в {currency}.",
  },
  "Some settings are missing: the list below says what, and its Edit button fixes it.": {
    de: "Einige Einstellungen fehlen: die Liste unten sagt, welche, und ihr Knopf Ändern behebt es.",
    ru: "Не хватает некоторых настроек: список ниже говорит каких, а кнопка «Изменить» это исправит.",
  },
  "Telegram needs a chat id.": { de: "Telegram braucht eine Chat-ID.", ru: "Для Telegram нужен ID чата." },
  "Telegram needs the token of your bot.": {
    de: "Telegram braucht das Token deines Bots.",
    ru: "Для Telegram нужен токен вашего бота.",
  },
  "Test first: it checks everything against Hetzner and buys nothing.": {
    de: "Teste zuerst: der Test prüft alles bei Hetzner und kauft nichts.",
    ru: "Сначала протестируйте: тест проверяет всё в Hetzner и ничего не покупает.",
  },
  "The Cloudflare API token has spaces in it.": {
    de: "Das Cloudflare-API-Token enthält Leerzeichen.",
    ru: "В API-токене Cloudflare есть пробелы.",
  },
  "The Cloudflare account id is 32 letters and digits.": {
    de: "Die Cloudflare-Konto-ID besteht aus 32 Buchstaben und Ziffern.",
    ru: "ID аккаунта Cloudflare — это 32 буквы и цифры.",
  },
  "The Hetzner token is saved.": { de: "Das Hetzner-Token ist gespeichert.", ru: "Токен Hetzner сохранён." },
  "The Pushover token and user key are 30 letters and digits each.": {
    de: "Pushover-Token und User Key bestehen aus je 30 Buchstaben und Ziffern.",
    ru: "Токен и ключ пользователя Pushover — по 30 букв и цифр.",
  },
  "The access token has spaces in it.": {
    de: "Das Zugangstoken enthält Leerzeichen.",
    ru: "В токене доступа есть пробелы.",
  },
  "The chat id is a number, or @channelname.": {
    de: "Die Chat-ID ist eine Zahl oder @kanalname.",
    ru: "ID чата — это число или @имяканала.",
  },
  "The existing server must differ from the name of the new one.": {
    de: "Der vorhandene Server muss anders heißen als der neue.",
    ru: "Существующий сервер должен называться иначе, чем новый.",
  },
  "The name must be a lowercase hostname, like web-2.": {
    de: "Der Name muss ein Hostname in Kleinbuchstaben sein, etwa web-2.",
    ru: "Имя должно быть именем хоста строчными буквами, например web-2.",
  },
  "The new server is saved.": { de: "Der neue Server ist gespeichert.", ru: "Новый сервер сохранён." },
  "The notification settings are not complete; nothing was changed:": {
    de: "Die Benachrichtigung ist nicht vollständig; nichts wurde geändert:",
    ru: "Настройки уведомлений не полные; ничего не изменено:",
  },
  "The notifications are saved.": { de: "Die Benachrichtigungen sind gespeichert.", ru: "Уведомления сохранены." },
  "The settings are not complete yet: the Catcher page lists what is missing.": {
    de: "Die Einstellungen sind noch nicht vollständig: die Catcher-Seite zeigt, was fehlt.",
    ru: "Настройки ещё не полные: страница Catcher показывает, чего не хватает.",
  },
  "The token of your bot has spaces in it.": {
    de: "Das Token deines Bots enthält Leerzeichen.",
    ru: "В токене вашего бота есть пробелы.",
  },
  "The topic address is an https address of one topic.": {
    de: "Die Topic-Adresse ist eine https-Adresse eines einzelnen Topics.",
    ru: "Адрес темы — это https-адрес одной темы.",
  },
  "Too many types times locations for one check: remove some types or locations.": {
    de: "Zu viele Typen mal Standorte für eine Prüfung: entferne einige Typen oder Standorte.",
    ru: "Слишком много сочетаний типов и локаций для одной проверки: уберите часть типов или локаций.",
  },
  "Watching: checked {polls} times.": {
    de: "Beobachtet: {polls}-mal geprüft.",
    ru: "Слежение: проверено {polls} раз.",
  },
  "What to catch is saved.": { de: "Was gefangen wird, ist gespeichert.", ru: "Что ловить — сохранено." },
  "Your catcher": { de: "Dein Catcher", ru: "Ваш Catcher" },
  "daily report at {time} {zone}": { de: "täglicher Bericht um {time} {zone}", ru: "ежедневный отчёт в {time} {zone}" },
  "every {n} s": { de: "alle {n} s", ru: "каждые {n} с" },
  "no daily report": { de: "kein täglicher Bericht", ru: "без ежедневного отчёта" },
  "ntfy needs the address of your topic.": {
    de: "ntfy braucht die Adresse deines Topics.",
    ru: "Для ntfy нужен адрес вашей темы.",
  },
  "{first}, then {next}": { de: "{first}, dann {next}", ru: "{first}, затем {next}" },
  "{name} with {image}; SSH keys: {keys}": {
    de: "{name} mit {image}; SSH-Schlüssel: {keys}",
    ru: "{name} с {image}; SSH-ключи: {keys}",
  },
  "Wait until the order is done": { de: "Warte, bis die Bestellung fertig ist", ru: "Дождитесь окончания заказа" },
  "I understand: every saved setting is deleted, the Hetzner token included.": {
    de: "Ich verstehe: Alle gespeicherten Einstellungen werden gelöscht, auch der Hetzner-Token.",
    ru: "Понимаю: все сохранённые настройки будут удалены, включая токен Hetzner.",
  },
  "Add a location": { de: "Standort hinzufügen", ru: "Добавить локацию" },
  "Add a type": { de: "Typ hinzufügen", ru: "Добавить тип" },
  "Hetzner offers no {type} in {location}.": {
    de: "Hetzner bietet {type} nicht in {location} an.",
    ru: "Hetzner не предлагает {type} в {location}.",
  },
  Locations: { de: "Standorte", ru: "Локации" },
  "No type yet: add at least one.": {
    de: "Noch kein Typ: füge mindestens einen hinzu.",
    ru: "Типов пока нет: добавьте хотя бы один.",
  },
  "Not saved yet: Save keeps these changes, Cancel drops them.": {
    de: "Noch nicht gespeichert: Speichern behält die Änderungen, Abbrechen verwirft sie.",
    ru: "Ещё не сохранено: «Сохранить» оставит изменения, «Отмена» их отбросит.",
  },
  "Order the catch list and set its limits": {
    de: "Beobachtungsliste ordnen und Limits setzen",
    ru: "Упорядочить список и задать лимиты",
  },
  "Server types": { de: "Servertypen", ru: "Типы серверов" },
  "Which server types you want, and where: the first of each list is tried first. The limit is the most you pay per month, net in {currency}; it starts at today's price.":
    {
      de: "Welche Servertypen du willst, und wo: Der erste jeder Liste wird zuerst versucht. Das Limit ist das Höchste, was du im Monat zahlst, netto in {currency}; es beginnt beim heutigen Preis.",
      ru: "Какие типы серверов вам нужны и где: первый в каждом списке пробуется первым. Лимит — максимум, который вы платите в месяц, нетто в {currency}; сначала он равен сегодняшней цене.",
    },
  limit: { de: "Limit", ru: "лимит" },
  "not offered now": { de: "derzeit nicht angeboten", ru: "сейчас не предлагается" },
  "now {price}": { de: "jetzt {price}", ru: "сейчас {price}" },
  "{types}, in {locations}": { de: "{types}, in {locations}", ru: "{types}, в {locations}" },
  "{type} is added, up to {cap} {currency} per month, and {location} is added to your locations. Change both under What to catch.":
    {
      de: "{type} ist hinzugefügt, bis {cap} {currency} im Monat, und {location} ist zu deinen Standorten hinzugefügt. Beides änderst du unter „Was gefangen wird“.",
      ru: "{type} добавлен, до {cap} {currency} в месяц, и {location} добавлена в ваши локации. Изменить и то и другое можно в разделе «Что ловить».",
    },
  "{type} is added, up to {cap} {currency} per month; {location} is among your locations already. Change the limit under What to catch.":
    {
      de: "{type} ist hinzugefügt, bis {cap} {currency} im Monat; {location} ist schon unter deinen Standorten. Das Limit änderst du unter „Was gefangen wird“.",
      ru: "{type} добавлен, до {cap} {currency} в месяц; {location} уже есть среди ваших локаций. Лимит можно изменить в разделе «Что ловить».",
    },
  "Choose at least one server type and one location.": {
    de: "Wähle mindestens einen Servertyp und einen Standort.",
    ru: "Выберите хотя бы один тип сервера и одну локацию.",
  },
  "Another zone": { de: "Andere Zeitzone", ru: "Другой пояс" },
  "Empty is 08:00.": { de: "Leer ist 08:00.", ru: "Пусто — это 08:00." },
  "Proposed: the zone of your browser and those of your locations. A zone chosen in the list wins.": {
    de: "Vorgeschlagen: die Zeitzone deines Browsers und die deiner Standorte. Eine in der Liste gewählte Zone gilt vorrangig.",
    ru: "Предложены пояс вашего браузера и пояса ваших локаций. Пояс, выбранный в списке, важнее.",
  },
  "Time zone of the report": { de: "Zeitzone des Berichts", ru: "Часовой пояс отчёта" },
  "{zone}, your browser": { de: "{zone}, dein Browser", ru: "{zone}, ваш браузер" },
  "Clear this filter": { de: "Diesen Filter aufheben", ru: "Снять этот фильтр" },
  "Filters and columns": { de: "Filter und Spalten", ru: "Фильтры и столбцы" },
  "A click on a column heading sorts by it; a second click turns it over.": {
    de: "Ein Klick auf eine Spaltenüberschrift sortiert danach, ein zweiter kehrt die Reihenfolge um.",
    ru: "Щелчок по заголовку столбца сортирует по нему, второй — в обратном порядке.",
  },
  "Your servers": { de: "Deine Server", ru: "Ваши серверы" },
  "They are read from Hetzner again once the catcher is paused, so that watching keeps all of Hetzner's request limit.":
    {
      de: "Sie werden wieder von Hetzner gelesen, sobald der Catcher pausiert, damit das Beobachten Hetzners ganzes Anfragelimit behält.",
      ru: "Их снова прочитают у Hetzner, когда catcher встанет на паузу, чтобы наблюдению доставался весь лимит запросов Hetzner.",
    },
  "caught by the catcher": { de: "vom Catcher gefangen", ru: "куплен catcher’ом" },
  "Recent searches": { de: "Letzte Suchen", ru: "Последние поиски" },
  "Every search and every purchase in History": {
    de: "Alle Suchen und Käufe im Verlauf",
    ru: "Все поиски и покупки — в истории",
  },
  "All your servers are on the Catcher page.": {
    de: "Alle deine Server stehen auf der Catcher-Seite.",
    ru: "Все ваши серверы — на странице Catcher.",
  },
  "Every server type of your Hetzner project in every location, with its price. Add the ones you want to your catch list.":
    {
      de: "Jeder Servertyp deines Hetzner-Projekts an jedem Standort, mit Preis. Füge die gewünschten deiner Beobachtungsliste hinzu.",
      ru: "Все типы серверов вашего проекта Hetzner во всех локациях, с ценами. Добавьте нужные в список.",
    },
  "The other servers of the project are listed once a Hetzner token is saved.": {
    de: "Die übrigen Server des Projekts erscheinen, sobald ein Hetzner-Token gespeichert ist.",
    ru: "Остальные серверы проекта появятся, когда будет сохранён токен Hetzner.",
  },
} satisfies Record<string, { de: string; ru: string }>;

export type Key = keyof typeof TEXTS;

/** A text with its values, as an answer carries it out of the Durable Object. */
export interface Phrase {
  text: Key;
  values?: Record<string, string>;
}

export function fill(text: string, values: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

export function t(lang: Lang, key: Key, values?: Record<string, string | number>): string {
  return fill(lang === "en" ? key : TEXTS[key][lang], values);
}

/** Every text with its translations, for the test that compares their placeholders. */
export function table(): [string, { de: string; ru: string }][] {
  return Object.entries(TEXTS);
}

/** The language of a request: the cookie, else the browser's first known language, else English. */
export function pick(cookie: string | undefined, accept: string | null): Lang {
  if (cookie && (LANGS as readonly string[]).includes(cookie)) return cookie as Lang;
  const wanted = (accept ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", ...rest] = part.trim().split(";");
      const q = rest.find((item) => item.trim().startsWith("q="));
      return { code: tag.slice(0, 2).toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((entry) => entry.q > 0)
    .sort((left, right) => right.q - left.q);
  const found = wanted.find((entry) => (LANGS as readonly string[]).includes(entry.code));
  return found ? (found.code as Lang) : "en";
}

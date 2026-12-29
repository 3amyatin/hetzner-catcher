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
  "1 is tried first. Every wanted type is tried in every wanted location.": {
    de: "1 wird zuerst versucht. Jeder gewünschte Typ wird an jedem gewünschten Standort versucht.",
    ru: "1 пробуется первым. Каждый нужный тип пробуется в каждой нужной локации.",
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
  "Add to catch list": { de: "Zur Beobachtungsliste", ru: "Добавить в список" },
  "Address of your topic": { de: "Adresse deines Topics", ru: "Адрес вашего топика" },
  "Available now": { de: "Jetzt verfügbar", ru: "Доступен сейчас" },
  "Available, but above your limit:": {
    de: "Verfügbar, aber über deinem Limit:",
    ru: "Доступен, но дороже вашего лимита:",
  },
  "Back to the status": { de: "Zurück zum Status", ru: "Назад к статусу" },
  Bought: { de: "Gekauft", ru: "Куплен" },
  "Buys the cheapest matching server for real and deletes it right away, to prove that buying works.": {
    de: "Kauft den günstigsten passenden Server wirklich und löscht ihn sofort, um zu zeigen, dass der Kauf funktioniert.",
    ru: "По-настоящему покупает самый дешёвый подходящий сервер и сразу удаляет его, чтобы доказать, что покупка работает.",
  },
  CPU: { de: "CPU", ru: "CPU" },
  "Change limit": { de: "Limit ändern", ru: "Изменить лимит" },
  "Change the Hetzner token": { de: "Hetzner-Token ändern", ru: "Сменить токен Hetzner" },
  "Chat id": { de: "Chat-ID", ru: "ID чата" },
  "Checked {polls} times, last {ago} ago.": {
    de: "{polls}-mal geprüft, zuletzt vor {ago}.",
    ru: "Проверено {polls} раз, последний раз {ago} назад.",
  },
  Checks: { de: "Prüfungen", ru: "Проверок" },
  "Checks the settings against your Hetzner project without buying, and sends you one test message.": {
    de: "Prüft die Einstellungen an deinem Hetzner-Projekt, ohne zu kaufen, und schickt dir eine Testnachricht.",
    ru: "Проверяет настройки на вашем проекте Hetzner без покупки и присылает одно тестовое сообщение.",
  },
  "Choose server types, a price limit and where to be told. Nothing is ordered by that.": {
    de: "Wähle Servertypen, ein Preislimit und wie du benachrichtigt wirst. Dadurch wird nichts bestellt.",
    ru: "Выберите типы серверов, лимит цены и куда присылать уведомления. Это ничего не заказывает.",
  },
  "Clear result": { de: "Ergebnis zurücksetzen", ru: "Сбросить результат" },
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
  "Compare all servers and prices": { de: "Alle Server und Preise vergleichen", ru: "Сравнить все серверы и цены" },
  Continue: { de: "Weiter", ru: "Дальше" },
  "Continue the settings": { de: "Einstellungen fortsetzen", ru: "Продолжить настройку" },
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
  "Delete settings": { de: "Einstellungen löschen", ru: "Удалить настройки" },
  "Deletes every saved setting, the Hetzner token included.": {
    de: "Löscht alle gespeicherten Einstellungen, auch den Hetzner-Token.",
    ru: "Удаляет все сохранённые настройки, включая токен Hetzner.",
  },
  Disk: { de: "Festplatte", ru: "Диск" },
  "E-mail, sent by Cloudflare": { de: "E-Mail, versandt über Cloudflare", ru: "E-mail через Cloudflare" },
  "Empty is 08:00. The time zone is proposed from where your browser is.": {
    de: "Leer ist 08:00. Die Zeitzone wird nach dem Standort deines Browsers vorgeschlagen.",
    ru: "Пусто — 08:00. Часовой пояс предложен по местоположению вашего браузера.",
  },
  "Enter the Hetzner API token first.": {
    de: "Gib zuerst den Hetzner-API-Token ein.",
    ru: "Сначала введите API-токен Hetzner.",
  },
  "Enter the Hetzner token": { de: "Hetzner-Token eingeben", ru: "Ввести токен Hetzner" },
  "Every search and every server bought, newest first.": {
    de: "Jede Suche und jeder gekaufte Server, neueste zuerst.",
    ru: "Все поиски и купленные серверы, новые сверху.",
  },
  "Every server type of your Hetzner project in every location, with its price. Add the ones you want to your catch list.":
    {
      de: "Jeder Servertyp deines Hetzner-Projekts an jedem Standort, mit Preis. Setze die gewünschten auf deine Beobachtungsliste.",
      ru: "Все типы серверов вашего проекта Hetzner во всех локациях, с ценами. Добавьте нужные в список отслеживания.",
    },
  Examples: { de: "Beispiele", ru: "Примеры" },
  "Filled in from your last choices.": {
    de: "Ausgefüllt mit deiner letzten Auswahl.",
    ru: "Заполнено по вашему прошлому выбору.",
  },
  "Find my chat": { de: "Meinen Chat finden", ru: "Найти мой чат" },
  "Finish the settings": { de: "Einstellungen abschließen", ru: "Завершите настройку" },
  "Forget the stop and its reason.": {
    de: "Den Stopp und seinen Grund vergessen.",
    ru: "Забыть остановку и её причину.",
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
  History: { de: "Verlauf", ru: "История" },
  "Hours between reminders about types available above their limit": {
    de: "Stunden zwischen Erinnerungen an Typen, die über ihrem Limit verfügbar sind",
    ru: "Часов между напоминаниями о типах, доступных дороже лимита",
  },
  "How to create one": { de: "So legst du einen an", ru: "Как его создать" },
  "How you are told": { de: "Wie du benachrichtigt wirst", ru: "Куда присылать уведомления" },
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
  "More options": { de: "Weitere Optionen", ru: "Дополнительно" },
  Name: { de: "Name", ru: "Имя" },
  "Name the cores, memory and disk of a type in every message": {
    de: "In jeder Nachricht Kerne, Arbeitsspeicher und Festplatte eines Typs nennen",
    ru: "Указывать в каждом сообщении ядра, память и диск типа",
  },
  "No password set": { de: "Kein Passwort gesetzt", ru: "Пароль не задан" },
  "No search yet. Every time you start watching, a row appears here.": {
    de: "Noch keine Suche. Jedes Mal, wenn du die Beobachtung startest, erscheint hier eine Zeile.",
    ru: "Поисков ещё не было. Каждый запуск слежения добавит сюда строку.",
  },
  "Not at all": { de: "Gar nicht", ru: "Никуда" },
  "Not watching": { de: "Beobachtet nicht", ru: "Не слежу" },
  "Nothing is bought by saving.": { de: "Durch Speichern wird nichts gekauft.", ru: "Сохранение ничего не покупает." },
  "Nothing is sent. The status page is the only place where you see a purchase.": {
    de: "Es wird nichts gesendet. Einen Kauf siehst du nur auf der Statusseite.",
    ru: "Ничего не отправляется. О покупке вы узнаете только на странице статуса.",
  },
  "Nothing matches these filters.": {
    de: "Nichts passt zu diesen Filtern.",
    ru: "Под эти фильтры ничего не подходит.",
  },
  "Nothing yet.": { de: "Noch nichts.", ru: "Пока ничего." },
  Now: { de: "Jetzt", ru: "Сейчас" },
  "Offered in": { de: "Angeboten in", ru: "Где есть" },
  "One real order of the cheapest matching type, deleted right away. Stage: {stage}.": {
    de: "Eine echte Bestellung des günstigsten passenden Typs, sofort wieder gelöscht. Schritt: {stage}.",
    ru: "Один настоящий заказ самого дешёвого подходящего типа, сразу удаляется. Этап: {stage}.",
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
  "Price now": { de: "Preis jetzt", ru: "Цена сейчас" },
  "Prices are net per month. Types and places are tried in this order.": {
    de: "Preise netto pro Monat. Typen und Standorte werden in dieser Reihenfolge versucht.",
    ru: "Цены нетто в месяц. Типы и локации пробуются в этом порядке.",
  },
  Processor: { de: "Prozessor", ru: "Процессор" },
  Ready: { de: "Bereit", ru: "Готов" },
  "Ready to start watching": { de: "Bereit zur Beobachtung", ru: "Готов начать слежение" },
  Remove: { de: "Entfernen", ru: "Убрать" },
  "Remove the saved access token": {
    de: "Gespeicherten Zugangstoken entfernen",
    ru: "Удалить сохранённый токен доступа",
  },
  "Remove the saved user data": {
    de: "Gespeicherte Benutzerdaten entfernen",
    ru: "Удалить сохранённые пользовательские данные",
  },
  Report: { de: "Bericht", ru: "Отчёт" },
  Result: { de: "Ergebnis", ru: "Итог" },
  "Running the start checks.": { de: "Die Startprüfungen laufen.", ru: "Идут стартовые проверки." },
  "SSH keys": { de: "SSH-Schlüssel", ru: "SSH-ключи" },
  Save: { de: "Speichern", ru: "Сохранить" },
  "Saved, but the settings are not usable yet.": {
    de: "Gespeichert, aber die Einstellungen sind noch nicht vollständig.",
    ru: "Сохранено, но настройки ещё не полные.",
  },
  "Saved. Found your chat: {chat}.": {
    de: "Gespeichert. Dein Chat ist gefunden: {chat}.",
    ru: "Сохранено. Ваш чат найден: {chat}.",
  },
  "Saved. No message to your bot was found: send it one and try again, or type the chat id.": {
    de: "Gespeichert. Keine Nachricht an deinen Bot gefunden: schick ihm eine und versuche es noch einmal, oder gib die Chat-ID ein.",
    ru: "Сохранено. Сообщений вашему боту не найдено: напишите ему и попробуйте снова или введите ID чата.",
  },
  "Seconds between checks": { de: "Sekunden zwischen den Prüfungen", ru: "Секунд между проверками" },
  "Security, then API tokens, then Generate API token, with the permission Read & Write.": {
    de: "Sicherheit, dann API-Tokens, dann API-Token generieren, mit der Berechtigung Lesen & Schreiben.",
    ru: "Security, затем API Tokens, затем Generate API Token, с правами Read & Write.",
  },
  "Send your bot any message first. This saves the form.": {
    de: "Schick deinem Bot zuerst irgendeine Nachricht. Das speichert das Formular.",
    ru: "Сначала напишите боту что угодно. Это сохраняет форму.",
  },
  "Sender address on your domain": { de: "Absenderadresse auf deiner Domain", ru: "Адрес отправителя на вашем домене" },
  "Server ready": { de: "Server bereit", ru: "Сервер готов" },
  Servers: { de: "Server", ru: "Серверы" },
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
  "Settings saved.": { de: "Einstellungen gespeichert.", ru: "Настройки сохранены." },
  Show: { de: "Anzeigen", ru: "Показать" },
  "Show outdated": { de: "Veraltete zeigen", ru: "Показать устаревшие" },
  "Shown on your Pushover dashboard": {
    de: "Steht auf deinem Pushover-Dashboard",
    ru: "Показан в вашей панели Pushover",
  },
  "Sign in": { de: "Anmelden", ru: "Войти" },
  "Sign out": { de: "Abmelden", ru: "Выйти" },
  Size: { de: "Größe", ru: "Размер" },
  "Some settings are missing. Nothing can be watched before they are complete.": {
    de: "Einige Einstellungen fehlen. Vorher kann nichts beobachtet werden.",
    ru: "Части настроек не хватает. Пока они не полные, следить нельзя.",
  },
  "Sort by": { de: "Sortieren nach", ru: "Сортировка" },
  "Start a new search": { de: "Neue Suche beginnen", ru: "Начать новый поиск" },
  "Start watching": { de: "Beobachtung starten", ru: "Начать слежение" },
  Started: { de: "Gestartet", ru: "Начало" },
  Status: { de: "Status", ru: "Статус" },
  "Step 1 of 2: connect your Hetzner project": {
    de: "Schritt 1 von 2: Hetzner-Projekt verbinden",
    ru: "Шаг 1 из 2: подключите проект Hetzner",
  },
  "Step 2 of 2: what to buy": { de: "Schritt 2 von 2: was gekauft wird", ru: "Шаг 2 из 2: что покупать" },
  "Still missing": { de: "Fehlt noch", ru: "Ещё не хватает" },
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
  "The catcher is already watching.": { de: "Die Beobachtung läuft bereits.", ru: "Слежение уже идёт." },
  "The catcher is not watching.": { de: "Es wird gerade nicht beobachtet.", ru: "Слежение не идёт." },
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
  "The new server": { de: "Der neue Server", ru: "Новый сервер" },
  "The new server is still being created.": {
    de: "Der neue Server wird noch erstellt.",
    ru: "Новый сервер ещё создаётся.",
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
  "The settings are not complete yet: Settings lists what is missing.": {
    de: "Die Einstellungen sind noch unvollständig: Unter Einstellungen steht, was fehlt.",
    ru: "Настройки ещё не полные: в «Настройках» видно, чего не хватает.",
  },
  "The settings cannot change while the catcher is watching, a paid test order runs or a new server is being created.":
    {
      de: "Die Einstellungen können sich nicht ändern, während beobachtet wird, eine bezahlte Testbestellung läuft oder ein neuer Server erstellt wird.",
      ru: "Настройки нельзя менять во время слежения, платного тестового заказа или пока создаётся новый сервер.",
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
  "Tick the box to confirm an action that spends money.": {
    de: "Setze das Häkchen, um eine Aktion zu bestätigen, die Geld kostet.",
    ru: "Поставьте галочку, чтобы подтвердить действие, которое стоит денег.",
  },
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
  "What it needs: a domain onboarded to Email Sending": {
    de: "Was es braucht: eine Domain mit Email Sending",
    ru: "Что нужно: домен, подключённый к Email Sending",
  },
  "What you are waiting for": { de: "Worauf du wartest", ru: "Чего вы ждёте" },
  Where: { de: "Wo", ru: "Где" },
  "Your address": { de: "Deine Adresse", ru: "Ваш адрес" },
  "Your earlier choices are kept. Only the token is asked for again, because it is deleted after every purchase.": {
    de: "Deine frühere Auswahl bleibt erhalten. Nur der Token wird neu verlangt, weil er nach jedem Kauf gelöscht wird.",
    ru: "Ваш прежний выбор сохранён. Заново нужен только токен: он удаляется после каждой покупки.",
  },
  "Your limit": { de: "Dein Limit", ru: "Ваш лимит" },
  "Your server {name} is being created": { de: "Dein Server {name} wird erstellt", ru: "Ваш сервер {name} создаётся" },
  "Your server {name} is ready": { de: "Dein Server {name} ist bereit", ru: "Ваш сервер {name} готов" },
  "Your server {name} was ordered, but its creation did not report success": {
    de: "Dein Server {name} wurde bestellt, aber seine Erstellung meldete keinen Erfolg",
    ru: "Сервер {name} заказан, но его создание не сообщило об успехе",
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
  no: { de: "nein", ru: "нет" },
  none: { de: "keiner", ru: "нет" },
  "not offered": { de: "nicht angeboten", ru: "нет в локации" },
  now: { de: "jetzt", ru: "сейчас" },
  "on your list, limit {cap}": { de: "auf deiner Liste, Limit {cap}", ru: "в вашем списке, лимит {cap}" },
  "order of {name}": { de: "Reihenfolge von {name}", ru: "порядок {name}" },
  outdated: { de: "veraltet", ru: "устарел" },
  paused: { de: "pausiert", ru: "на паузе" },
  price: { de: "Preis", ru: "цена" },
  "price limit for {name}": { de: "Preislimit für {name}", ru: "лимит цены для {name}" },
  "saved: leave empty to keep it": {
    de: "gespeichert: leer lassen, um es zu behalten",
    ru: "сохранено: оставьте пустым, чтобы не менять",
  },
  shared: { de: "geteilt", ru: "общий" },
  "sold out": { de: "ausverkauft", ru: "нет в наличии" },
  stopped: { de: "gestoppt", ru: "остановлен" },
  "then reload this page.": { de: "dann lade diese Seite neu.", ru: "затем обновите страницу." },
  watching: { de: "läuft", ru: "идёт" },
  "{currency} per month": { de: "{currency} pro Monat", ru: "{currency} в месяц" },
  "{name}: {type} in {location}, {price} {currency} per month, IPv4 {ip}": {
    de: "{name}: {type} in {location}, {price} {currency} pro Monat, IPv4 {ip}",
    ru: "{name}: {type} в {location}, {price} {currency} в месяц, IPv4 {ip}",
  },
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
  "{type} is on the catch list, up to {cap} {currency} per month. Change the limit in Settings.": {
    de: "{type} steht auf der Beobachtungsliste, bis {cap} {currency} pro Monat. Das Limit änderst du in den Einstellungen.",
    ru: "{type} в списке, до {cap} {currency} в месяц. Лимит меняется в «Настройках».",
  },
  "{type} is the only type on the catch list: add another before removing it.": {
    de: "{type} ist der einzige Typ auf der Beobachtungsliste: füge erst einen anderen hinzu.",
    ru: "{type} — единственный тип в списке: сначала добавьте другой.",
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

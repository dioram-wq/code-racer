# code-racer

[![CI](https://github.com/dioram-wq/code-racer/actions/workflows/ci.yml/badge.svg)](https://github.com/dioram-wq/code-racer/actions/workflows/ci.yml)

Type real code against the clock. code-racer is a TypeRacer-style game with a terminal look: you type generated snippets, and it tracks words per minute and accuracy. The aim is a small, well-tested way to practice typing speed and syntax.

## Roadmap

The project grows in small steps.

- [x] Monorepo scaffold (`shared` workspace, TypeScript)
- [x] WPM and accuracy calculation
- [x] Snippet generator (JavaScript, TypeScript, Python, Go, and Rust)
- [x] Typing engine (per-character correctness, backspace, finish detection)
- [x] Single-player race screen (snippet, character styles, live stats, result, next snippet, and language choice)
- [x] Express server and WebSocket rooms (join, leave, player list, race start, and progress)
- [x] Client progress protocol (build a progress message from the typing cursor, and fold room broadcasts into per-player progress)
- [x] Send typing progress from the race screen and show the other players
- [x] Send the race in progress to a player who joins late
- [x] Race results when everyone still in the room has finished, or the time limit is reached, then the room can start again
- [x] Show that finishing order on the race screen, and clear it when the next race starts
- [x] Typecheck and test in GitHub Actions
- [x] Lint in GitHub Actions
- [x] Show the countdown on the race screen and hold keystrokes until typing begins
- [x] Time a multiplayer race from the server start, so the live words per minute use the same clock as the results
- [x] Single-player personal bests (best words per minute per language, kept in the browser)
- [x] After a single-player race, show the characters mistyped most often (up to five expected characters, with space, newline, and tab written out; nothing on a clean run)
- [x] Single-player Escape restarts the current snippet, and Ctrl+Enter skips to a new one, with a terminal hint. A room race ignores both
- [x] Single-player recent runs (the last ten finishes, kept in the browser)
- [x] Single-player recent-run summary (average words per minute, average accuracy, and the best words per minute across the stored finishes; nothing when the list is empty)
- [x] Single-player clear recent runs (confirm, then drop the stored finishes; personal bests stay; the command is hidden when the list is empty)
- [x] After a single-player race, show a new personal best note when the run beats the stored best for that language, and the previous best it beat (nothing when it does not)
- [x] Single-player recent runs can show only the current language (a toggle between all and that language; the average, accuracy, and best follow the rows; all is the default; an empty list is unchanged)
- [x] Share the current room from the room panel (a copy invite link command; the link is ?room= and the room id, trimmed and uppercased like a join; opening it pre-fills the room id and does not join)
- [x] Room display names stay distinct (a blank name becomes player; a name already in the room gets a suffix such as "dio (2)", still at most 24 characters)
- [x] Room results show each finisher's words per minute and accuracy, and a player who did not finish before the time limit is listed as dnf
- [x] Room lobby ready (each player can mark ready or not ready; the player list shows it; the server broadcasts that list; a race still starts when any player asks and the room has at least two players)
- [x] A room race starts only when every player is ready (one player can still ask, and hears that another player is needed; with two or more, start stays hidden until every player is ready and the row says waiting for ready; a successful start clears the marks, so the next race waits for them again)
- [x] The room row counts who is ready and names who is not (while two or more players are waiting, the row says waiting for ready, then a count such as 1/2, then each display name that has not marked ready, in join order; one player, a room where everyone is ready, and a race already in progress do not show that count)
- [x] Remember the last room display name (the name field starts as the last name this browser joined with, saved once the room lists this player; nothing saved, or a value that cannot be read, stays guest; the saved name is trimmed the same way as a join, a blank field is saved as player, and a suffix the room adds is not saved)
- [x] A room race can start in a chosen language (the start message may name javascript, typescript, python, go, or rust; leaving it off still uses the whole catalog; a language the catalog does not have is rejected; the language row stays usable while the room is waiting, and a countdown or a race in progress keeps the shared snippet)
- [x] A room race does not repeat the snippet from the race just played (the next start skips that id when another snippet remains; the first race in a room, a later race in another language, and a selection with only one snippet still pick normally; each room remembers its own last snippet)
- [x] Remember the last selected language (the language row and the first single-player passage start as the last language this browser chose; nothing saved, a value that cannot be read, or a value that is not a race language stays any; choosing a language on the row saves it; a countdown or a race in progress still keeps the shared snippet)
- [x] Copy a finished single-player result (a copy result command after the passage is complete; the line is code-racer, the language, the rounded words per minute, the rounded accuracy, and the time; copied when the clipboard write succeeds, and could not copy when it fails; hidden while typing, during a countdown, and during a room race; starting a new snippet or race clears the status)
- [x] Local typing progress on the race screen (a terminal bar of filled and empty cells, the typed character count over the snippet length, and a rounded completion percentage from 0% to 100%; it updates as the player types, resets on restart, a new snippet, and a language change, stays at 0% during a room countdown, and reaches 100% when the passage is finished)
- [x] Copy finished room race standings (a copy standings command when the finishing order is on screen; the summary is code-racer, the room, the language, then one line per player with rank, display name, and rounded words per minute and accuracy, or dnf; copied when the clipboard write succeeds, and could not copy when it fails; hidden until a room race has finished; the next race, a new standings list, or leaving the room clears the status)
- [x] After a single-player race, show a words-per-minute timeline (a one-line sparkline of block characters sampled over the run, plus the peak and final words per minute; nothing while typing, during a countdown, or in a room race; cleared on restart, a new snippet, and a language change)
- [x] After a single-player race, the miss line names what was typed instead of each expected character (up to five substitutions, most misses first, written as the expected character, an arrow, and the typed character; the same expected character typed as two different characters is two rows; space, newline, and tab written out on both sides; nothing on a clean run)
- [x] Single-player personal bests for every language (the single-player screen lists javascript, typescript, python, go, and rust in that order, each with the stored best words per minute or none; the list updates when a finish writes a faster best; a room race hides it)
- [x] Single-player clear personal bests (confirm, then drop the stored bests; recent runs stay; the command is hidden when nothing is stored)
- [x] Single-player recent-run words-per-minute sparkline (a one-line sparkline of block characters for the finishes on screen, oldest first, scaled from zero to the peak of those finishes; it follows the language filter; nothing when the shown list is empty)
- [x] Single-player copy recent runs (a copy command on the recent line when the shown list is not empty; the text is code-racer, recent, the language when that filter is on, the average words per minute, the average accuracy, and the best words per minute, then one line per shown finish, newest first, with the language, the rounded words per minute, the rounded accuracy, and the UTC time; copied when the clipboard write succeeds, and could not copy when it fails; hidden when the shown list is empty, including a language with no finish; a room race hides the list; a new finish, a language filter change, or clearing the list clears the status)

The server accepts WebSocket room membership. A client joins a room by id with a player name, leaves, or disconnects, and the server broadcasts that room's player list. A player can mark ready or not ready. A join starts not ready. The server stores that mark and broadcasts the player list again. Ready is true on a player who has marked it, and absent when they have not. Any player in a room of at least two can start a race once every player is ready. A start while someone is not ready is rejected and leaves the marks that are already set. A successful start clears them, so the next race waits for ready again. The server picks a snippet, from the language named on that start when it names one, counts down for three seconds, and broadcasts the snippet and the start time. A start that leaves the language off still uses the whole catalog. The race screen shows the seconds left and ignores keystrokes until that start time. From that instant it times the passage until the passage is finished, including the wait before the first keystroke, and the live words per minute use that time. Once the race is running, a player can report a character position and how many incorrect insertions they have made, and the server broadcasts the position. The client builds that report from the typing cursor and the miss log, and folds the player list, the race start, and those broadcasts into a position and finished flag for each player who is still in the room. While a room link is connected, and the passage on screen is that race's snippet, the race screen sends a cursor that has moved forward, with the incorrect-insertion count. The first one goes out immediately. Another one inside the next tenth of a second is held, and the newest is what goes out when that interval ends. Reaching the end of the snippet is sent at once. A cursor that does not move forward is not sent. Under the passage, the local player's progress bar shows that cursor, and the screen lists every other player with a terminal bar. Until a snippet is known, that list also says ready or not ready. While two or more players are waiting, the room row says waiting for ready, how many have marked it, and the display names that have not, in join order. A room row on the screen opens the socket: a name and a room id join `ws://<page-host>:3001` (or `wss` when the page is https), the join carries a player id the screen generated, and start asks the server to begin in the language selected on the row. Any leaves that field off. While the room is waiting, the language row can still change. The race-start frame replaces the passage with that snippet. Until the passage is finished, the language buttons do not load a different one. Leave closes the socket. A player who joins while a race is counting down or running receives that race's snippet and start time, and the current position of anyone who has already reported, so the passage and the other players' bars are on screen. When every player still in the room has finished, or five minutes have passed since typing began, the server broadcasts the finishers with words per minute and accuracy, then anyone still in the room who had not finished, and the room is waiting again. The race screen clears that race, so the room can start again once every player is ready, and lists those rows under the passage. A finisher's row is the place, the time, the words per minute, and the accuracy. A player who did not finish is marked dnf. The local player's row is marked. The list is cleared when the next race starts. While those rows are on screen, `copy standings` writes `code-racer`, the room, the language, and one line per player in finishing order. A finisher's line is the place, the display name, and the rounded words per minute and accuracy. A player who did not finish is `dnf`. The command says copied when the write succeeds, and could not copy when it fails. Starting the next race, a new standings list, or leaving the room clears that status.

## Develop

Node.js 20 or newer.

```bash
npm install
npm test
npm run lint
npm run dev -w @code-racer/client
npm start -w @code-racer/server
```

`npm test` and `npm run typecheck` run in every workspace. The dev script starts the Vite client at <http://localhost:5173>. It starts on the last language this browser chose, or any when nothing usable is saved, with a language row for JavaScript, TypeScript, Python, Go, Rust, or any. Choosing a language loads a fresh passage from that set, resets the typing state and the clock, and saves that choice. Any uses the whole catalog. Nothing saved, a saved value that cannot be read, or a value that is not a race language starts as any. The screen colors each character as you type, and shows elapsed time, words per minute, and accuracy. Under the passage, a terminal bar shows the local player's progress: `#` for a filled cell and `-` for an empty one, the typed count over the snippet length, and that fraction rounded to a percentage from `0%` to `100%`. The bar updates as the player types, including a backspace, and it resets when the passage starts over on a restart, a new snippet, or a language change. A room countdown keeps it at `0%`. Finishing the passage fills the bar and reads `100%`. The current language is shown next to the snippet title. On a single-player passage the clock starts on the first keystroke and stops when the passage is finished. In a room race the clock runs from the server's start instead, including the time before the first keystroke, and stops when that passage is finished. The finished line shows the final words per minute, accuracy, and time. On a single-player finish, `copy result` writes `code-racer · <language> · <wpm> wpm · <accuracy>% · <time>` to the clipboard, with the same rounding as that line. The command says copied when the write succeeds, and could not copy when it fails. It is hidden while typing, during a countdown, and during a room race. Starting a new snippet or race clears that status. Under that line, a single-player finish shows a words-per-minute timeline: a one-line sparkline of block characters sampled over the run, then the peak and the final words per minute, each rounded to the nearest integer. The sparkline scales from zero to the peak of that run, and a longer run keeps the highest sample in each sparkline cell. Nothing is shown while typing, during a countdown, or in a room race. A restart, a new snippet, or a language change clears the samples. Under that, a single-player finish lists the substitutions mistyped most often, up to five. Each row is the expected character, an arrow, and what was typed instead. A wrong insertion still counts after it is backspaced, and a second attempt counts again. The same expected character typed as two different characters is two rows. Ties stay in the order that substitution was first mistyped. Space, newline, and tab are written out on both sides of the arrow. A clean run shows nothing, and a room race does not show the list. Under that, the same finish shows the best words per minute saved for the snippet's language. The figure is that result's words per minute, rounded to an integer. A faster finish replaces the saved best and the line says it is a new best. An empty or unreadable saved value counts as no best yet. A room race does not change the saved bests. Under that line, the same finish shows a new personal best note when this result replaced a stored best for the snippet's language. The note names the language, this result's words per minute, and the previous best. A first best, a tie, a slower finish, and a room race show nothing. Below the shortcut hint, the single-player screen lists the last ten single-player finishes, newest first. Each row is the language, the rounded words per minute, the rounded accuracy, and the UTC time the finish was saved. The list says none yet when nothing is saved. When at least one finish is stored, a line above those rows shows the average words per minute, the average accuracy, and the best words per minute. Each average is the mean of the stored figures, rounded to the nearest integer, and a mean that lands on a half rounds away from zero. Under that summary, a one-line sparkline of block characters shows the words per minute of those finishes, oldest first, scaled from zero to the peak of those finishes. An empty list shows no summary line and no sparkline. When the list is not empty, that recent line also offers `all` and the language of the passage on screen. `all` is selected at first. It lists every stored finish, and the summary and the sparkline are those finishes. Choosing the language lists only finishes in that language, newest first, and the summary and the sparkline are those rows. A language with no stored finish says none in that language, and the switch stays. An empty list has no switch and still says none yet. When the shown list is not empty, that recent line also offers `copy`. The text is `code-racer`, `recent`, the language when that filter is on, the average words per minute, the average accuracy, and the best words per minute, then one line per shown finish, newest first, with the language, the rounded words per minute, the rounded accuracy, and the UTC time. The command says copied when the write succeeds, and could not copy when it fails. It is hidden when the shown list is empty, including a language with no finish. A new finish, a language filter change, or clearing the list clears that status. On that same recent line, when the list is not empty, `clear` asks `clear recent?` and waits for yes or no. Yes replaces the stored finishes with an empty list, and the screen says none yet. No leaves the list. The command is hidden when nothing is stored. Personal bests are a different saved value and stay. A missing or unreadable saved value is an empty list. A room race does not add a row, and the list is hidden while a room is joined. Above that list, the single-player screen shows the stored best words per minute for every catalog language, in the order javascript, typescript, python, go, and rust. A language with no stored best says none. A finish that writes a faster best updates that row. On that bests line, when at least one best is stored, `clear` asks `clear bests?` and waits for yes or no. Yes replaces the stored bests with none for every language. No leaves them. The command is hidden when nothing is stored. Recent runs are a different saved value and stay. A room race hides the list. Next snippet, Enter, or Tab loads a different passage in the chosen language and resets the typing state and the clock. On a single-player passage, Escape restarts that same snippet and clears the typing buffer and the clock. Tab is not the restart key: the snippets contain tab characters, and Tab inserts one while the passage is open. Ctrl+Enter, or Cmd+Enter, skips to a different snippet in the chosen language before or after a finish. A dim line under the passage reads `esc restarts · ctrl+enter skips`. A room race hides that line and ignores both shortcuts. The room row under the prompt joins a room on the server. The name field starts as the last name this browser joined with. That name is saved once the room lists this player. Nothing saved, or a saved value that cannot be read, starts as guest. The saved name is trimmed, a blank field is saved as player, and a suffix the room adds later is not saved. Leaving the field blank still joins as player. When the room already has that name, the prompt and the room row show the suffixed name, such as guest (2). An empty or invalid room id is rejected before a socket opens. A page opened with `?room=` and a room id shows that id in the room field after it is trimmed and uppercased. An id that fails those rules leaves the field empty. The page does not join by itself. After the join, the row shows the room, a copy invite link command, and anyone else in the room is listed under the passage. While the room is waiting, that row also shows ready or not ready and a command that switches this player's mark. Start is on that row when fewer than two players are listed, or when every player is ready. That start sends the language selected on the row, and leaves the language off when the row says any. Otherwise the row says waiting for ready, then how many players are ready out of the room, then each display name that has not marked ready, in join order. The list under the passage shows the same mark for everyone else until a snippet is known. The invite command copies the page address with `?room=` and that room id, trimmed and uppercased the same way as a join. The row says copied when the link is written, and could not copy when the write fails. Start is rejected while the room has fewer than two players, and while anyone in a larger room is not ready. When the race begins, the passage becomes the server's snippet. Until typing begins, the screen shows the seconds left and ignores keystrokes. When the race ends, the start button comes back. Finishers are listed with place, time, words per minute, and accuracy, and a player who did not finish is marked dnf, until the next race starts. While those rows are on screen, `copy standings` writes that finishing order as plain text. The command says copied when the write succeeds, and could not copy when it fails. Starting the next race, a new standings list, or leaving the room clears that status. Leave returns to the form. If the socket never opens, or drops, the row says so and the form comes back.

`npm start -w @code-racer/server` listens on port 3001, or on `PORT` when that variable is set. `GET http://localhost:3001/health` returns `{ "ok": true }`. A WebSocket on the same port speaks the room protocol below. Rooms stay in memory inside that process.

## Rooms

The socket URL is `ws://localhost:3001` (or whatever `PORT` is). The race screen uses the page host with that port, and `wss` when the page is https. Each message is one JSON object. Room ids are 1 to 16 letters or digits, matched without case, so `ab12` and `AB12` are the same room. A typed id can use any letter or digit, including 0, O, 1, I, and L, which generated room codes leave out. The first join creates the room. Player names are trimmed and must be at most 24 characters. A blank name is stored as player. A name already used in that room is stored with a numeric suffix, so a second dio is dio (2). The suffix stays inside 24 characters by shortening the name. Another room can use the same name, and a player who leaves frees it. The player list and the race results use that stored name. A join may include a player id of 1 to 64 letters, digits, or hyphens; the server uses it when it is present and still free, and assigns one when it is absent. A connection is in one room at a time, and a player id can be in only one room.

A client joins:

```json
{ "type": "join", "roomId": "ab12", "name": "Ada" }
```

The same join can name the player id. The race screen always does, so it can tell its own row from the others. The id is trimmed and keeps its case. Extra fields are ignored:

```json
{ "type": "join", "roomId": "ab12", "name": "Ada", "playerId": "6f0c8c3a-1b2e-4d5f-9a6b-7c8d9e0f1a2b" }
```

A client leaves:

```json
{ "type": "leave" }
```

Closing the socket leaves the room too. Whenever the player list changes, everyone still in the room receives the list in join order. A player who has marked ready is listed with `ready` true. The field is absent when they have not:

```json
{
  "type": "players",
  "roomId": "AB12",
  "players": [
    { "id": "…", "name": "Ada", "ready": true },
    { "id": "…", "name": "Bea" }
  ]
}
```

A client marks ready or not ready. Extra fields are ignored. The socket has to be in a room. The server stores the mark and broadcasts the player list. Sending the same mark again broadcasts that list again. A join starts not ready. Leaving drops the mark. A start is rejected until every player is ready, and that rejection leaves the marks already set. A successful start clears them.

```json
{ "type": "ready", "ready": true }
```

Any player in the room can start a race. The room is the socket's current room. A start may name a catalog language, and the snippet is then chosen from that language. Leaving `language` off still uses the whole catalog. `any` is not a language on the wire. Extra fields are ignored:

```json
{ "type": "start" }
```

```json
{ "type": "start", "language": "rust" }
```

A language that is not javascript, typescript, python, go, or rust is `malformed`, and the room stays as it was.

The room needs at least two players, every one of them ready, and it holds one race at a time. The server picks a snippet from the shared catalog, in the named language when the start included one, counts down for three seconds, and broadcasts this to everyone still in the room:

```json
{
  "type": "race-start",
  "roomId": "AB12",
  "snippet": {
    "id": "ts-clamp",
    "language": "typescript",
    "title": "Clamp a number",
    "code": "function clamp(value: number, min: number, max: number): number {\n  return Math.min(Math.max(value, min), max);\n}"
  },
  "startsAt": 1700000003000
}
```

`snippet` is a catalog passage: `id`, `language`, `title`, and the exact `code`. `startsAt` is Unix time in milliseconds. Until that instant the race is counting down. At that instant it is racing. A player who joins while the race is counting down or racing receives this same frame on their socket, with the snippet and `startsAt` already chosen. The other players are not sent it again.

The race screen counts that wait in whole seconds, rounded up. While `startsAt` is still ahead it shows the seconds left and ignores keystrokes, so the snippet stays untyped until the server will accept progress. At `startsAt` the line goes away and typing counts. The clock and the live words per minute start then too, and they stop when the local passage is finished. The results table still uses the finish the server accepted. A player who joins after that instant does not see the countdown.

While the race is running, a player reports how many characters they have typed. `position` counts characters in `snippet.code`, from 0 through that code's length. `errors`, when present, is how many incorrect insertions they have made, including ones later deleted with backspace. Extra fields are ignored:

```json
{ "type": "progress", "position": 12, "errors": 1 }
```

A report without `errors` is still accepted. The server keeps the greatest count it has accepted for that player, and a missing count leaves the stored one alone. The race screen always sends the count. The server accepts this only once `startsAt` has been reached. A report while the room is waiting, or still counting down, is rejected. `position` has to be a non-negative integer no greater than the snippet length, and it cannot move backward from that player's last accepted report. The same position may be sent again. Reaching the snippet length marks that player finished. Everyone still in the room receives the position and the finished flag. The incorrect-insertion count is not on that broadcast:

```json
{
  "type": "progress",
  "roomId": "AB12",
  "playerId": "…",
  "position": 12,
  "finished": false
}
```

`finished` is true when `position` equals the length of `snippet.code`. A player who joins during the race also receives one `progress` frame for each player who already has an accepted position, in join order, with that position and finished flag. Someone who has not reported is left at 0. Those frames go to the joining socket only. A player who leaves and joins again starts back at position 0, and still receives the current race and the other players' positions.

The race ends when every player still in the room has finished, or when five minutes have passed since `startsAt`. The server broadcasts the results and the room is waiting, so a later `start` can begin another race. A player who left is left out. Someone still in the room who had not finished when the time limit ended the race is listed after the finishers. If the room is empty, `results` is empty and the room is still waiting. A progress report after that is `race-not-running`.

```json
{
  "type": "race-results",
  "roomId": "AB12",
  "results": [
    {
      "playerId": "…",
      "name": "Bea",
      "finished": true,
      "place": 1,
      "timeMs": 15000,
      "wpm": 48,
      "accuracy": 96
    },
    { "playerId": "…", "name": "Ada", "finished": false }
  ]
}
```

`results` lists finishers first, then anyone still in the room who had not finished, in join order. `name` is the display name stored when that player joined, including a suffix such as "Bea (2)" when the room added one. For a finisher, `finished` is true, `place` starts at 1, and `timeMs` is how long after `startsAt` that finish was accepted. Two finishes in the same millisecond keep the order they were accepted. `wpm` is the shared words-per-minute figure for the whole snippet over `timeMs`. `accuracy` is the shared accuracy figure: the snippet length, divided by that length plus the incorrect insertions reported for that player, times 100. Neither figure is rounded. A finish with no reported mistakes is 100 accuracy. A finish at `startsAt` is 0 words per minute, which is what that formula returns when no time has elapsed. A player with `finished` false has no place, time, words per minute, or accuracy. The sockets still in the room receive this after the progress or player-list frame that ended the race.

The client keeps a view of these broadcasts in `client/src/net/race-protocol.ts`. `progressMessage` builds the outgoing report from the typing cursor and the miss log. `applyServerRoomMessage` folds a `players`, `race-start`, or `progress` frame into a position and `finished` flag for each player still in the room, and keeps a ready mark from the player list until a race starts or a later list drops it. A `race-results` frame stores that finishing order, including accuracy and anyone who did not finish, clears the snippet, and sets every remaining player back to the start, so another start can be asked once every player is ready. `client/src/race-countdown.tsx` is the seconds left until `startsAt`. The race screen shows that line above the passage and ignores keystrokes while it is still holding. A tenth-of-a-second tick that stays on the same second does not render again. `client/src/race-room-clock.ts` measures that race from `startsAt` until the passage on screen is finished. The readout uses that elapsed time while the passage is the race snippet, and it keeps the finished reading after the room clears the race. `client/src/race-results.tsx` draws those rows under the passage. A finisher shows place, name, finish time, words per minute, and accuracy. Time is floored to a tenth of a second. Words per minute and accuracy are rounded to the nearest integer, matching the live readout. A player who did not finish shows dnf instead of a place, and `--` for the time and the scores. The row for this socket's player id is marked. An empty list says nobody finished. While those rows are on screen, the section offers copy standings. A later race-start, or a player list for a different room, clears the places. `client/src/race-standings-copy.ts` formats that finishing order as `code-racer`, the room, the language, and one line per player, then copies it. Copied when the clipboard write succeeds, and could not copy when it fails. The next race, a new standings list, or leaving the room clears the status. The race-start a late joiner receives is folded before the progress frames that follow it, so the passage and the bars show the race already in progress. An `error`, or a frame the module cannot read, leaves that view unchanged. `client/src/net/progress-report.ts` decides which of those cursors to send. `client/src/net/room-session.ts` builds the join, including the player id, and decides which frames to write, including the ready mark once the join is acknowledged and the selected language on start when that row is not any. `client/src/net/use-room-connection.ts` opens the socket. `client/src/net/use-race-progress.ts` folds the frames from that link and sends them while the passage on screen is the race snippet. `client/src/race-room.ts` swaps the passage for the race snippet. The language row can change while the room is still waiting, and it stays on the race snippet until that buffer is finished. `client/src/remembered-language.ts` reads the last language this browser chose, and the language row starts with it. A missing, unreadable, or invalid value is any. Choosing a language on the row saves it. `client/src/room-invite.ts` builds `?room=<id>` for this page and reads that id back into the join field. An invalid id is ignored, and the link does not join by itself. `client/src/room-name.ts` reads the last display name this browser joined with, and the name field starts with it. A missing or unreadable value is guest. The name is saved once the room lists this player. It is the name the join sent: trimmed, and a blank field is saved as player. A suffix the room adds is not saved. `client/src/room-join.tsx` is the room row, including the copy invite link command and, while the room is waiting, the ready mark and the command that switches it. Start is offered there when fewer than two players are listed, or when every player is ready. Otherwise the row says waiting for ready, then how many players are ready out of the room, then each display name that has not marked ready, in join order. `client/src/race-standings.tsx` renders the other players under the passage. Before a snippet is known, each row says ready or not ready. The local player is left out of that list because the join named this socket's id.

A message the server cannot apply is answered on that socket only:

```json
{ "type": "error", "code": "malformed", "message": "Expected JSON" }
```

`code` is `malformed`, `invalid-room`, `invalid-player`, `already-joined`, `not-in-room`, `not-enough-players`, `not-ready`, `race-in-progress`, `race-not-running`, or `invalid-progress`. `malformed` covers a frame that is not a join, leave, start, ready, or progress object, including binary frames, a ready field that is not a boolean, a start `language` that is not javascript, typescript, python, go, or rust, a progress position that is not a non-negative integer, a progress `errors` count that is not a non-negative integer, and a `playerId` that is not a string. `invalid-player` is a name longer than 24 characters, or a supplied player id that fails its length and character rules. A blank name is stored as player. `already-joined` means this socket is already in a room, or the supplied player id is already in one. `not-enough-players` means the room has fewer than two players. `not-ready` means the room has enough players and one of them has not marked ready. `race-in-progress` means this room already has a countdown or a race. `race-not-running` means a progress report arrived while the room was waiting or still counting down. `invalid-progress` means the position is past the end of the snippet or behind that player's last report.

## Layout

| Path | Role |
| --- | --- |
| `shared/` | Pure TypeScript game logic (stats, snippet selection, and the typing engine) and the room message types, shared by the client and the server |
| `shared/src/typing.ts` | Keystrokes, per-character correctness, cursor, errors, the miss log (wrong insertions kept after backspace), the substitutions mistyped most often, and finish |
| `shared/src/room-messages.ts` | JSON room protocol: join (with an optional player id), leave, start (with an optional language), ready, progress, the player-list broadcast (with a ready mark when a player has set one), the race-start broadcast, the progress broadcast, the race-results broadcast, and error codes |
| `server/` | Express app and WebSocket rooms. `createApp()` serves `GET /health`. The start script listens on `PORT` (default 3001) and attaches the room socket to that HTTP server |
| `server/src/rooms.ts` | In-memory rooms: create a short code, join an existing code, open a room by id, leave, list players, assign a distinct display name, mark a player ready or not ready, start a race once every player is ready, in the language that start named when it named one, and then clear those marks, record each player's progress and incorrect insertions while it is running, list those positions, and end the race with finishing order, time, words per minute, accuracy, and anyone who did not finish |
| `server/src/rooms-socket.ts` | WebSocket transport: join, leave, disconnect, mark ready, start a race in the language the start named, report progress, broadcast the player list, race start, progress, and race results, and send the current race to a player who joins during it |
| `client/` | React and Vite race screen. Renders a shared snippet with pending, correct, incorrect, and cursor styles, plus a live clock, WPM, and accuracy. Under the passage, a terminal bar shows the local player's typing progress, with the typed count and a rounded percentage. A language row filters the catalog. The row and the first single-player passage start as the last language this browser chose, or any when nothing usable is saved. A finished passage shows the result, a words-per-minute timeline on a single-player run, the substitutions mistyped most often on a single-player run, and the best single-player words per minute for that language. When that finish replaced a stored best, a note names the previous one. The single-player screen lists the stored best for every catalog language, or none when that language has no best yet. Clear on that list asks, then drops the stored bests. Recent runs stay. A single-player finish also offers copy result, which writes that language, the rounded words per minute, the rounded accuracy, and the time as one line. The single-player screen lists the last ten single-player finishes, with their average words per minute, average accuracy, and best words per minute when the list is not empty, plus a words-per-minute sparkline of those finishes. Those rows, that summary, and that sparkline can be limited to the passage language. Copy on that list writes those shown finishes as plain text. Clear on that list asks, then drops the stored finishes. Personal bests stay. It can load another snippet in the chosen language. Escape restarts the current single-player snippet, and Ctrl+Enter skips to another. A room row joins a server room, copies an invite link for that room, marks this player ready or not ready while the room is waiting, starts the race in the language selected on the row once every player is ready (any leaves the language off; until every player is ready, the row says waiting for ready, the count of who has marked it, and the names that have not), loads that snippet, lists the other players under the passage, shows ready or not ready on that list until a snippet is known, shows the countdown until typing begins, and shows the finishing order, with words per minute and accuracy, when the race ends. A player who did not finish is marked dnf. While those rows are on screen, copy standings writes that finishing order as plain text. Opening a `?room=` link pre-fills the room id and does not join. The name field starts as the last name this browser joined with |
| `client/src/net/race-protocol.ts` | Builds the outgoing progress message from the typing cursor and the miss log, folds player, race-start, and progress broadcasts into a per-player position, finished flag, and ready mark, drops that mark when a race starts, and stores the finishing order, accuracy, and anyone who did not finish when results arrive |
| `client/src/net/progress-report.ts` | Decides which cursors are worth a progress report: ahead of the last send, held for a tenth of a second, then flushed. The finish is sent at once |
| `client/src/net/use-race-progress.ts` | While a room link is connected, folds server frames and sends the throttled cursor for the snippet on screen |
| `client/src/net/room-session.ts` | Join message, socket URL, and the pure session that decides what to send, including a ready mark once the join is acknowledged and the selected language on start when the row is not any |
| `client/src/net/use-room-connection.ts` | Opens the WebSocket, joins, sends a ready mark, and exposes the room link once the player list names this socket |
| `client/src/race-room.ts` | Replaces the passage with the race snippet. The language row can change while the room is waiting, and it stays on the race snippet until the buffer is finished |
| `client/src/room-invite.ts` | Builds `?room=<id>` for the current page and reads that id back to pre-fill the join field. The id is trimmed and uppercased like a join. An invalid id is ignored, and the link does not join by itself |
| `client/src/room-name.ts` | Last room display name, kept in the browser. The name field starts with it. A missing or unreadable value is guest. The stored name is the one a join sends: trimmed, and a blank field becomes player. A suffix the room adds is not stored. It is written once the room lists this player |
| `client/src/room-join.tsx` | Room row: name, room id, join, the copy invite link command, the ready mark and the command that switches it while the room is waiting, start when the room is ready for it (otherwise waiting for ready, with that count and those names), and leave. The name field starts as the last name this browser joined with |
| `client/src/race-standings.tsx` | Terminal bars for every player except the local one. Before a snippet is known, each row says ready or not ready |
| `client/src/typing-progress.tsx` | Local player's terminal progress bar, typed character count, and rounded completion percentage. A room countdown stays at 0%. Finishing the passage reads 100% |
| `client/src/race-countdown.tsx` | Seconds left until a multiplayer race accepts keystrokes, and the line that shows them |
| `client/src/race-room-clock.ts` | Elapsed time for a room race, from the server's start until the local passage finishes |
| `client/src/race-results.tsx` | Terminal table of place, name, finish time, words per minute, and accuracy after a race, with a dnf row for a player who did not finish and the local row marked. While those rows are on screen, the section offers copy standings |
| `client/src/race-characters.ts` | Maps typing-engine state onto those character styles |
| `client/src/race-stats.ts` | Starts and stops the single-player race clock, and formats WPM, accuracy, and elapsed time. A room race formats those labels from the elapsed time the room clock measured |
| `client/src/race-result-copy.ts` | Formats a finished single-player race as `code-racer · <language> · <wpm> wpm · <accuracy>% · <time>` and copies that line. The command is shown only after a single-player finish. Copied when the clipboard write succeeds, and could not copy when it fails. Starting a new snippet or race clears the status |
| `client/src/race-wpm-timeline.tsx` | Samples live words per minute over a single-player run and, after the finish, shows a one-line sparkline of block characters plus the peak and the final words per minute. Hidden while typing, during a countdown, and in a room race. A restart, a new snippet, or a language change clears the samples |
| `client/src/race-standings-copy.ts` | Formats finished room race standings as `code-racer`, the room, the language, and one line per player in finishing order: rank, display name, and rounded words per minute and accuracy, or dnf. The command is shown only while those standings are on screen. Copied when the clipboard write succeeds, and could not copy when it fails. The next race, a new standings list, or leaving the room clears the status |
| `client/src/race-misses.tsx` | The substitutions mistyped most often, under a finished single-player result: the expected character, an arrow, and what was typed instead. Space, newline, and tab are written out. A clean run renders nothing |
| `client/src/personal-bests.tsx` | Best single-player words per minute for each language, kept in the browser, and the line under a finished result that says new best or the current best. When a finish replaces a stored best, a note under that line names the previous best. A first best, a tie, a slower finish, and a room race leave the note off. The single-player screen also lists every catalog language with that stored best, or none when nothing is saved. Clear on that list asks, then drops the stored bests. Recent runs stay. The command is hidden when nothing is stored. A room race hides that list |
| `client/src/recent-runs.tsx` | The last ten single-player finishes, kept in the browser, and the list on the single-player screen. When that list is not empty, a line above the rows shows the average words per minute, the average accuracy, and the best words per minute, a sparkline of those finishes' words per minute sits under that summary, copy writes the shown finishes, and clear asks before it drops those finishes. The same line can limit the rows, that summary, that sparkline, and that copy to the language of the passage. All is selected at first. A language with no finish says none in that language. An empty list has no language switch, no sparkline, and no copy command. Personal bests stay. Clear is hidden when the list is empty. A room race is not recorded. An empty or unreadable saved value is an empty list |
| `client/src/recent-runs-copy.ts` | Formats the shown single-player recent runs as `code-racer`, `recent`, the language when that filter is on, the average words per minute, the average accuracy, and the best words per minute, then one line per finish, newest first: language, rounded words per minute, rounded accuracy, and UTC time. The command is shown only when that shown list is not empty. Copied when the clipboard write succeeds, and could not copy when it fails. A new finish, a language filter change, or clearing the list clears the status |
| `client/src/race-passage.ts` | Picks the next snippet without an immediate repeat, resets the typing state and clock, and formats the finished result |
| `client/src/race-controls.ts` | Single-player Escape restarts the snippet on screen. Ctrl+Enter or Cmd+Enter skips to another snippet in the chosen language. A joined room ignores both. The screen shows the hint "esc restarts · ctrl+enter skips" |
| `client/src/race-language.ts` | Picks the next snippet for JavaScript, TypeScript, Python, Go, Rust, or any, without an immediate repeat, and resets the passage when the language changes |
| `client/src/remembered-language.ts` | Last language chosen on the race screen, kept in the browser. The language row and the first single-player passage start with it. A missing, unreadable, or invalid value is any. Choosing a language on the row saves it. A countdown or a race in progress does not write it |

## Credit

code-racer is built with AI pair programming. Cursor agents write the increments under Diogo's direction.

## License

[MIT](./LICENSE)

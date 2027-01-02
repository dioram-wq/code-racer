import { backspace, typeCharacter, type TypingState } from "@code-racer/shared";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  joinRoomFailure,
  newPlayerId,
  roomJoinBlocker,
  roomJoinMode,
  roomSocketUrl,
} from "./net/room-session.js";
import { useRoomConnection, type RoomJoinRequest } from "./net/use-room-connection.js";
import { useRaceProgress } from "./net/use-race-progress.js";
import { raceCharacters } from "./race-characters.js";
import {
  applySinglePlayerPassageAction,
  SINGLE_PLAYER_SHORTCUT_HINT,
  singlePlayerPassageAction,
} from "./race-controls.js";
import { nextCountdownSample, raceCountdown, RaceCountdownLine } from "./race-countdown.js";
import { nextRaceLimitSample, raceLimit, RaceLimitLine } from "./race-limit.js";
import {
  adoptRacePassage,
  formatRaceHint,
  racePassageIsOnScreen,
  roomRaceHoldsPassage,
} from "./race-room.js";
import { sampleRoomRaceClock, syncRoomRaceClock, type RoomRaceClock } from "./race-room-clock.js";
import { RaceResults } from "./race-results.js";
import {
  copyRaceResult,
  raceResultClipboard,
  raceResultCopyVisible,
  type RaceResultCopyStatus,
} from "./race-result-copy.js";
import {
  copyRaceStandings,
  raceStandingsClipboard,
  raceStandingsCopyKey,
  raceStandingsCopyStatus,
  raceStandingsCopyVisible,
  type RaceStandingsCopyStatus,
} from "./race-standings-copy.js";
import { RaceStandings } from "./race-standings.js";
import { TypingProgressLine, typingProgress } from "./typing-progress.js";
import { draftRoomFromInvite, roomInviteUrl } from "./room-invite.js";
import { DEFAULT_ROOM_DRAFT_NAME, loadRoomName, saveRoomName } from "./room-name.js";
import { RoomJoin, roomReadyWait, roomStartReady } from "./room-join.js";
import {
  advanceLanguagePassage,
  changeLanguagePassage,
  RACE_LANGUAGES,
  selectSnippetForLanguage,
  type LanguagePassage,
  type RaceLanguage,
} from "./race-language.js";
import {
  DEFAULT_RACE_LANGUAGE,
  loadRememberedLanguage,
  saveRememberedLanguage,
} from "./remembered-language.js";
import {
  clearPersonalBests,
  commitPersonalBest,
  loadPersonalBests,
  PersonalBestBreakdown,
  PersonalBestLine,
  PersonalBestNote,
  type PersonalBestClearPrompt,
  type PersonalBestOutcome,
  type PersonalBests,
  type PersonalBestStore,
} from "./personal-bests.js";
import {
  copyPersonalBests,
  personalBestsClipboard,
  personalBestsCopyKey,
  personalBestsCopyStatus,
  personalBestsCopyVisible,
  type PersonalBestsCopyStatus,
} from "./personal-bests-copy.js";
import {
  clearRecentRuns,
  commitRecentRun,
  filterRecentRuns,
  loadRecentRuns,
  RecentRuns,
  singlePlayerFinishId,
  type RecentClearPrompt,
  type RecentRun,
  type RecentRunScope,
  type RecentRunStore,
} from "./recent-runs.js";
import {
  copyRecentRuns,
  recentRunsClipboard,
  recentRunsCopyKey,
  recentRunsCopyStatus,
  recentRunsCopyVisible,
  type RecentRunsCopyStatus,
} from "./recent-runs-copy.js";
import { MissedCharacters } from "./race-misses.js";
import { isNextSnippetKey, openPassage } from "./race-passage.js";
import {
  EMPTY_WPM_TIMELINE_RUN,
  syncWpmTimelineSamples,
  WpmTimeline,
  wpmTimelineRecording,
  wpmTimelineRunKey,
  wpmTimelineVisible,
} from "./race-wpm-timeline.js";
import {
  advanceRaceTiming,
  isRaceClockRunning,
  liveRaceStats,
  liveRaceStatsForElapsed,
  systemRaceClock,
} from "./race-stats.js";

/** Labels are tenths of a second, so the screen samples the clock at that rate. */
const RACE_CLOCK_TICK_MS = 100;

function readRecentRuns(): readonly RecentRun[] {
  try {
    return loadRecentRuns(window.localStorage);
  } catch {
    return [];
  }
}

function readPersonalBests(): PersonalBests {
  try {
    return loadPersonalBests(window.localStorage);
  } catch {
    return {};
  }
}

function readRoomName(): string {
  try {
    return loadRoomName(window.localStorage);
  } catch {
    return DEFAULT_ROOM_DRAFT_NAME;
  }
}

function readRememberedLanguage(): RaceLanguage {
  try {
    return loadRememberedLanguage(window.localStorage);
  } catch {
    return DEFAULT_RACE_LANGUAGE;
  }
}

function openingRace(): LanguagePassage {
  const language = readRememberedLanguage();
  return {
    language,
    session: openPassage(selectSnippetForLanguage(language)),
  };
}

function isTypingKey(key: string): boolean {
  return key === "Backspace" || key === "Enter" || key === "Tab" || key.length === 1;
}

function applyTypingKey(state: TypingState, key: string): TypingState {
  if (key === "Backspace") {
    return backspace(state);
  }
  if (key === "Enter") {
    return typeCharacter(state, "\n");
  }
  if (key === "Tab") {
    return typeCharacter(state, "\t");
  }
  return typeCharacter(state, key);
}

function keepScreenFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

function LanguageChoices({
  language,
  disabled,
  onChoose,
}: {
  language: RaceLanguage;
  disabled: boolean;
  onChoose: (language: RaceLanguage) => void;
}) {
  return (
    <div className="lang-row" role="radiogroup" aria-labelledby="snippet-language-label">
      <span className="lang-label" id="snippet-language-label">
        lang
      </span>
      {RACE_LANGUAGES.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={choice === language}
          className="lang-choice"
          disabled={disabled}
          title={disabled ? "The race snippet stays on screen" : undefined}
          onMouseDown={keepScreenFocus}
          onClick={() => {
            onChoose(choice);
          }}
        >
          {choice}
        </button>
      ))}
    </div>
  );
}

export function App() {
  const screenRef = useRef<HTMLElement>(null);
  const [race, setRace] = useState<LanguagePassage>(openingRace);
  const [draftName, setDraftName] = useState(() => readRoomName());
  const [draftRoom, setDraftRoom] = useState(() => draftRoomFromInvite(window.location.search));
  const [localError, setLocalError] = useState<string | undefined>(undefined);
  const [inviteCopy, setInviteCopy] = useState<
    { readonly roomId: string; readonly text: string } | undefined
  >(undefined);
  const [resultCopy, setResultCopy] = useState<
    { readonly finishId: string; readonly text: RaceResultCopyStatus } | undefined
  >(undefined);
  const [standingsCopy, setStandingsCopy] = useState<
    { readonly key: string; readonly text: RaceStandingsCopyStatus } | undefined
  >(undefined);
  const [recentCopy, setRecentCopy] = useState<
    { readonly key: string; readonly text: RecentRunsCopyStatus } | undefined
  >(undefined);
  const [bestsCopy, setBestsCopy] = useState<
    { readonly key: string; readonly text: PersonalBestsCopyStatus } | undefined
  >(undefined);
  const [request, setRequest] = useState<RoomJoinRequest | undefined>(undefined);
  const [countdownSample, setCountdownSample] = useState(() => Date.now());
  const [limitSample, setLimitSample] = useState(() => Date.now());
  const [roomClock, setRoomClock] = useState<RoomRaceClock | undefined>(undefined);
  const [, bumpRoomClock] = useState(0);
  const [bestNote, setBestNote] = useState<
    { readonly finishId: string; readonly outcome: PersonalBestOutcome } | undefined
  >(undefined);
  const [recentRuns, setRecentRuns] = useState<readonly RecentRun[]>(readRecentRuns);
  const [personalBests, setPersonalBests] = useState<PersonalBests>(readPersonalBests);
  const [recentScope, setRecentScope] = useState<RecentRunScope>("all");
  const [recentClearPrompt, setRecentClearPrompt] = useState<RecentClearPrompt>("idle");
  const [bestsClearPrompt, setBestsClearPrompt] = useState<PersonalBestClearPrompt>("idle");
  const bestDecisions = useRef(new Map<string, PersonalBestOutcome>());
  const recentRunMemory = useRef(new Map<string, readonly RecentRun[]>());
  const joinedRoomRef = useRef<string | undefined>(undefined);
  const wpmTimelineRun = useRef(EMPTY_WPM_TIMELINE_RUN);
  const finishIdRef = useRef<string | undefined>(undefined);
  const showResultCopyRef = useRef(false);
  const standingsKeyRef = useRef<string | undefined>(undefined);
  const showStandingsCopyRef = useRef(false);
  const recentCopyKeyRef = useRef<string | undefined>(undefined);
  const showRecentCopyRef = useRef(false);
  const bestsCopyKeyRef = useRef<string | undefined>(undefined);
  const showBestsCopyRef = useRef(false);
  const connection = useRoomConnection(request);
  const { session } = race;
  const progress = useRaceProgress({
    link: connection.link,
    cursor: session.typing.cursor,
    errors: session.typing.misses.length,
    passageId: session.snippet.id,
  });
  const { others, room } = progress;
  const joined = connection.phase === "joined";
  const selfReady = room.players.some(
    (player) => player.id === connection.selfId && player.ready === true,
  );
  joinedRoomRef.current = joined ? connection.roomId : undefined;
  const resultsShown = room.results !== undefined;
  const roomRaceHolding = roomRaceHoldsPassage(joined, room.snippet, resultsShown);
  const passageLocked =
    racePassageIsOnScreen(race, room.snippet, joined) || roomRaceHolding;
  const adoptedStartsAt = useRef<number | undefined>(undefined);
  const raceSnippet = room.snippet;
  const raceStartsAt = room.startsAt;
  const roomRace =
    joined && raceSnippet !== undefined && raceStartsAt !== undefined
      ? { startsAt: raceStartsAt, snippetId: raceSnippet.id, code: raceSnippet.code }
      : undefined;
  // Freeze a finish in this render, before paint, and keep the same clock
  // object while the race has not changed so the tick effect stays put.
  const syncedClock = syncRoomRaceClock(
    roomClock,
    roomRace,
    {
      snippetId: session.snippet.id,
      code: session.snippet.code,
      started: session.typing.started,
      finished: session.typing.finished,
    },
    Date.now(),
  );
  if (syncedClock !== roomClock) {
    setRoomClock(syncedClock);
  }
  const roomSample = sampleRoomRaceClock(
    syncedClock,
    session.snippet.id,
    session.snippet.code,
    Date.now(),
  );
  const running = isRaceClockRunning(session.timing) && !roomSample.active;
  const stats = roomSample.active
    ? liveRaceStatsForElapsed(roomSample.elapsedMs, session.typing, {
        running: roomSample.running,
        finished: roomSample.finished,
      })
    : liveRaceStats(session.timing, session.typing, session.now);
  const countdownStartsAt = joined ? room.startsAt : undefined;
  const countdown = raceCountdown(countdownStartsAt, Math.max(countdownSample, Date.now()));
  const limit = raceLimit(
    countdownStartsAt,
    Math.max(limitSample, Date.now()),
    resultsShown,
  );
  const snippet = session.snippet;
  const localProgress = typingProgress(
    session.typing.cursor,
    snippet.code.length,
    countdown.holding,
  );
  const inRoomRace = joined || roomSample.active;
  wpmTimelineRun.current = syncWpmTimelineSamples(wpmTimelineRun.current, {
    key: wpmTimelineRunKey(snippet.id, session.timing.startedAt),
    recording: wpmTimelineRecording(
      session.timing.startedAt !== null,
      inRoomRace,
      countdown.holding,
    ),
    elapsedMs: stats.elapsedMs,
    wpm: stats.wpm,
    finished: stats.finished,
  });
  const showWpmTimeline = wpmTimelineVisible(stats.finished, inRoomRace, countdown.holding);

  useEffect(() => {
    screenRef.current?.focus();
  }, [snippet.id]);

  useEffect(() => {
    if (connection.phase === "joined") {
      screenRef.current?.focus();
    }
  }, [connection.phase]);

  useEffect(() => {
    if (!joined || request === undefined) {
      return;
    }
    try {
      saveRoomName(window.localStorage, request.name);
    } catch {
      // Joining does not depend on remembering the name.
    }
  }, [joined, request]);

  useEffect(() => {
    if (!joined) {
      adoptedStartsAt.current = undefined;
      return;
    }
    if (raceSnippet === undefined || raceStartsAt === undefined) {
      return;
    }
    if (adoptedStartsAt.current === raceStartsAt) {
      return;
    }
    adoptedStartsAt.current = raceStartsAt;
    setRace((current) => adoptRacePassage(current, raceSnippet));
  }, [joined, raceSnippet, raceStartsAt]);

  useEffect(() => {
    if (countdownStartsAt === undefined) {
      return;
    }
    let id: number | undefined;
    const tick = () => {
      const now = Date.now();
      setCountdownSample((current) => nextCountdownSample(countdownStartsAt, current, now));
      if (now >= countdownStartsAt && id !== undefined) {
        window.clearInterval(id);
        id = undefined;
      }
    };
    tick();
    if (Date.now() < countdownStartsAt) {
      id = window.setInterval(tick, RACE_CLOCK_TICK_MS);
    }
    return () => {
      if (id !== undefined) {
        window.clearInterval(id);
      }
    };
  }, [countdownStartsAt]);

  useEffect(() => {
    if (!joined || raceStartsAt === undefined || resultsShown) {
      return;
    }
    const startsAt = raceStartsAt;
    const tick = () => {
      const now = Date.now();
      setLimitSample((current) => nextRaceLimitSample(startsAt, current, now, false));
    };
    tick();
    const id = window.setInterval(tick, RACE_CLOCK_TICK_MS);
    return () => {
      window.clearInterval(id);
    };
  }, [joined, raceStartsAt, resultsShown]);

  useEffect(() => {
    if (syncedClock === undefined || syncedClock.finishedAt !== null) {
      return;
    }
    let intervalId: number | undefined;
    let timeoutId: number | undefined;
    const tick = () => {
      bumpRoomClock((tickCount) => tickCount + 1);
    };
    const startTicking = () => {
      tick();
      intervalId = window.setInterval(tick, RACE_CLOCK_TICK_MS);
    };
    const delay = syncedClock.startsAt - Date.now();
    if (delay > 0) {
      timeoutId = window.setTimeout(startTicking, delay);
    } else {
      startTicking();
    }
    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, [syncedClock]);

  useEffect(() => {
    if (!running) {
      return;
    }
    const id = window.setInterval(() => {
      setRace((current) => {
        if (!isRaceClockRunning(current.session.timing)) {
          return current;
        }
        const stamp = Math.max(current.session.now, systemRaceClock.now());
        if (stamp === current.session.now) {
          return current;
        }
        return { ...current, session: { ...current.session, now: stamp } };
      });
    }, RACE_CLOCK_TICK_MS);
    return () => {
      window.clearInterval(id);
    };
  }, [running]);

  // The single-player clock owns this finish. A room race is scored on the
  // server clock and does not change the saved bests or the recent runs.
  const finishId = singlePlayerFinishId(
    stats.finished,
    roomSample.active,
    snippet.id,
    session.timing.finishedAt,
  );
  const personalBest =
    bestNote !== undefined && bestNote.finishId === finishId ? bestNote.outcome : undefined;
  finishIdRef.current = finishId;
  const showResultCopy = raceResultCopyVisible(
    finishId !== undefined,
    joined || roomSample.active,
    countdown.holding,
  );
  showResultCopyRef.current = showResultCopy;
  const resultCopyStatus =
    showResultCopy && resultCopy !== undefined && resultCopy.finishId === finishId
      ? resultCopy.text
      : undefined;

  useEffect(() => {
    if (!showResultCopy) {
      setResultCopy(undefined);
    }
  }, [showResultCopy, finishId]);

  const showStandingsCopy = raceStandingsCopyVisible(room.results, joined);
  const standingsKey =
    room.results === undefined
      ? undefined
      : raceStandingsCopyKey(connection.roomId ?? room.roomId, room.results);
  standingsKeyRef.current = standingsKey;
  showStandingsCopyRef.current = showStandingsCopy;
  const standingsCopyStatus = raceStandingsCopyStatus(
    standingsCopy,
    showStandingsCopy,
    standingsKey,
  );

  useEffect(() => {
    if (!showStandingsCopy) {
      setStandingsCopy(undefined);
      return;
    }
    setStandingsCopy((current) =>
      current !== undefined && current.key === standingsKey ? current : undefined,
    );
  }, [showStandingsCopy, standingsKey]);

  const showBestsCopy = personalBestsCopyVisible(personalBests, joined);
  const bestsCopyKey = showBestsCopy ? personalBestsCopyKey(personalBests) : undefined;
  bestsCopyKeyRef.current = bestsCopyKey;
  showBestsCopyRef.current = showBestsCopy;
  const bestsCopyStatus = personalBestsCopyStatus(bestsCopy, showBestsCopy, bestsCopyKey);

  useEffect(() => {
    if (!showBestsCopy) {
      setBestsCopy(undefined);
      return;
    }
    setBestsCopy((current) =>
      current !== undefined && current.key === bestsCopyKey ? current : undefined,
    );
  }, [showBestsCopy, bestsCopyKey]);

  const shownRecentRuns = filterRecentRuns(recentRuns, recentScope, snippet.language);
  const showRecentCopy = recentRunsCopyVisible(shownRecentRuns.length, joined);
  const recentCopyKey = showRecentCopy
    ? recentRunsCopyKey(shownRecentRuns, recentScope, snippet.language)
    : undefined;
  recentCopyKeyRef.current = recentCopyKey;
  showRecentCopyRef.current = showRecentCopy;
  const recentCopyStatus = recentRunsCopyStatus(recentCopy, showRecentCopy, recentCopyKey);

  useEffect(() => {
    if (!showRecentCopy) {
      setRecentCopy(undefined);
      return;
    }
    setRecentCopy((current) =>
      current !== undefined && current.key === recentCopyKey ? current : undefined,
    );
  }, [showRecentCopy, recentCopyKey]);

  useEffect(() => {
    if (finishId === undefined) {
      return;
    }
    let store: PersonalBestStore;
    try {
      store = window.localStorage;
    } catch {
      return;
    }
    const outcome = commitPersonalBest(
      store,
      snippet.language,
      stats.wpm,
      finishId,
      bestDecisions.current,
    );
    if (outcome === undefined) {
      return;
    }
    setBestNote((current) => {
      if (
        current?.finishId === finishId &&
        current.outcome.wpm === outcome.wpm &&
        current.outcome.isNewBest === outcome.isNewBest
      ) {
        return current;
      }
      return { finishId, outcome };
    });
    setPersonalBests((current) => (current === outcome.bests ? current : outcome.bests));
  }, [finishId, snippet.language, stats.wpm]);

  useEffect(() => {
    if (finishId === undefined) {
      return;
    }
    let store: RecentRunStore;
    try {
      store = window.localStorage;
    } catch {
      return;
    }
    const runs = commitRecentRun(
      store,
      {
        id: finishId,
        language: snippet.language,
        wpm: stats.wpm,
        accuracy: stats.accuracy,
      },
      { now: () => Date.now() },
      recentRunMemory.current,
    );
    if (runs === undefined) {
      return;
    }
    setRecentRuns((current) => (current === runs ? current : runs));
  }, [finishId, snippet.language, stats.wpm, stats.accuracy]);

  function askClearPersonalBests() {
    setBestsClearPrompt("confirm");
  }

  function cancelClearPersonalBests() {
    setBestsClearPrompt("idle");
  }

  function confirmClearPersonalBests() {
    let store: PersonalBestStore;
    try {
      store = window.localStorage;
    } catch {
      return;
    }
    let cleared: PersonalBests;
    try {
      cleared = clearPersonalBests(store, bestDecisions.current);
    } catch {
      return;
    }
    setPersonalBests(cleared);
    setBestsClearPrompt("idle");
    setBestsCopy(undefined);
  }

  function askClearRecentRuns() {
    setRecentClearPrompt("confirm");
  }

  function cancelClearRecentRuns() {
    setRecentClearPrompt("idle");
  }

  function confirmClearRecentRuns() {
    let store: RecentRunStore;
    try {
      store = window.localStorage;
    } catch {
      return;
    }
    let cleared: readonly RecentRun[];
    try {
      cleared = clearRecentRuns(store, recentRunMemory.current);
    } catch {
      return;
    }
    setRecentRuns(cleared);
    setRecentScope("all");
    setRecentClearPrompt("idle");
  }

  function chooseRecentScope(scope: RecentRunScope) {
    setRecentScope(scope);
  }

  function goToNextSnippet() {
    if (roomRaceHolding) {
      return;
    }
    setRace((current) =>
      current.session.typing.finished ? advanceLanguagePassage(current) : current,
    );
  }

  function chooseLanguage(language: RaceLanguage) {
    // Waiting in a room has no race snippet, so the row can change before start.
    // A countdown or a race keeps the shared passage until the results arrive.
    if (racePassageIsOnScreen(race, room.snippet, joined) || roomRaceHolding) {
      return;
    }
    setRace((current) =>
      racePassageIsOnScreen(current, room.snippet, joined) ||
      roomRaceHoldsPassage(joined, room.snippet, room.results !== undefined)
        ? current
        : changeLanguagePassage(current, language),
    );
    try {
      saveRememberedLanguage(window.localStorage, language);
    } catch {
      // Choosing a language does not depend on remembering it.
    }
  }

  function joinRoom() {
    const failure = joinRoomFailure(draftName, draftRoom);
    if (failure !== undefined) {
      setLocalError(failure);
      return;
    }
    const selfId = newPlayerId();
    if (selfId === undefined) {
      setLocalError("Could not choose a player id");
      return;
    }
    setLocalError(undefined);
    setRequest({
      url: roomSocketUrl(window.location),
      roomId: draftRoom,
      name: draftName,
      selfId,
    });
  }

  function leaveRoom() {
    joinedRoomRef.current = undefined;
    connection.leave();
    setRequest(undefined);
    setLocalError(undefined);
    setInviteCopy(undefined);
    setStandingsCopy(undefined);
  }

  function copyFinishedResult() {
    const id = finishIdRef.current;
    if (id === undefined || !showResultCopy) {
      return;
    }
    void copyRaceResult(
      {
        language: snippet.language,
        wpm: stats.wpm,
        accuracy: stats.accuracy,
        elapsedMs: stats.elapsedMs,
      },
      raceResultClipboard(navigator),
    ).then((text) => {
      if (finishIdRef.current !== id || !showResultCopyRef.current) {
        return;
      }
      setResultCopy({ finishId: id, text });
    });
  }

  function copyShownPersonalBests() {
    const key = bestsCopyKeyRef.current;
    if (key === undefined || !showBestsCopy) {
      return;
    }
    void copyPersonalBests(personalBests, personalBestsClipboard(navigator)).then((text) => {
      if (bestsCopyKeyRef.current !== key || !showBestsCopyRef.current) {
        return;
      }
      setBestsCopy({ key, text });
    });
  }

  function copyShownRecentRuns() {
    const key = recentCopyKeyRef.current;
    if (key === undefined || !showRecentCopy) {
      return;
    }
    const language = recentScope === "language" ? snippet.language : undefined;
    void copyRecentRuns(
      { runs: shownRecentRuns, language },
      recentRunsClipboard(navigator),
    ).then((text) => {
      if (recentCopyKeyRef.current !== key || !showRecentCopyRef.current) {
        return;
      }
      setRecentCopy({ key, text });
    });
  }

  function copyFinishedStandings() {
    const key = standingsKeyRef.current;
    const results = room.results;
    if (key === undefined || results === undefined || !showStandingsCopy) {
      return;
    }
    void copyRaceStandings(
      {
        roomId: connection.roomId ?? room.roomId,
        language: snippet.language,
        results,
      },
      raceStandingsClipboard(navigator),
    ).then((text) => {
      if (standingsKeyRef.current !== key || !showStandingsCopyRef.current) {
        return;
      }
      setStandingsCopy({ key, text });
    });
  }

  function copyInviteLink() {
    const roomId = joinedRoomRef.current;
    if (roomId === undefined) {
      return;
    }
    const link = roomInviteUrl(window.location, roomId);
    if (link === undefined || typeof navigator.clipboard?.writeText !== "function") {
      setInviteCopy({ roomId, text: "could not copy" });
      return;
    }
    void navigator.clipboard.writeText(link).then(
      () => {
        if (joinedRoomRef.current !== roomId) {
          return;
        }
        setInviteCopy({ roomId, text: "copied" });
      },
      () => {
        if (joinedRoomRef.current !== roomId) {
          return;
        }
        setInviteCopy({ roomId, text: "could not copy" });
      },
    );
  }

  function startRace() {
    connection.start(race.language);
    screenRef.current?.focus();
  }

  function markReady() {
    connection.setReady(!selfReady);
    screenRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("button, input, textarea") !== null
    ) {
      return;
    }
    const passageAction = singlePlayerPassageAction({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      repeat: event.repeat,
      inRoom: joined,
    });
    if (passageAction !== undefined) {
      event.preventDefault();
      setRace((current) => applySinglePlayerPassageAction(current, passageAction));
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (countdown.holding) {
      if (isTypingKey(event.key)) {
        event.preventDefault();
      }
      return;
    }
    if (session.typing.finished && isNextSnippetKey(event.key)) {
      event.preventDefault();
      if (!roomRaceHolding) {
        goToNextSnippet();
      }
      return;
    }
    if (!isTypingKey(event.key)) {
      return;
    }
    event.preventDefault();
    const key = event.key;
    setRace((current) => {
      const typing = applyTypingKey(current.session.typing, key);
      if (typing === current.session.typing) {
        return current;
      }
      const stamp = Math.max(current.session.now, systemRaceClock.now());
      return {
        ...current,
        session: {
          ...current.session,
          typing,
          timing: advanceRaceTiming(current.session.timing, typing, { now: () => stamp }),
          now: stamp,
        },
      };
    });
  }

  return (
    <main
      ref={screenRef}
      className="screen"
      tabIndex={0}
      aria-label={joined ? "Multiplayer race" : "Single player race"}
      onKeyDown={onKeyDown}
    >
      <p className="command">
        <span className="prompt">
          {joined && connection.name !== undefined ? connection.name : "guest"}@
          {joined && connection.roomId !== undefined ? connection.roomId : "code-racer"}:~$
        </span>{" "}
        type {snippet.id}
      </p>
      <RoomJoin
        mode={roomJoinMode(
          connection.phase,
          request !== undefined,
          roomJoinBlocker(connection.phase, connection.error, connection.notice) !== undefined,
        )}
        roomId={connection.roomId}
        name={connection.name}
        pendingRoom={request?.roomId ?? draftRoom}
        error={localError ?? connection.error?.message ?? (joined ? undefined : connection.notice)}
        draftName={draftName}
        draftRoom={draftRoom}
        canStart={joined && room.snippet === undefined}
        onDraftName={(value) => {
          setDraftName(value);
          setLocalError(undefined);
        }}
        onDraftRoom={(value) => {
          setDraftRoom(value);
          setLocalError(undefined);
        }}
        onJoin={joinRoom}
        onStart={startRace}
        onLeave={leaveRoom}
        ready={selfReady}
        readyToStart={roomStartReady(room.players)}
        readyWait={roomReadyWait(room.players)}
        onReady={joined ? markReady : undefined}
        inviteStatus={
          inviteCopy !== undefined && inviteCopy.roomId === connection.roomId
            ? inviteCopy.text
            : undefined
        }
        onCopyInvite={copyInviteLink}
      />
      <LanguageChoices language={race.language} disabled={passageLocked} onChoose={chooseLanguage} />
      <p className="meta">
        <span className="lang">{snippet.language}</span>
        {" · "}
        {snippet.title}
      </p>
      <p className={countdown.holding ? "stats stats-countdown" : "stats"}>
        <span className="stat-label">time</span>{" "}
        <span className="stat-value">{stats.elapsedLabel}</span>
        {" · "}
        <span className="stat-label">wpm</span>{" "}
        <span className="stat-value">{stats.wpmLabel}</span>
        {" · "}
        <span className="stat-label">accuracy</span>{" "}
        <span className="stat-value">{stats.accuracyLabel}</span>
      </p>
      <RaceCountdownLine countdown={countdown} />
      <RaceLimitLine limit={limit} />
      <pre
        key={snippet.id}
        className="passage"
        aria-label={`${snippet.language} · ${snippet.title}`}
      >
        {raceCharacters(session.typing).map((character) =>
          character.value === "\n" ? (
            <span key={character.index} className={character.className}>
              {character.className === "char-cursor" ? " " : ""}
              {"\n"}
            </span>
          ) : (
            <span key={character.index} className={character.className}>
              {character.value}
            </span>
          ),
        )}
      </pre>
      <TypingProgressLine progress={localProgress} />
      <RaceStandings rows={others} />
      <RaceResults
        results={room.results}
        selfId={connection.selfId}
        copyStatus={standingsCopyStatus}
        onCopyStandings={showStandingsCopy ? copyFinishedStandings : undefined}
      />
      <p className={stats.finished ? "hint result" : "hint"} aria-live="polite">
        {formatRaceHint(stats.resultLabel, countdown.holding, roomRaceHolding)}
      </p>
      {showResultCopy ? (
        <p className="copy-result-row">
          <button
            type="button"
            className="copy-result"
            onMouseDown={keepScreenFocus}
            onClick={copyFinishedResult}
          >
            copy result
          </button>
          {resultCopyStatus !== undefined ? (
            <span className="copy-result-status" role="status" data-copy-status={resultCopyStatus}>
              {resultCopyStatus}
            </span>
          ) : null}
        </p>
      ) : null}
      <WpmTimeline samples={wpmTimelineRun.current.samples} visible={showWpmTimeline} />
      <MissedCharacters
        misses={stats.finished && !roomSample.active ? session.typing.misses : undefined}
      />
      <PersonalBestLine outcome={personalBest} />
      <PersonalBestNote outcome={personalBest} />
      {stats.finished && !roomRaceHolding ? (
        <p className="next-row">
          <button
            type="button"
            className="next"
            onMouseDown={keepScreenFocus}
            onClick={goToNextSnippet}
            aria-keyshortcuts="Enter Tab"
          >
            next snippet
          </button>
          <span className="hint">enter or tab</span>
        </p>
      ) : null}
      {joined ? null : (
        <p className="hint shortcut-hint" aria-keyshortcuts="Escape Control+Enter Meta+Enter">
          {SINGLE_PLAYER_SHORTCUT_HINT}
        </p>
      )}
      {joined ? null : (
        <PersonalBestBreakdown
          bests={personalBests}
          clearPrompt={bestsClearPrompt}
          copyStatus={bestsCopyStatus}
          onCopy={showBestsCopy ? copyShownPersonalBests : undefined}
          onAskClear={askClearPersonalBests}
          onConfirmClear={confirmClearPersonalBests}
          onCancelClear={cancelClearPersonalBests}
        />
      )}
      {joined ? null : (
        <RecentRuns
          runs={recentRuns}
          language={snippet.language}
          scope={recentScope}
          clearPrompt={recentClearPrompt}
          copyStatus={recentCopyStatus}
          onCopy={showRecentCopy ? copyShownRecentRuns : undefined}
          onAskClear={askClearRecentRuns}
          onConfirmClear={confirmClearRecentRuns}
          onCancelClear={cancelClearRecentRuns}
          onScope={chooseRecentScope}
        />
      )}
    </main>
  );
}

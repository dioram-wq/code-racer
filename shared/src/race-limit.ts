/**
 * How long a room race may run after typing begins.
 *
 * A player who never finishes would otherwise hold the room. At this age
 * the server ends the race, keeps whoever has already finished, and lists
 * anyone still in the room as not finished. The race screen uses the same
 * figure for the remaining time.
 */
export const RACE_LIMIT_MS = 5 * 60 * 1000;

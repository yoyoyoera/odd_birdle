// How many people are connected to the match server right now (counts only).
export function onRequestGet({ request, env }) {
  return env.MATCHMAKER.fetch(request);
}

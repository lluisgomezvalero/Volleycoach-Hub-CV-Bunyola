// An attack attempt is evidence of who attacked, not of who set the ball.
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function attackDistribution(items) {
  const games = [];
  const overall = new Map();
  for (const item of items) {
    const players = item.record?.payload?.report?.players;
    if (!Array.isArray(players)) continue;
    const byPlayer = new Map();
    for (const player of players) {
      const attack = player?.stats?.attack;
      const attempts = count(attack?.int);
      if (!attempts) continue;
      const points = count(attack.points);
      const errors = count(attack.errors);
      if (points === null || errors === null || points + errors > attempts) continue;
      const id = player.player_id || String(player.name || '').trim().toLocaleLowerCase('es');
      if (!id) continue;
      const name = String(player.name || '').trim() || 'Jugadora';
      const previous = byPlayer.get(id) || {id, name, attempts:0, points:0, errors:0};
      previous.attempts += attempts;
      previous.points += points;
      previous.errors += errors;
      byPlayer.set(id, previous);
    }
    if (!byPlayer.size) continue;
    const date = Date.parse(item.event?.starts_at || '') || 0;
    const game = {id:item.event.id, label:item.label, opponent:item.event.payload?.opponent || item.event.title || '', date, players:[...byPlayer.values()]};
    games.push(game);
    for (const player of game.players) {
      const previous = overall.get(player.id) || {id:player.id, name:player.name, attempts:0, points:0, errors:0};
      previous.attempts += player.attempts;
      previous.points += player.points;
      previous.errors += player.errors;
      overall.set(player.id, previous);
    }
  }
  games.sort((a,b)=>a.date-b.date || a.label.localeCompare(b.label));
  return {games, players:[...overall.values()]};
}

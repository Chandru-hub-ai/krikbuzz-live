(() => {
  const done = new Set();
  let now = null;
  let seenOver = '';

  const key = () => now && `${now.game}-${now.innings}-${now.over_no + 1}`;

  function refresh() {
    const open = now && now.over_no < 19;
    $('predictOver').textContent = open
      ? `Over ${now.over_no + 2} · how many runs?` : 'Predictions open next over';
    document.querySelectorAll('#picks button').forEach(b => b.disabled = !open || done.has(key()));
  }

  async function leaderboard() {
    try {
      const res = await fetch('/api/matches/demo/leaderboard');
      if (!res.ok) return;
      const list = (await res.json()).leaderboard;
      $('noLeaders').hidden = list.length > 0;
      $('leaders').replaceChildren(...list.map(r => row([`${r.rank}. ${r.name}`, r.points])));
    } catch { /* try again next over */ }
  }

  // app.js calls this after every ball
  window.onLatestBall = ball => {
    now = ball;
    const over = `${ball.game}-${ball.innings}-${ball.over_no}`;
    if (over !== seenOver) {
      seenOver = over;
      $('predictMsg').textContent = '';
      leaderboard();
    }
    refresh();
  };

  $('picks').addEventListener('click', async e => {
    const button = e.target.closest('button');
    if (!button || !now) return;
    const session = window.getSession();
    if (!session) return $('account').click();
    const picked = key();
    const over = now.over_no + 1;
    try {
      const res = await fetch('/api/matches/demo/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ innings: now.innings, over, bucket: button.textContent })
      });
      const data = await res.json();
      if (res.ok) done.add(picked);
      $('predictMsg').textContent = res.ok
        ? `Saved: ${button.textContent} runs in over ${over + 1}` : data.error;
    } catch {
      $('predictMsg').textContent = 'Network problem. Try again.';
    }
    refresh();
  });

  refresh();
})();

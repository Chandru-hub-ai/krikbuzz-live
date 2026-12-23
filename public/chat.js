(() => {
  const shown = new Set();

  function add(m) {
    if (shown.has(m.id)) return;
    shown.add(m.id);
    const li = el('li');
    li.append(el('b', m.name), el('span', m.text));
    const list = $('messages');
    list.append(li);
    while (list.children.length > 50) list.firstChild.remove();
    list.scrollTop = list.scrollHeight;
    $('noChat').hidden = true;
  }

  async function history() {
    try {
      const res = await fetch('/api/matches/demo/chat');
      if (res.ok) (await res.json()).messages.forEach(add);
    } catch { /* live messages still arrive */ }
  }

  window.onChat = add;
  window.onReconnect = history;

  $('chatForm').addEventListener('submit', async e => {
    e.preventDefault();
    const session = window.getSession();
    if (!session) return $('account').click();
    $('send').disabled = true;
    $('chatMsg').textContent = '';
    try {
      const res = await fetch('/api/matches/demo/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ text: $('chatText').value })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      add(data.message);
      $('chatText').value = '';
    } catch (err) {
      $('chatMsg').textContent = err.message || 'Network problem. Try again.';
    }
    $('send').disabled = false;
  });

  history();
})();

const express = require('express');
const hub = require('./hub');
const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.send('Krikbuzz Live is running');
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server on port ${PORT}`));

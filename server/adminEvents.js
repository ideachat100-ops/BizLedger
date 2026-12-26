const clients = new Set();

function addAdminClient(res) {
  clients.add(res);
  res.on('close', () => {
    clients.delete(res);
  });
}

function notifyAdmins(eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

module.exports = { addAdminClient, notifyAdmins };

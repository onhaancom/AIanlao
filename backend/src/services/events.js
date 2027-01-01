const clients = new Set();

export function addSseClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const caregiverId =
    req.user.role === 'caregiver'
      ? req.user.id
      : req.user.role === 'medical_staff'
        ? req.user.assignedCaregiverId
        : req.user.caregiverId;

  const client = {
    res,
    userId: req.user.id,
    role: req.user.role,
    caregiverId,
  };
  clients.add(client);

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

export function broadcastToFamily(caregiverId, eventType, payload = {}) {
  const data = JSON.stringify({ ...payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.caregiverId === caregiverId) {
      try {
        client.res.write(`event: ${eventType}\ndata: ${data}\n\n`);
      } catch {
        clients.delete(client);
      }
    }
  }
}

const clients = new Set();

export function addSseClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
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

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    clients.delete(client);
  };

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      cleanup();
      return;
    }
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      cleanup();
    }
  }, 20000);

  if (!res.writableEnded && !res.destroyed) {
    try {
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);
    } catch {
      cleanup();
    }
  }

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);
}

export function broadcastToFamily(caregiverId, eventType, payload = {}) {
  const data = JSON.stringify({ ...payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.caregiverId !== caregiverId) continue;
    if (client.res.writableEnded || client.res.destroyed) {
      clients.delete(client);
      continue;
    }
    try {
      client.res.write(`event: ${eventType}\ndata: ${data}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}

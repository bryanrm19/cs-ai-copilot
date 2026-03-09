/**
 * Socket.io server.
 *
 * Agents connect here and join a room keyed by sessionId so that back-end
 * services can push events directly to the relevant agent browser tab.
 *
 * Events emitted TO client:
 *   transcript:segment  { sessionId, speaker, text, ts }
 *   customer:loaded     { sessionId, customer }
 *   ai:update           { sessionId, infoCards, suggestedResponse }
 *   call:ended          { sessionId, summary }
 *
 * Events received FROM client:
 *   session:join        { sessionId }   — agent registers interest in a session
 *   audio:chunk         { sessionId, data: ArrayBuffer } — raw PCM from browser mic
 */

import { Server } from 'socket.io';
import { sendAudio } from '../transcription/deepgramClient.js';

let io;

export function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    maxHttpBufferSize: 1e6, // 1 MB — allow binary audio frames
  });

  io.on('connection', (socket) => {
    console.log(`[ws] agent connected: ${socket.id}`);

    socket.on('session:join', ({ sessionId }) => {
      socket.join(`call:${sessionId}`);
      console.log(`[ws] ${socket.id} joined session:${sessionId}`);
    });

    socket.on('audio:chunk', ({ sessionId, data }) => {
      sendAudio(sessionId, Buffer.from(data));
    });

    socket.on('disconnect', () => {
      console.log(`[ws] agent disconnected: ${socket.id}`);
    });
  });

  return io;
}

/** Emit an event to all sockets watching a specific session */
export function emitToCall(sessionId, event, data) {
  if (!io) return;
  io.to(`call:${sessionId}`).emit(event, { sessionId, ...data });
}

export function getIo() {
  return io;
}

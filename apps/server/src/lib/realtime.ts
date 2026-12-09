import { Server } from 'socket.io';

let io: Server | null = null;

export function setIO(server: Server) {
  io = server;
}

export function getIO(): Server | null {
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToIncident(incidentId: string, event: string, payload: unknown) {
  io?.to(`incident:${incidentId}`).emit(event, payload);
}

export function emitToAdmins(event: string, payload: unknown) {
  io?.to('admins').emit(event, payload);
}

export function emitIncidentUpdate(incidentId: string, publicPayload: unknown, adminPayload: unknown) {
  io?.to(`incident:${incidentId}`).emit('incident:update', { incident: publicPayload });
  io?.to('admins').emit('incident:update', { incident: publicPayload });
  io?.to('admins').emit('admin:incident', { incident: adminPayload });
}

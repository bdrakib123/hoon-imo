'use strict';

const SESSION_VERSION = 1;

function exportSession(data = {}) {
  return {
    version: SESSION_VERSION,
    createdAt: new Date().toISOString(),
    data: structuredClone(data)
  };
}

function importSession(session) {
  if (!session || typeof session !== 'object' || Array.isArray(session)) {
    throw new TypeError('Session must be an object');
  }
  if (session.version !== SESSION_VERSION) {
    throw new Error(`Unsupported session version: ${session.version}`);
  }
  if (!session.data || typeof session.data !== 'object' || Array.isArray(session.data)) {
    throw new TypeError('Session data must be an object');
  }
  return structuredClone(session.data);
}

module.exports = { SESSION_VERSION, exportSession, importSession };

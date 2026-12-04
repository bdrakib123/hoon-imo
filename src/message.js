'use strict';

const CONTENT_TYPES = new Set(['text', 'image', 'video', 'audio', 'file', 'unknown']);
const CHAT_TYPES = new Set(['private', 'group']);

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`Message ${field} must be a non-empty string`);
  }
  return value.trim();
}

/**
 * Validate and copy the transport-neutral message shape.
 * Transports must map only fields supported by their documented integration.
 */
function normalizeMessage(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Message payload must be an object');
  }

  const chatType = requiredString(payload.chatType, 'chatType').toLowerCase();
  if (!CHAT_TYPES.has(chatType)) {
    throw new TypeError('Message chatType must be private or group');
  }

  const contentType = payload.contentType === undefined
    ? 'unknown'
    : requiredString(payload.contentType, 'contentType').toLowerCase();
  if (!CONTENT_TYPES.has(contentType)) {
    throw new TypeError('Message contentType is not supported');
  }

  if (payload.text !== undefined && typeof payload.text !== 'string') {
    throw new TypeError('Message text must be a string when provided');
  }
  if (payload.timestamp !== undefined &&
      !(typeof payload.timestamp === 'string' ||
        (typeof payload.timestamp === 'number' && Number.isFinite(payload.timestamp)))) {
    throw new TypeError('Message timestamp must be a string or finite number');
  }

  const message = {
    id: requiredString(payload.id, 'id'),
    chatId: requiredString(payload.chatId, 'chatId'),
    chatType,
    senderId: requiredString(payload.senderId, 'senderId'),
    contentType
  };

  if (payload.text !== undefined) message.text = payload.text;
  if (payload.timestamp !== undefined) message.timestamp = payload.timestamp;
  return Object.freeze(message);
}

module.exports = { normalizeMessage };

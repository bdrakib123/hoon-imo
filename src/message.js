'use strict';

const CONTENT_TYPES = new Set(['text', 'image', 'video', 'audio', 'file', 'unknown']);
const CHAT_TYPES = new Set(['private', 'group']);
const ATTACHMENT_TYPES = new Set(['image', 'video', 'audio', 'file']);

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`Message ${field} must be a non-empty string`);
  }
  return value.trim();
}

function normalizeAttachments(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new TypeError('Message attachments must be an array');

  return Object.freeze(value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new TypeError(`Message attachment ${index} must be an object`);
    }
    const type = requiredString(item.type, `attachments[${index}].type`).toLowerCase();
    if (!ATTACHMENT_TYPES.has(type)) {
      throw new TypeError(`Message attachment ${index} has an unsupported type`);
    }

    const attachment = { type };
    if (item.id !== undefined) attachment.id = requiredString(item.id, `attachments[${index}].id`);
    if (item.url !== undefined) {
      const url = requiredString(item.url, `attachments[${index}].url`);
      let parsedUrl;
      try { parsedUrl = new URL(url); }
      catch { throw new TypeError(`Message attachment ${index} url must be a valid HTTP(S) URL`); }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new TypeError(`Message attachment ${index} url must be a valid HTTP(S) URL`);
      }
      attachment.url = url;
    }
    if (!attachment.id && !attachment.url) {
      throw new TypeError(`Message attachment ${index} must include id or url`);
    }
    if (item.name !== undefined) attachment.name = requiredString(item.name, `attachments[${index}].name`);
    if (item.mimeType !== undefined) attachment.mimeType = requiredString(item.mimeType, `attachments[${index}].mimeType`);
    if (item.size !== undefined) {
      if (!Number.isFinite(item.size) || item.size < 0) {
        throw new TypeError(`Message attachment ${index} size must be a non-negative number`);
      }
      attachment.size = item.size;
    }
    return Object.freeze(attachment);
  }));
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
  if (payload.replyTo !== undefined) message.replyTo = requiredString(payload.replyTo, 'replyTo');
  const attachments = normalizeAttachments(payload.attachments);
  if (attachments !== undefined) message.attachments = attachments;
  return Object.freeze(message);
}

module.exports = { normalizeMessage, normalizeAttachments };

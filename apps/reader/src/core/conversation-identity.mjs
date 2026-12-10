// Provider conversation identity is independent of the file or server that
// transported it. Collection membership is applied by the archive separately.
const scalar = value => typeof value === 'string' ? value.trim()
  : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';

export function canonicalProvider(value) {
  const name = scalar(value).toLowerCase();
  if (['openai', 'chatgpt'].includes(name)) return 'openai';
  if (['grok', 'xai', 'x.ai'].includes(name)) return 'grok';
  if (['venice', 'veniceai', 'venice.ai'].includes(name)) return 'venice';
  if (['anthropic', 'claude'].includes(name)) return 'anthropic';
  return name;
}

function normalizeKey(value, provider) {
  let key = scalar(value);
  // Older normalized imports could add an alias before an already-prefixed key
  // (for example ChatGPT:openai:<id>). Remove only this provider's namespaces.
  for (let depth = 0; depth < 16; depth++) {
    const colon = key.indexOf(':');
    if (colon <= 0 || canonicalProvider(key.slice(0, colon)) !== provider) break;
    key = key.slice(colon + 1);
  }
  if (!key || /^(?:undefined|null|unknown)$/i.test(key) || /^(?:local|server):/.test(key)) return '';
  return key;
}

const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const uuid = value => typeof value === 'string' && uuidPattern.test(value) ? value.toLowerCase() : null;

// Enhanced prefixes ChatGPT keys with the provider and can prepend an encoded
// ZIP member and "::". An unclassified legacy response still has this key.
function qualifiedChatGPTUUID(value) {
  if (typeof value !== 'string') return null;
  const key = value.replace(/^[^:/\\]+::/, '');
  if (!/^(?:openai|chatgpt):/i.test(key)) return null;
  return uuid(normalizeKey(key, 'openai'));
}

export function serverChatGPTIdentity(document, providerHint) {
  const source = document.sourceIdentity;
  if (!source || !(source.serverUrl || source.kind === 'threadshelf' || source.kind === 'server')) return null;
  const provider = canonicalProvider(document.provider);
  if (provider && provider !== 'unknown' && provider !== 'openai') return null;

  const original = source.originalConversationKey;
  const key = document.conversationKey || source.conversationKey;
  const qualified = qualifiedChatGPTUUID(original) || qualifiedChatGPTUUID(key);
  const raw = document.raw?.thread?.raw ?? document.raw;
  const native = raw?.conversation ?? raw;
  const nativeId = uuid(native?.id) || uuid(native?.conversation_id) || uuid(native?.conversationId) || uuid(native?.uuid);
  // A bare UUID identifies no particular provider. A native ChatGPT export
  // has a mapping and a current_node; other unknown-provider records keep
  // their existing classification until the source can be established.
  const nativeChatGPT = native?.mapping && typeof native.mapping === 'object'
    && !Array.isArray(native.mapping) && typeof native.current_node === 'string';
  if (provider !== 'openai' && providerHint !== 'openai' && !qualified && !(nativeChatGPT && nativeId)) return null;

  const id = nativeId || uuid(original) || qualified || uuid(key);
  return id ? ['openai', id] : null;
}

function identityParts(document) {
  const serverIdentity = serverChatGPTIdentity(document);
  if (serverIdentity) return serverIdentity;
  const provider = canonicalProvider(document.provider);
  if (!provider || provider === 'venice') return null;
  const source = document.sourceIdentity;
  const raw = document.raw && typeof document.raw === 'object' ? document.raw : {};
  const native = raw.conversation || raw.thread?.raw?.conversation || raw.thread?.raw || raw;
  const values = [document.conversationKey, source?.conversationKey, source?.key,
    raw.thread?.conversationKey, raw.summary?.conversationKey,
    native.conversation_id, native.conversationId, native.uuid, native.id];
  for (const value of values) {
    const key = normalizeKey(value, provider);
    if (key) return [provider, key];
  }
  return null;
}

/** Native ID only; local row UUIDs and server/provenance hashes are not IDs. */
export function conversationId(document = {}) {
  return identityParts(document)?.[1] ?? null;
}

/** Stable, metadata-indexable identity; VeniceAI deliberately has none. */
export function reliableConversationIdentity(document = {}) {
  const parts = identityParts(document);
  return parts ? JSON.stringify(parts) : null;
}

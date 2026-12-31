type Handler = (payload?: unknown) => void;

const listeners = new Map<string, Set<Handler>>();

export const EventBus = {
  on(event: string, handler: Handler): void {
    const bucket = listeners.get(event) ?? new Set<Handler>();
    bucket.add(handler);
    listeners.set(event, bucket);
  },

  off(event: string, handler: Handler): void {
    listeners.get(event)?.delete(handler);
  },

  emit(event: string, payload?: unknown): void {
    listeners.get(event)?.forEach((handler) => handler(payload));
  },
};

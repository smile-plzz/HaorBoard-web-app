/** In-memory sliding window. Adequate for the single-instance deployment. */
export function createLimiter() {
  const hits = new Map();
  return {
    /** Records an attempt. Returns false once more than `max` happen within `windowMs`. */
    hit(key, max, windowMs, now = Date.now()) {
      if (hits.size > 5000) {
        for (const [k, entry] of hits) if (entry.until <= now) hits.delete(k);
      }
      const times = (hits.get(key)?.times || []).filter(t => t > now - windowMs);
      const allowed = times.length < max;
      if (allowed) times.push(now);
      hits.set(key, { times, until: now + windowMs });
      return allowed;
    }
  };
}

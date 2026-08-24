/**
 * Build share text + platform-specific share URLs.
 * @param {ReturnType<import("./scoring.js").analyze>} result
 * @param {string} url
 */
export function getSharePayload(result, url) {
  const { archetype, scores } = result;
  const headline = `${archetype.descriptor} — ${archetype.title}`;
  const stats = `Curiosity ${scores.curiosity}% · Chaos ${scores.chaos}% · Procrastination ${scores.procrastination}%`;
  const text = `I am ${headline}. ${stats}`;
  const cta = "Analyze yourself:";
  return {
    title: archetype.descriptor,
    headline,
    stats,
    text,
    cta,
    url,
    tweet: `${text}\n\n${cta}`,
    message: `${text}\n\n${cta}\n${url}`,
  };
}

/**
 * @param {string} platform
 * @param {ReturnType<typeof getSharePayload>} payload
 */
export function getSocialShareUrl(platform, payload) {
  const u = encodeURIComponent(payload.url);
  const tweet = encodeURIComponent(payload.tweet);
  const message = encodeURIComponent(payload.message);
  const text = encodeURIComponent(`${payload.text}. ${payload.stats}`);

  switch (platform) {
    case "x":
      return `https://twitter.com/intent/tweet?text=${tweet}&url=${u}`;
    case "whatsapp":
      return `https://wa.me/?text=${message}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case "telegram":
      return `https://t.me/share/url?url=${u}&text=${text}`;
    case "reddit":
      return `https://www.reddit.com/submit?url=${u}&title=${text}`;
    default:
      return payload.url;
  }
}

/** @type {Array<{ id: string, label: string, icon: string }>} */
export const SOCIAL_PLATFORMS = [
  { id: "x", label: "X", icon: "x" },
  { id: "whatsapp", label: "WhatsApp", icon: "whatsapp" },
  { id: "facebook", label: "Facebook", icon: "facebook" },
  { id: "linkedin", label: "LinkedIn", icon: "linkedin" },
  { id: "telegram", label: "Telegram", icon: "telegram" },
  { id: "reddit", label: "Reddit", icon: "reddit" },
];

/**
 * @param {string} platform
 * @param {ReturnType<typeof getSharePayload>} payload
 */
export function openSocialShare(platform, payload) {
  const href = getSocialShareUrl(platform, payload);
  window.open(href, "_blank", "noopener,noreferrer,width=640,height=560");
}

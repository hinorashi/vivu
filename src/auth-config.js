const providerDefaults = Object.freeze({
  google: true,
  facebook: false
});

function enabledFlag(name, value, defaultValue) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1'].includes(normalized)) return true;
  if (['false', '0'].includes(normalized)) return false;
  throw new Error(`${name} chỉ nhận true/false (hoặc 1/0).`);
}

export function resolveAuthProviders(env = {}) {
  return Object.freeze(
    Object.entries(providerDefaults)
      .filter(([provider, defaultValue]) => enabledFlag(
        `VITE_AUTH_${provider.toUpperCase()}_ENABLED`,
        env[provider],
        defaultValue
      ))
      .map(([provider]) => provider)
  );
}
